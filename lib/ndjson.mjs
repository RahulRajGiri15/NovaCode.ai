// A reply sent as it happens: one JSON object per line.

export const NDJSON_HEADERS = {
  "content-type": "application/x-ndjson; charset=utf-8",
  "cache-control": "no-store, no-transform",
  "x-accel-buffering": "no",
};

/** Runs `work(send)` and streams whatever it sends. `work` must not throw. */
export function ndjsonResponse(work) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let open = true;
      const send = (event) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          open = false;
        }
      };
      try {
        await work(send);
      } finally {
        open = false;
        try {
          controller.close();
        } catch {
          // The visitor already left.
        }
      }
    },
  });
  return new Response(stream, { headers: NDJSON_HEADERS });
}
