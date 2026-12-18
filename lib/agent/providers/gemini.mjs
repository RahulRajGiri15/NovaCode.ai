// Connection to Google Gemini, using its plain web API.
//
// The loop speaks one neutral message format. This file translates it to
// Gemini's format and back, so the loop never needs to know which model runs.

import { fetchWithRetry } from "./http.mjs";

const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
// An alias Google keeps pointing at its current Flash model, so the app keeps
// working when a named model is retired.
export const DEFAULT_GEMINI_MODEL = "gemini-flash-latest";
// Tried in order when the model before it is overloaded, rate-limited, too
// slow or retired. On Google's free plan the newest model is often busy.
export const DEFAULT_GEMINI_FALLBACKS = ["gemini-3.6-flash", "gemini-flash-lite-latest"];

// Models that just failed are skipped for a while, so every new request does
// not wait on them again. Shared by all requests this server process handles.
const COOL_DOWN_MS = 10 * 60 * 1000;
const sharedHealth = new Map();

function toFunctionDeclaration(tool) {
  const declaration = { name: tool.name, description: tool.description };
  // Gemini rejects an object schema with no properties, so leave it out.
  if (Object.keys(tool.parameters?.properties || {}).length) {
    declaration.parameters = tool.parameters;
  }
  return declaration;
}

function toContents(messages) {
  const contents = [];
  const push = (role, parts) => {
    const last = contents[contents.length - 1];
    // Gemini wants turns to alternate; merge neighbours with the same role.
    if (last && last.role === role) last.parts.push(...parts);
    else contents.push({ role, parts: [...parts] });
  };

  for (const message of messages) {
    if (message.role === "user") {
      push("user", [{ text: message.text }]);
    } else if (message.role === "assistant") {
      // Replay Gemini's own reply exactly as it came. Newer models attach a
      // signature to tool calls and refuse the next request without it.
      if (message.raw?.provider === "gemini") {
        push("model", message.raw.content.parts);
        continue;
      }
      const parts = [];
      if (message.text) parts.push({ text: message.text });
      for (const call of message.toolCalls || []) {
        parts.push({ functionCall: { name: call.name, args: call.args || {} } });
      }
      if (parts.length) push("model", parts);
    } else if (message.role === "tool") {
      push(
        "user",
        message.results.map((result) => ({
          functionResponse: {
            name: result.name,
            ...(result.id && !result.id.startsWith("local-") ? { id: result.id } : {}),
            response: result.isError ? { error: result.content } : { result: result.content },
          },
        }))
      );
    }
  }
  return contents;
}

export function createGeminiProvider({
  apiKey,
  model = DEFAULT_GEMINI_MODEL,
  fallbackModels = DEFAULT_GEMINI_FALLBACKS,
  onFallback = () => {},
  health = sharedHealth,
  now = Date.now,
  baseUrl = DEFAULT_BASE_URL,
  maxOutputTokens = 32_000,
  fetchImpl = fetch,
  sleep,
  // Overrides how patient to be with the last model: { maxAttempts, timeoutMs }.
  retry = {},
} = {}) {
  if (!apiKey) throw new Error("A Gemini API key is required.");
  let callCounter = 0;
  const models = [model, ...fallbackModels.filter((name) => name && name !== model)];
  // Start on the first model that has not failed recently. Once a model
  // fails, the rest of the run stays on the next one.
  let active = models.findIndex((name) => !(health.get(name) > now()));
  if (active < 0) active = 0;

  async function request(init) {
    for (;;) {
      const isLast = active === models.length - 1;
      try {
        return await fetchWithRetry(
          `${baseUrl}/models/${encodeURIComponent(models[active])}:generateContent`,
          init,
          {
            fetchImpl,
            sleep,
            label: "Gemini",
            maxAttempts: isLast ? 4 : 2,
            timeoutMs: isLast ? 120_000 : 60_000,
            ...(isLast ? retry : {}),
          }
        );
      } catch (error) {
        const canSwitch = error?.retryable || error?.modelGone;
        if (!canSwitch || isLast || init.signal?.aborted) throw error;
        health.set(models[active], now() + COOL_DOWN_MS);
        onFallback({ from: models[active], to: models[active + 1], reason: error.message });
        active += 1;
      }
    }
  }

  return {
    name: "gemini",
    get model() {
      return models[active];
    },
    async generate({ system, messages, tools = [], signal }) {
      const body = {
        systemInstruction: { parts: [{ text: system }] },
        contents: toContents(messages),
        generationConfig: { maxOutputTokens },
      };
      if (tools.length) body.tools = [{ functionDeclarations: tools.map(toFunctionDeclaration) }];

      const data = await request({
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(body),
        signal,
      });

      const candidate = data.candidates?.[0];
      if (!candidate && data.promptFeedback?.blockReason) {
        throw new Error(`Gemini refused the request (${data.promptFeedback.blockReason}).`);
      }
      const parts = candidate?.content?.parts || [];
      const text = parts
        .filter((part) => typeof part.text === "string" && !part.thought)
        .map((part) => part.text)
        .join("");
      const toolCalls = parts
        .filter((part) => part.functionCall)
        .map((part) => ({
          id: part.functionCall.id || `local-${++callCounter}`,
          name: part.functionCall.name,
          args: part.functionCall.args || {},
        }));

      return {
        message: {
          role: "assistant",
          text,
          toolCalls,
          raw: parts.length ? { provider: "gemini", content: { role: "model", parts } } : undefined,
        },
        usage: {
          inputTokens: data.usageMetadata?.promptTokenCount || 0,
          outputTokens:
            (data.usageMetadata?.candidatesTokenCount || 0) + (data.usageMetadata?.thoughtsTokenCount || 0),
        },
        stopReason: candidate?.finishReason || null,
      };
    },
  };
}
