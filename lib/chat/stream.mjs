// Chat mode on the server: asks a model for an answer and passes the words on
// as they arrive. When a model is busy or out of free requests, the next one
// in the chain answers instead.

import { COOL_DOWN_MS, canFallBack, healthyFirst, sharedHealth } from "../models.mjs";

export const CHAT_LIMITS = { messages: 30, messageChars: 20_000, totalChars: 120_000 };

// How long to wait for a model to start answering, and between two pieces of
// an answer, before moving on.
const START_TIMEOUT_MS = 25_000;
const IDLE_TIMEOUT_MS = 45_000;
// No further model is tried after this long, so the person gets a clear message
// before the hosting platform cuts the request off.
const GIVE_UP_MS = 45_000;

export const CHAT_SYSTEM_PROMPT = `You are COID AI, a helpful assistant in a chat app. Answer clearly and directly, in the language the user writes in. Use Markdown: short paragraphs, lists where they help, and fenced code blocks with the language named. If you are not sure about a fact, say so instead of guessing.`;

/**
 * Checks what the browser sent. Returns `{ error }` with a plain sentence or
 * `{ messages }` in the form every provider understands. A long conversation
 * is not an error: only its newest part is sent to the model.
 */
export function readChatRequest(body, limits = CHAT_LIMITS) {
  if (!body || typeof body !== "object") return { error: "The request is empty." };
  if (!Array.isArray(body.messages) || !body.messages.length) return { error: "The conversation is missing." };
  const cleaned = [];
  for (const message of body.messages.slice(-limits.messages)) {
    if (!message || typeof message.content !== "string") return { error: "A message is not in the expected form." };
    const role = message.role === "user" ? "user" : message.role === "ai" || message.role === "assistant" ? "assistant" : null;
    if (!role) continue;
    const content = message.content.slice(0, limits.messageChars).trim();
    if (!content) continue;
    const last = cleaned[cleaned.length - 1];
    if (last && last.role === role) last.content += "\n\n" + content;
    else cleaned.push({ role, content });
  }
  // Keep the newest messages that fit, and start on a message from the user.
  let total = 0;
  let from = cleaned.length;
  while (from > 0 && total + cleaned[from - 1].content.length <= limits.totalChars) {
    from -= 1;
    total += cleaned[from].content.length;
  }
  const kept = cleaned.slice(from);
  while (kept.length && kept[0].role !== "user") kept.shift();
  if (!kept.length || kept[kept.length - 1].role !== "user") {
    return { error: "The conversation must end with your message." };
  }
  return { messages: kept };
}

function httpError(status, detail) {
  const error = new Error(`The model service returned an error (${status}): ${detail}`);
  error.status = status;
  return error;
}

// Reads one provider's answer as it streams in. Calls onDelta for each piece
// of text. Throws before the first piece when the provider cannot answer.
async function streamFrom(entry, { system, messages, signal, onDelta, fetchImpl }) {
  const startTimer = new AbortController();
  const startTimeout = setTimeout(() => startTimer.abort(new DOMException("start timeout", "TimeoutError")), START_TIMEOUT_MS);
  let idleTimeout;
  const idle = new AbortController();
  const combined = AbortSignal.any([signal, startTimer.signal, idle.signal].filter(Boolean));
  const armIdle = () => {
    clearTimeout(idleTimeout);
    idleTimeout = setTimeout(() => idle.abort(new DOMException("idle timeout", "TimeoutError")), IDLE_TIMEOUT_MS);
  };

  try {
    let response;
    try {
      response = await fetchImpl(`${entry.baseUrl.replace(/\/+$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${entry.apiKey}` },
        body: JSON.stringify({
          model: entry.model,
          stream: true,
          messages: [{ role: "system", content: system }, ...messages],
        }),
        signal: combined,
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      const failed = new Error(`The model service could not be reached: ${error?.message}`);
      failed.retryable = true;
      throw failed;
    }
    if (!response.ok || !response.body) {
      const raw = await response.text().catch(() => "");
      let detail = raw.slice(0, 300);
      try {
        const parsed = JSON.parse(raw);
        detail = (Array.isArray(parsed) ? parsed[0] : parsed)?.error?.message || detail;
      } catch {
        // Not JSON: keep the raw text.
      }
      throw httpError(response.status, String(detail).split("\n")[0] || "no details");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let text = "";
    let finishReason = null;
    let started = false;

    const handle = (line) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) return;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === "[DONE]") return;
      let data;
      try {
        data = JSON.parse(payload);
      } catch {
        return;
      }
      if (data.error) throw httpError(Number(data.error.code) || 500, data.error.message || "stream error");
      // The model is alive (it may be thinking before it writes).
      clearTimeout(startTimeout);
      const choice = data.choices?.[0];
      const piece = choice?.delta?.content;
      if (typeof piece === "string" && piece) {
        if (!started) {
          started = true;
          clearTimeout(startTimeout);
        }
        text += piece;
        onDelta(piece);
      }
      if (choice?.finish_reason) finishReason = choice.finish_reason;
    };

    armIdle();
    for (;;) {
      let chunk;
      try {
        chunk = await reader.read();
      } catch (error) {
        if (signal?.aborted) throw error;
        // Cut off part-way: keep what arrived. Nothing arrived: let the next model try.
        if (started) return { text, finishReason: "cut" };
        const failed = new Error("The model stopped answering.");
        failed.retryable = true;
        throw failed;
      }
      if (chunk.done) break;
      armIdle();
      buffer += decoder.decode(chunk.value, { stream: true });
      let newline;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        try {
          handle(buffer.slice(0, newline));
        } catch (error) {
          if (started) return { text, finishReason: "cut" };
          throw error;
        }
        buffer = buffer.slice(newline + 1);
      }
    }
    handle(buffer);
    if (!text) {
      const failed = new Error("The model sent an empty answer.");
      failed.retryable = true;
      throw failed;
    }
    return { text, finishReason };
  } finally {
    clearTimeout(startTimeout);
    clearTimeout(idleTimeout);
  }
}

export class AllBusyError extends Error {
  constructor(reasons) {
    super("Every model is busy or out of free requests right now.");
    this.code = "busy";
    this.reasons = reasons;
  }
}

/**
 * Streams one answer, trying each model in `chain` until one starts talking.
 * Once a model has started, its answer is kept even if it is cut short.
 *
 * @returns {Promise<{ modelId: string, text: string, finishReason: string | null }>}
 */
export async function streamChat({
  chain,
  messages,
  system = CHAT_SYSTEM_PROMPT,
  signal,
  onModel = () => {},
  onDelta = () => {},
  onFallback = () => {},
  fetchImpl = fetch,
  health = sharedHealth,
  now = Date.now,
}) {
  const startedAt = now();
  const order = healthyFirst(chain, health, startedAt);
  if (!order.length) throw new AllBusyError([]);
  const reasons = [];
  for (let index = 0; index < order.length; index += 1) {
    if (index > 0 && now() - startedAt > GIVE_UP_MS) break;
    const entry = order[index];
    try {
      let announced = false;
      const result = await streamFrom(entry, {
        system,
        messages,
        signal,
        fetchImpl,
        onDelta: (piece) => {
          if (!announced) {
            announced = true;
            onModel({ id: entry.id, label: entry.label, provider: entry.providerLabel, fallback: index > 0 });
          }
          onDelta(piece);
        },
      });
      return { modelId: entry.id, ...result };
    } catch (error) {
      if (signal?.aborted) throw error;
      const timedOut = error?.name === "TimeoutError";
      if (!timedOut && !canFallBack(error)) throw error;
      health.set(entry.id, now() + COOL_DOWN_MS);
      reasons.push(`${entry.id}: ${error.message}`);
      if (order[index + 1]) onFallback({ from: entry.id, to: order[index + 1].id, reason: error.message });
    }
  }
  throw new AllBusyError(reasons);
}
