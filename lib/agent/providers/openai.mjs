// Connection to any service that speaks the OpenAI "chat completions" format.
// That covers OpenAI itself, Ollama for local models
// (base URL http://localhost:11434/v1), OpenRouter, Groq and others.

import { fetchWithRetry } from "./http.mjs";

const DEFAULT_BASE_URL = "https://api.openai.com/v1";

function toMessages(system, messages) {
  const out = [{ role: "system", content: system }];
  for (const message of messages) {
    if (message.role === "user") {
      out.push({ role: "user", content: message.text });
    } else if (message.role === "assistant") {
      const entry = { role: "assistant", content: message.text || null };
      if (message.toolCalls?.length) {
        entry.tool_calls = message.toolCalls.map((call) => ({
          id: call.id,
          type: "function",
          function: { name: call.name, arguments: JSON.stringify(call.args || {}) },
        }));
      }
      out.push(entry);
    } else if (message.role === "tool") {
      for (const result of message.results) {
        out.push({ role: "tool", tool_call_id: result.id, content: result.content });
      }
    }
  }
  return out;
}

export function createOpenAiProvider({
  apiKey,
  model,
  baseUrl = DEFAULT_BASE_URL,
  fetchImpl = fetch,
  sleep,
  // How patient to be with a busy service: { maxAttempts, timeoutMs }.
  retry = {},
} = {}) {
  if (!model) throw new Error("A model name is required for an OpenAI-compatible service (set AGENT_MODEL).");
  const base = baseUrl.replace(/\/+$/, "");
  let callCounter = 0;

  return {
    name: "openai",
    model,
    async generate({ system, messages, tools = [], signal }) {
      const body = { model, messages: toMessages(system, messages) };
      if (tools.length) {
        body.tools = tools.map((tool) => ({
          type: "function",
          function: { name: tool.name, description: tool.description, parameters: tool.parameters },
        }));
      }
      const headers = { "content-type": "application/json" };
      if (apiKey) headers.authorization = `Bearer ${apiKey}`;

      const data = await fetchWithRetry(
        `${base}/chat/completions`,
        { method: "POST", headers, body: JSON.stringify(body), signal },
        { fetchImpl, sleep, label: "The model service", ...retry }
      );

      const choice = data.choices?.[0];
      const reply = choice?.message || {};
      const toolCalls = (reply.tool_calls || []).map((call) => {
        const entry = { id: call.id || `local-${++callCounter}`, name: call.function?.name, args: {} };
        const raw = call.function?.arguments;
        // Small local models sometimes send broken JSON. Keep the call and
        // mark it, so the loop can tell the model and let it try again.
        try {
          entry.args = typeof raw === "string" ? JSON.parse(raw || "{}") : raw || {};
        } catch (error) {
          entry.argsError = error.message;
        }
        return entry;
      });

      return {
        message: { role: "assistant", text: typeof reply.content === "string" ? reply.content : "", toolCalls },
        usage: {
          inputTokens: data.usage?.prompt_tokens || 0,
          outputTokens: data.usage?.completion_tokens || 0,
        },
        stopReason: choice?.finish_reason || null,
      };
    },
  };
}
