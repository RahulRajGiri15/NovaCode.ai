// Browser side of Code mode: sends the request and reads the progress
// events as they arrive.

import { streamEvents } from "./client/stream.mjs";

export function streamAgent({ messages, files, model, signal, onEvent }) {
  return streamEvents("/api/agent", { messages, files, ...(model ? { model } : {}) }, { signal, onEvent });
}
