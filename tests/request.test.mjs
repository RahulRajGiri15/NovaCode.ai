// Tests for the parts between the browser and the agent: what the server
// accepts, the time limits, and how the browser reads the progress stream.

import test from "node:test";
import assert from "node:assert/strict";

import { runAgent } from "../lib/agent/loop.mjs";
import { readRequest, publicMessage, REQUEST_LIMITS } from "../lib/agent/request.mjs";
import { ConfigError } from "../lib/agent/providers/index.mjs";
import { streamAgent } from "../lib/agentClient.mjs";

const APP = `export default function App() { return <div>Hi</div>; }`;
const ask = (content) => [{ role: "user", content }];

test("request: a long conversation is cut to its newest messages, not refused", () => {
  const messages = Array.from({ length: 75 }, (_, i) => ({ role: i % 2 ? "ai" : "user", content: `m${i}` }));
  const request = readRequest({ messages, files: { "/App.js": { code: APP } } });
  assert.equal(request.error, undefined);
  assert.equal(request.messages.length, REQUEST_LIMITS.messages);
  assert.equal(request.messages.at(-1).content, "m74");
});

test("request: an over-long message is shortened and extra fields are dropped", () => {
  const request = readRequest({ messages: [{ role: "user", content: "x".repeat(50_000), extra: 1 }] });
  assert.equal(request.messages[0].content.length, REQUEST_LIMITS.messageChars);
  assert.deepEqual(Object.keys(request.messages[0]), ["role", "content"]);
  assert.deepEqual(request.files, {});
});

test("request: bad input is refused with a plain sentence", () => {
  assert.match(readRequest(null).error, /empty/);
  assert.match(readRequest({ messages: [] }).error, /missing/);
  assert.match(readRequest({ messages: [{ role: "user", content: 5 }] }).error, /expected form/);
  assert.match(readRequest({ messages: ask("hi"), files: [] }).error, /files/);
  assert.match(readRequest({ messages: ask("hi"), files: { "/a.js": { code: 1 } } }).error, /file/);
  const many = Object.fromEntries(Array.from({ length: 81 }, (_, i) => [`/f${i}.js`, { code: "" }]));
  assert.match(readRequest({ messages: ask("hi"), files: many }).error, /too many/);
  assert.match(readRequest({ messages: ask("hi"), files: { "/a.js": { code: "x".repeat(600_001) } } }).error, /too large/);
});

test("request: visitors never see technical details on the live site", () => {
  const busy = Object.assign(new Error("503 from upstream key=abc"), { retryable: true });
  assert.equal(publicMessage(busy), "The AI service is busy right now. Please try again in a minute.");
  assert.doesNotMatch(publicMessage(new Error("stack trace here")), /stack/);
  assert.match(publicMessage(Object.assign(new Error("timed out"), { name: "TimeoutError" })), /busy/);
  assert.doesNotMatch(publicMessage(new ConfigError("GEMINI_API_KEY is missing")), /GEMINI/);
  assert.match(publicMessage(new ConfigError("GEMINI_API_KEY is missing"), { isDev: true }), /GEMINI/);
});

test("loop: stops starting new steps when the time is up and keeps the work", async () => {
  const provider = {
    async generate() {
      return {
        message: { role: "assistant", text: "", toolCalls: [{ id: "a", name: "write_file", args: { path: "/App.js", content: APP } }] },
        usage: {},
      };
    },
  };
  const result = await runAgent({ provider, files: {}, messages: ask("build"), deadline: Date.now() - 1 });
  assert.equal(result.stopReason, "out_of_time");
  assert.equal(result.steps, 1);
  assert.equal(result.files["/App.js"].code, APP);
  assert.match(result.text, /ran out of time/);
});

test("loop: gives up on a model call that outlasts the hard limit and keeps the work", async () => {
  let calls = 0;
  const provider = {
    generate({ signal }) {
      calls += 1;
      if (calls === 1) {
        return Promise.resolve({
          message: { role: "assistant", text: "", toolCalls: [{ id: "a", name: "write_file", args: { path: "/App.js", content: APP } }] },
          usage: {},
        });
      }
      // A call that never answers by itself.
      return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    },
  };
  const started = Date.now();
  // The limit's own timer does not keep Node running; this one does.
  const keepAlive = setTimeout(() => {}, 10_000);
  const result = await runAgent({ provider, files: {}, messages: ask("build"), hardDeadline: Date.now() + 200 });
  clearTimeout(keepAlive);
  assert.equal(result.stopReason, "model_error");
  assert.equal(result.files["/App.js"].code, APP);
  assert.ok(Date.now() - started < 5000);
});

test("loop: a visitor who leaves stops the run", async () => {
  const controller = new AbortController();
  const provider = {
    generate({ signal }) {
      controller.abort();
      return Promise.reject(signal.reason);
    },
  };
  await assert.rejects(runAgent({ provider, files: {}, messages: ask("hi"), signal: controller.signal, hardDeadline: Date.now() + 60_000 }));
});

// ---------- browser side ----------

function fakeFetch(chunks, { status = 200, json } = {}) {
  return async () => {
    if (json) return new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
    const encoder = new TextEncoder();
    const body = new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    });
    return new Response(body, { status });
  };
}

async function withFetch(impl, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = impl;
  try {
    return await fn();
  } finally {
    globalThis.fetch = original;
  }
}

test("stream: reads events even when a line arrives in two pieces", async () => {
  const events = [];
  const done = await withFetch(
    fakeFetch(['{"type":"thinking","step":1}\n{"type":"to', 'ol","name":"write_file"}\n', '{"type":"done","text":"ok","files":{},"changed":[]}']),
    () => streamAgent({ messages: ask("hi"), files: {}, onEvent: (e) => events.push(e) })
  );
  assert.deepEqual(events.map((e) => e.type), ["thinking", "tool"]);
  assert.equal(done.text, "ok");
});

test("stream: a network failure becomes a plain message, but a stop is passed on", async () => {
  const offline = async () => {
    throw new TypeError("Failed to fetch");
  };
  await assert.rejects(withFetch(offline, () => streamAgent({ messages: ask("hi"), files: {} })), /connection was lost/);

  const breaksMidway = async () => {
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"type":"thinking","step":1}\n'));
        controller.error(new TypeError("network error"));
      },
    });
    return new Response(body, { status: 200 });
  };
  await assert.rejects(withFetch(breaksMidway, () => streamAgent({ messages: ask("hi"), files: {} })), /connection was lost/);

  const stopper = new AbortController();
  stopper.abort();
  const aborted = async () => {
    throw new DOMException("The operation was aborted.", "AbortError");
  };
  await assert.rejects(
    withFetch(aborted, () => streamAgent({ messages: ask("hi"), files: {}, signal: stopper.signal })),
    (error) => error.name === "AbortError"
  );
});

test("stream: an error line, a cut connection and a sign-in refusal all become errors", async () => {
  await assert.rejects(
    withFetch(fakeFetch(['{"type":"error","message":"The AI service is busy"}\n']), () => streamAgent({ messages: ask("hi"), files: {} })),
    /busy/
  );
  await assert.rejects(
    withFetch(fakeFetch(['{"type":"thinking","step":1}\n']), () => streamAgent({ messages: ask("hi"), files: {} })),
    /connection was lost/
  );
  await assert.rejects(
    withFetch(fakeFetch([], { status: 401, json: { error: "Please sign in again to continue.", code: "signin" } }), () =>
      streamAgent({ messages: ask("hi"), files: {} })
    ),
    (error) => error.code === "signin" && /sign in/.test(error.message)
  );
});
