// What the agent route accepts from a browser, and what it says back when
// something fails. Kept apart from the route so it can be tested.

import { ConfigError } from "./providers/index.mjs";

export const REQUEST_LIMITS = { messages: 20, messageChars: 20_000, files: 80, totalChars: 600_000 };

/**
 * Checks a request body. Returns `{ error }` with a plain sentence, or
 * `{ messages, files }` ready for the agent. A long conversation is not an
 * error: only its newest messages are used, and an over-long message is cut.
 */
export function readRequest(body, limits = REQUEST_LIMITS) {
  if (!body || typeof body !== "object") return { error: "The request is empty." };
  const { messages, files } = body;
  if (!Array.isArray(messages) || !messages.length) return { error: "The conversation is missing." };
  const recent = messages.slice(-limits.messages);
  for (const message of recent) {
    if (!message || typeof message.role !== "string" || typeof message.content !== "string") {
      return { error: "A message is not in the expected form." };
    }
  }
  if (files !== undefined && (files === null || typeof files !== "object" || Array.isArray(files))) {
    return { error: "The project files are not in the expected form." };
  }
  const entries = Object.entries(files || {});
  if (entries.length > limits.files) return { error: "The project has too many files." };
  let total = 0;
  for (const [, value] of entries) {
    const code = typeof value === "string" ? value : value?.code;
    if (typeof code !== "string") return { error: "A project file is not in the expected form." };
    total += code.length;
  }
  if (total > limits.totalChars) return { error: "The project is too large." };
  return {
    messages: recent.map((message) => ({
      role: message.role,
      content: message.content.slice(0, limits.messageChars),
    })),
    files: files || {},
  };
}

// What the visitor is told. Details stay in the server log, except while
// developing on your own machine.
export function publicMessage(error, { isDev = false } = {}) {
  if (error instanceof ConfigError) {
    return isDev ? error.message : "The AI is not set up on the server yet.";
  }
  const base = error?.retryable || error?.name === "TimeoutError"
    ? "The AI service is busy right now. Please try again in a minute."
    : "Something went wrong while working on your app. Please try again.";
  return isDev ? `${base} (${error?.message})` : base;
}
