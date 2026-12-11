// Browser side of the agent: sends the request and reads the progress
// events as they arrive, one JSON object per line.

export async function streamAgent({ messages, files, signal, onEvent }) {
  const response = await fetch("/api/agent", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages, files }),
    signal,
  });

  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => null);
    const error = new Error(data?.error || "The AI could not be reached. Please try again.");
    error.code = data?.code;
    throw error;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let done = null;

  const handle = (line) => {
    if (!line.trim()) return;
    const event = JSON.parse(line);
    if (event.type === "done") done = event;
    else if (event.type === "error") throw new Error(event.message);
    else onEvent?.(event);
  };

  for (;;) {
    const { value, done: finished } = await reader.read();
    if (finished) break;
    buffer += decoder.decode(value, { stream: true });
    let newline;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      handle(buffer.slice(0, newline));
      buffer = buffer.slice(newline + 1);
    }
  }
  handle(buffer + decoder.decode());

  if (!done) throw new Error("The connection was lost before the work finished. Please try again.");
  return done;
}
