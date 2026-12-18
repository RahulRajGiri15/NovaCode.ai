// Which models are offered, and what happens when one is busy.

import test from "node:test";
import assert from "node:assert/strict";

import { availableModels, modelChain, canFallBack, healthyFirst, publicModel } from "../lib/models.mjs";
import { AllBusyError, readChatRequest, streamChat } from "../lib/chat/stream.mjs";
import { createChainProvider } from "../lib/agent/providers/chain.mjs";
import { providerFromEnv, ConfigError } from "../lib/agent/providers/index.mjs";

const ALL_KEYS = { GROQ_API_KEY: "g", CLOUDFLARE_ACCOUNT_ID: "acct", CLOUDFLARE_API_TOKEN: "c", GEMINI_API_KEY: "k" };

// A streamed answer in the OpenAI format.
function sse(pieces, { finish = "stop" } = {}) {
  const lines = pieces.map((text) => `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`);
  lines.push(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: finish }] })}\n\n`, "data: [DONE]\n\n");
  return new Response(lines.join(""), { status: 200, headers: { "content-type": "text/event-stream" } });
}
const fail = (status, message = "busy") =>
  new Response(JSON.stringify({ error: { message } }), { status, headers: { "content-type": "application/json" } });

function fakeFetch(answers) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body), auth: init.headers.authorization });
    const answer = answers[calls.length - 1];
    if (!answer) throw new Error("unexpected request");
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return { fetchImpl, calls };
}

test("models: only providers with a key are offered, and keys never reach the browser", () => {
  assert.deepEqual(availableModels({}, "chat"), []);
  assert.deepEqual(availableModels({ GEMINI_API_KEY: "k" }, "chat").map((m) => m.id), ["gemini-flash", "gemini-flash-lite"]);
  // Cloudflare needs both the account id and the token.
  assert.equal(availableModels({ CLOUDFLARE_API_TOKEN: "c" }, "chat").length, 0);
  assert.equal(availableModels(ALL_KEYS, "chat").length, 6);
  // Code mode only lists models that passed the tool-calling check.
  assert.ok(availableModels(ALL_KEYS, "code").every((m) => m.code));
  assert.deepEqual(Object.keys(publicModel(availableModels(ALL_KEYS, "chat")[0])).sort(), ["hint", "id", "label", "provider"]);
});

test("models: the chosen model goes first, the rest follow in order", () => {
  const ids = (chosen) => modelChain(ALL_KEYS, "chat", chosen).map((m) => m.id);
  assert.equal(ids("auto")[0], "groq-gpt-oss-120b");
  assert.equal(ids("gemini-flash")[0], "gemini-flash");
  assert.equal(ids("gemini-flash").length, 6);
  assert.deepEqual(ids("no-such-model"), ids("auto"));
  const cloudflare = modelChain(ALL_KEYS, "chat", "cf-glm-4.7-flash")[0];
  assert.equal(cloudflare.baseUrl, "https://api.cloudflare.com/client/v4/accounts/acct/ai/v1");
  assert.equal(cloudflare.apiKey, "c");
});

test("models: which failures another model can make up for", () => {
  for (const status of [401, 403, 404, 410, 429, 500, 503]) assert.equal(canFallBack({ status }), true, String(status));
  assert.equal(canFallBack({ status: 400 }), false);
  assert.equal(canFallBack({ retryable: true }), true);
  assert.equal(canFallBack(null), false);
});

test("models: a model that just failed is tried last", () => {
  const chain = modelChain(ALL_KEYS, "chat", "auto");
  const health = new Map([["groq-gpt-oss-120b", 2000]]);
  assert.equal(healthyFirst(chain, health, 1000).at(-1).id, "groq-gpt-oss-120b");
  assert.equal(healthyFirst(chain, health, 3000)[0].id, "groq-gpt-oss-120b");
});

test("chat: the answer is passed on piece by piece from the first model", async () => {
  const { fetchImpl, calls } = fakeFetch([sse(["Hel", "lo"])]);
  const pieces = [];
  const models = [];
  const result = await streamChat({
    chain: modelChain(ALL_KEYS, "chat", "auto"),
    messages: [{ role: "user", content: "Hi" }],
    onDelta: (text) => pieces.push(text),
    onModel: (model) => models.push(model),
    fetchImpl,
    health: new Map(),
  });
  assert.deepEqual(pieces, ["Hel", "lo"]);
  assert.equal(result.text, "Hello");
  assert.equal(result.modelId, "groq-gpt-oss-120b");
  assert.deepEqual(models, [{ id: "groq-gpt-oss-120b", label: "GPT-OSS 120B", provider: "Groq", fallback: false }]);
  assert.equal(calls[0].url, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(calls[0].auth, "Bearer g");
  assert.equal(calls[0].body.stream, true);
  assert.equal(calls[0].body.messages[0].role, "system");
});

test("chat: when a provider is out of free requests the next one answers", async () => {
  const { fetchImpl, calls } = fakeFetch([fail(429, "Rate limit reached"), fail(503), sse(["From Cloudflare"])]);
  const health = new Map();
  const fallbacks = [];
  const models = [];
  const result = await streamChat({
    chain: modelChain(ALL_KEYS, "chat", "auto"),
    messages: [{ role: "user", content: "Hi" }],
    onModel: (model) => models.push(model),
    onFallback: (info) => fallbacks.push(`${info.from}>${info.to}`),
    fetchImpl,
    health,
    now: () => 1000,
  });
  assert.equal(result.modelId, "cf-gpt-oss-120b");
  assert.equal(models[0].fallback, true);
  assert.deepEqual(fallbacks, ["groq-gpt-oss-120b>groq-gpt-oss-20b", "groq-gpt-oss-20b>cf-gpt-oss-120b"]);
  assert.equal(calls.length, 3);
  // The two that failed rest for a while, so the next visitor starts on the one that works.
  const { fetchImpl: second, calls: secondCalls } = fakeFetch([sse(["again"])]);
  await streamChat({
    chain: modelChain(ALL_KEYS, "chat", "auto"),
    messages: [{ role: "user", content: "Hi" }],
    fetchImpl: second,
    health,
    now: () => 2000,
  });
  assert.match(secondCalls[0].url, /cloudflare/);
});

test("chat: a model that cannot be reached, or answers with nothing, is skipped too", async () => {
  const { fetchImpl } = fakeFetch([new TypeError("fetch failed"), sse([]), sse(["ok"])]);
  const result = await streamChat({
    chain: modelChain(ALL_KEYS, "chat", "auto"),
    messages: [{ role: "user", content: "Hi" }],
    fetchImpl,
    health: new Map(),
  });
  assert.equal(result.text, "ok");
  assert.equal(result.modelId, "cf-gpt-oss-120b");
});

test("chat: when every model is used up the visitor gets one clear error", async () => {
  const chain = modelChain({ GEMINI_API_KEY: "k" }, "chat", "auto");
  const { fetchImpl, calls } = fakeFetch([fail(429), fail(429)]);
  await assert.rejects(
    streamChat({ chain, messages: [{ role: "user", content: "Hi" }], fetchImpl, health: new Map() }),
    (error) => error instanceof AllBusyError && error.code === "busy" && error.reasons.length === 2
  );
  assert.equal(calls.length, 2);
  await assert.rejects(streamChat({ chain: [], messages: [] }), AllBusyError);
});

test("chat: a request the model rejects as wrong is not retried elsewhere", async () => {
  const { fetchImpl, calls } = fakeFetch([fail(400, "bad request")]);
  await assert.rejects(
    streamChat({
      chain: modelChain(ALL_KEYS, "chat", "auto"),
      messages: [{ role: "user", content: "Hi" }],
      fetchImpl,
      health: new Map(),
    }),
    /400/
  );
  assert.equal(calls.length, 1);
});

test("chat: an answer cut off part-way is kept, not started again on another model", async () => {
  const encoder = new TextEncoder();
  let pulls = 0;
  const body = new ReadableStream({
    pull(controller) {
      pulls += 1;
      if (pulls === 1) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: "Half an ans" } }] })}\n\n`));
      } else {
        controller.error(new Error("connection reset"));
      }
    },
  });
  const { fetchImpl, calls } = fakeFetch([new Response(body, { status: 200 })]);
  const result = await streamChat({
    chain: modelChain(ALL_KEYS, "chat", "auto"),
    messages: [{ role: "user", content: "Hi" }],
    fetchImpl,
    health: new Map(),
  });
  assert.deepEqual(result, { modelId: "groq-gpt-oss-120b", text: "Half an ans", finishReason: "cut" });
  assert.equal(calls.length, 1);
});

test("chat: Stop ends the request without trying another model", async () => {
  const controller = new AbortController();
  let calls = 0;
  const fetchImpl = async (url, init) => {
    calls += 1;
    controller.abort();
    init.signal.throwIfAborted();
  };
  await assert.rejects(
    streamChat({
      chain: modelChain(ALL_KEYS, "chat", "auto"),
      messages: [{ role: "user", content: "Hi" }],
      signal: controller.signal,
      fetchImpl,
      health: new Map(),
    })
  );
  assert.equal(calls, 1);
});

test("chat: what the browser sends is checked and trimmed", () => {
  assert.ok(readChatRequest(null).error);
  assert.ok(readChatRequest({ messages: [] }).error);
  assert.ok(readChatRequest({ messages: [{ role: "user", content: 5 }] }).error);
  assert.ok(readChatRequest({ messages: [{ role: "ai", content: "only an answer" }] }).error);
  const read = readChatRequest({
    messages: [
      { role: "ai", content: "stray opening answer" },
      { role: "user", content: "one" },
      { role: "error", content: "screen-only note" },
      { role: "user", content: "two" },
      { role: "ai", content: "answer" },
      { role: "user", content: "x".repeat(50) },
    ],
  }, { messages: 30, messageChars: 10, totalChars: 1000 });
  assert.deepEqual(read.messages, [
    { role: "user", content: "one\n\ntwo" },
    { role: "assistant", content: "answer" },
    { role: "user", content: "x".repeat(10) },
  ]);
  // Only the newest part of a very long conversation is sent.
  const long = readChatRequest(
    { messages: [{ role: "user", content: "old ".repeat(10) }, { role: "ai", content: "a" }, { role: "user", content: "new" }] },
    { messages: 30, messageChars: 100, totalChars: 10 }
  );
  assert.deepEqual(long.messages, [{ role: "user", content: "new" }]);
});

// Code mode: the same idea, for the agent's model calls.
const toolReply = (text) => ({ choices: [{ message: { content: text }, finish_reason: "stop" }], usage: {} });
const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
const noSleep = async () => {};

test("code: when the model in use is busy, the next one carries on and stays in use", async () => {
  const chain = modelChain(ALL_KEYS, "chat", "auto").filter((m) => m.provider !== "gemini");
  const urls = [];
  const answers = [json(429, { error: { message: "limit" } }), json(429, { error: { message: "limit" } }), json(200, toolReply("from the second")), json(200, toolReply("still the second"))];
  const fetchImpl = async (url) => {
    urls.push(url);
    return answers[urls.length - 1];
  };
  const fallbacks = [];
  const provider = createChainProvider(chain, {
    onFallback: (info) => fallbacks.push(`${info.from}>${info.to}`),
    health: new Map(),
    fetchImpl,
    sleep: noSleep,
  });
  assert.equal(provider.model, "groq-gpt-oss-120b");
  const first = await provider.generate({ system: "s", messages: [{ role: "user", text: "hi" }] });
  assert.equal(first.message.text, "from the second");
  assert.equal(provider.model, "groq-gpt-oss-20b");
  assert.deepEqual(fallbacks, ["groq-gpt-oss-120b>groq-gpt-oss-20b"]);
  const second = await provider.generate({ system: "s", messages: [{ role: "user", text: "more" }] });
  assert.equal(second.message.text, "still the second");
  // Two tries on the busy model (it has a stand-in), then two calls on the next.
  assert.equal(urls.length, 4);
});

test("code: the last model's failure is passed on, and a wrong request is not retried elsewhere", async () => {
  const chain = modelChain({ GROQ_API_KEY: "g" }, "chat", "auto");
  const always = (status) => async () => json(status, { error: { message: "no" } });
  const busy = createChainProvider(chain, { health: new Map(), fetchImpl: always(503), sleep: noSleep });
  await assert.rejects(busy.generate({ system: "s", messages: [{ role: "user", text: "hi" }] }), (error) => error.retryable === true);
  assert.equal(busy.model, "groq-gpt-oss-20b");

  let calls = 0;
  const wrong = createChainProvider(chain, {
    health: new Map(),
    fetchImpl: async () => {
      calls += 1;
      return json(400, { error: { message: "bad" } });
    },
    sleep: noSleep,
  });
  await assert.rejects(wrong.generate({ system: "s", messages: [{ role: "user", text: "hi" }] }), /400/);
  assert.equal(calls, 1);
  assert.equal(wrong.model, "groq-gpt-oss-120b");
});

test("settings: Code mode uses the listed models, or one forced connection for testing", () => {
  assert.throws(() => providerFromEnv({}), ConfigError);
  // A key with a public name is never read.
  assert.throws(() => providerFromEnv({ NEXT_PUBLIC_GEMINI_API_KEY: "k" }), ConfigError);
  assert.equal(providerFromEnv({ GEMINI_API_KEY: "k" }).model, "gemini-flash");
  assert.equal(providerFromEnv({ GEMINI_API_KEY: "k" }, { model: "gemini-flash-lite" }).model, "gemini-flash-lite");
  assert.equal(providerFromEnv({ AGENT_PROVIDER: "openai", AGENT_MODEL: "llama3", OPENAI_BASE_URL: "http://localhost:11434/v1" }).model, "llama3");
  assert.equal(providerFromEnv({ AGENT_PROVIDER: "gemini", GEMINI_API_KEY: "k", AGENT_MODEL: "gemini-x" }).model, "gemini-x");
  assert.throws(() => providerFromEnv({ AGENT_PROVIDER: "openai" }), ConfigError);
  assert.throws(() => providerFromEnv({ AGENT_PROVIDER: "claude" }), ConfigError);
});
