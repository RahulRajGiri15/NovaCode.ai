// Keeps what is stored within sensible sizes, whatever the browser sends.
// The database holds at most 1 MiB in one row, counted in bytes, and a row
// may carry both a conversation and a project's files.

export const STORE_LIMITS = { messages: 300, messageChars: 60_000, totalBytes: 400_000, titleChars: 80 };

// How much one person may keep in each mode.
export const MAX_SAVED_BYTES = 8_000_000;

const encoder = new TextEncoder();
const bytes = (text) => encoder.encode(text).length;

/**
 * Reads rows from a query until there are `maxRows` or they add up to
 * `maxBytes`. The database refuses a function that reads more than 16 MiB, so
 * a person with a great deal saved must never be read whole.
 */
export async function readUpTo(query, { maxRows, maxBytes = MAX_SAVED_BYTES }) {
  const rows = [];
  let total = 0;
  for await (const row of query) {
    rows.push(row);
    total += bytes(JSON.stringify(row));
    if (rows.length >= maxRows || total >= maxBytes) return { rows, total, full: true };
  }
  return { rows, total, full: false };
}

const SAVED_ROLES = ["user", "ai", "preview"];

/** Cleans a list of messages for saving. The oldest are dropped when it is too long. */
export function cleanMessages(messages, limits = STORE_LIMITS) {
  if (!Array.isArray(messages)) return [];
  const cleaned = [];
  for (const message of messages) {
    if (!message || !SAVED_ROLES.includes(message.role) || typeof message.content !== "string") continue;
    const entry = { role: message.role, content: message.content.slice(0, limits.messageChars) };
    if (typeof message.model === "string" && message.model) entry.model = message.model.slice(0, 80);
    if (message.stopped === true) entry.stopped = true;
    cleaned.push(entry);
  }
  let kept = cleaned.slice(-limits.messages);
  let total = kept.reduce((sum, message) => sum + bytes(message.content), 0);
  while (kept.length > 1 && total > limits.totalBytes) {
    total -= bytes(kept[0].content);
    kept = kept.slice(1);
  }
  return kept;
}

/** A short name for a conversation or project, taken from its first request. */
export function titleFrom(messages, fallback = "Untitled", limits = STORE_LIMITS) {
  const first = (Array.isArray(messages) ? messages : []).find(
    (message) => message?.role === "user" && typeof message.content === "string" && message.content.trim()
  );
  const text = (first?.content || "").replace(/\s+/g, " ").trim();
  if (!text) return fallback;
  return text.length > limits.titleChars ? text.slice(0, limits.titleChars - 1).trimEnd() + "…" : text;
}

export function cleanTitle(title, limits = STORE_LIMITS) {
  if (typeof title !== "string") return "";
  return title.replace(/\s+/g, " ").trim().slice(0, limits.titleChars);
}

/** Project files as the preview stores them: { "/App.js": { code } }. */
export function cleanFiles(files, { maxFiles = 80, maxBytes = 450_000 } = {}) {
  if (!files || typeof files !== "object" || Array.isArray(files)) return {};
  const out = {};
  let total = 0;
  for (const [path, value] of Object.entries(files).slice(0, maxFiles)) {
    const code = typeof value === "string" ? value : value?.code;
    if (typeof code !== "string" || typeof path !== "string" || path.length > 300) continue;
    total += bytes(code) + bytes(path);
    if (total > maxBytes) break;
    out[path] = { code };
  }
  return out;
}
