// Browser side of a streamed reply: sends the request and hands over the
// events as they arrive, one JSON object per line.

const LOST = "The connection was lost before the work finished. Please try again.";

// The browser's own network errors ("Failed to fetch" and the like) mean
// nothing to a visitor. A stop the visitor asked for is passed on as it is.
function connectionError(error, signal) {
  if (signal?.aborted) return error;
  return new Error(LOST);
}

/**
 * @returns the final "done" event. Throws an Error for anything else; the
 * error carries `code` ("signin", "limit", "busy", ...) and `usage` when the
 * server sent them.
 */
export async function streamEvents(url, body, { signal, onEvent } = {}) {
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    throw connectionError(error, signal);
  }

  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => null);
    const error = new Error(data?.error || "The AI could not be reached. Please try again.");
    error.code = data?.code;
    error.usage = data?.usage;
    throw error;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let done = null;

  const handle = (line) => {
    if (!line.trim()) return;
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      throw new Error(LOST);
    }
    if (event.type === "done") done = event;
    else if (event.type === "error") {
      const error = new Error(event.message);
      error.code = event.code;
      if (event.usage) error.usage = event.usage;
      throw error;
    } else onEvent?.(event);
  };

  for (;;) {
    let chunk;
    try {
      chunk = await reader.read();
    } catch (error) {
      throw connectionError(error, signal);
    }
    const { value, done: finished } = chunk;
    if (finished) break;
    buffer += decoder.decode(value, { stream: true });
    let newline;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      handle(buffer.slice(0, newline));
      buffer = buffer.slice(newline + 1);
    }
  }
  handle(buffer + decoder.decode());

  if (!done) throw new Error(LOST);
  return done;
}
