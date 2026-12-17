// Run with: npm test
// These tests use a scripted stand-in for the model, so they need no key and
// give the same result every time.

import test from "node:test";
import assert from "node:assert/strict";

import { createVfs, ToolError } from "../lib/agent/vfs.mjs";
import { checkProject, formatProblems } from "../lib/agent/check.mjs";
import { runAgent } from "../lib/agent/loop.mjs";
import { createGeminiProvider } from "../lib/agent/providers/gemini.mjs";
import { createOpenAiProvider } from "../lib/agent/providers/openai.mjs";
import { providerFromEnv, ConfigError } from "../lib/agent/providers/index.mjs";

const GOOD_APP = `import React from "react";
import Header from "./components/Header";
export default function App() { return <div><Header /></div>; }`;
const GOOD_HEADER = `import { Plus } from "lucide-react";
export default function Header() { return <h1><Plus /> Hi</h1>; }`;
const CHECK = { packages: ["lucide-react"], knownExports: { "lucide-react": new Set(["Plus", "Trash"]) } };

// A fake model: replies come from a list, and every request is recorded.
function scripted(replies) {
  const requests = [];
  let n = 0;
  return {
    requests,
    name: "scripted",
    model: "scripted",
    async generate(request) {
      requests.push(structuredClone({ messages: request.messages }));
      const reply = replies[Math.min(n, replies.length - 1)];
      n += 1;
      const toolCalls = (reply.calls || []).map((c, i) => ({ id: `c${n}-${i}`, ...c }));
      return {
        message: { role: "assistant", text: reply.text || "", toolCalls },
        usage: { inputTokens: 10, outputTokens: 5 },
      };
    },
  };
}
const ask = (content) => [{ role: "user", content }];

// ---------- files ----------

test("files: write, read, edit, delete", () => {
  const vfs = createVfs({ "/App.js": { code: "const a = 1;\nconst b = 2;\n" } });
  assert.equal(vfs.write("components/X.js", "x").created, true);
  assert.equal(vfs.read("/components/X.js"), "x");
  vfs.edit("/App.js", "const b = 2;", "const b = 3;");
  assert.match(vfs.read("/App.js"), /b = 3/);
  vfs.remove("/components/X.js");
  assert.deepEqual(vfs.paths(), ["/App.js"]);
  assert.deepEqual(vfs.changedPaths(), ["/App.js"]);
  assert.deepEqual(vfs.deletedPaths(), ["/components/X.js"]);
});

test("files: an edit must match exactly one place", () => {
  const vfs = createVfs({ "/App.js": "a\na\nb" });
  assert.throws(() => vfs.edit("/App.js", "a", "z"), /appears 2 times/);
  assert.throws(() => vfs.edit("/App.js", "missing", "z"), /was not found/);
  assert.throws(() => vfs.edit("/Nope.js", "a", "z"), /does not exist/);
});

test("files: a replacement containing $ signs is inserted as written", () => {
  const vfs = createVfs({ "/App.js": "price" });
  vfs.edit("/App.js", "price", "`$${n}` $& $1");
  assert.equal(vfs.read("/App.js"), "`$${n}` $& $1");
});

test("files: protected and unsafe paths are refused", () => {
  const vfs = createVfs({});
  assert.throws(() => vfs.write("/public/index.html", "x"), ToolError);
  assert.throws(() => vfs.write("/package.json", "{}"), ToolError);
  assert.throws(() => vfs.write("../secret.js", "x"), /\.\./);
  assert.throws(() => vfs.write("", "x"), ToolError);
});

test("files: a stored file whose name the agent cannot use is handed back unchanged", () => {
  const vfs = createVfs({ "/App.js": { code: "a" }, "/components/Café.js": { code: "keep me" } });
  assert.deepEqual(vfs.paths(), ["/App.js"]);
  assert.deepEqual(vfs.toObject()["/components/Café.js"], { code: "keep me" });
});

// ---------- project check ----------

test("check: a correct project passes", () => {
  const result = checkProject({ "/App.js": GOOD_APP, "/components/Header.js": GOOD_HEADER }, CHECK);
  assert.equal(result.ok, true, formatProblems(result));
});

test("check: syntax error is reported with its line", () => {
  const result = checkProject({ "/App.js": "export default function App() {\n  return <div>\n}" }, CHECK);
  assert.equal(result.ok, false);
  assert.match(result.problems[0].message, /Syntax error/);
  assert.equal(result.problems[0].file, "/App.js");
});

test("check: import of a missing file", () => {
  const result = checkProject({ "/App.js": GOOD_APP }, CHECK);
  assert.match(formatProblems(result), /"\.\/components\/Header", but that file does not exist/);
});

test("check: package that is not installed", () => {
  const code = `import axios from "axios";\nexport default function App() { return null; }`;
  const result = checkProject({ "/App.js": code }, CHECK);
  assert.match(formatProblems(result), /"axios", which is not installed/);
});

test("check: default and named imports must match the exports", () => {
  const named = checkProject(
    { "/App.js": `import { Header } from "./Header";\nexport default () => <Header />;`, "/Header.js": GOOD_HEADER },
    CHECK
  );
  assert.match(formatProblems(named), /does not export "Header".*without braces/);
  const dflt = checkProject(
    { "/App.js": `import Header from "./Header";\nexport default () => <Header />;`, "/Header.js": `export const Header = () => null;` },
    CHECK
  );
  assert.match(formatProblems(dflt), /has no default export/);
});

test("check: icon names that do not exist", () => {
  const code = `import { Plus, MadeUpIcon } from "lucide-react";\nexport default () => <Plus />;`;
  const result = checkProject({ "/App.js": code }, CHECK);
  assert.equal(result.problems.length, 1);
  assert.match(result.problems[0].message, /"MadeUpIcon" does not exist/);
});

test("check: App.js is required and needs a default export", () => {
  assert.match(formatProblems(checkProject({}, CHECK)), /needs a \/App\.js/);
  assert.match(formatProblems(checkProject({ "/App.js": "export const App = 1;" }, CHECK)), /must have a default export/);
});

test("check: the sandbox's own files and re-exports are accepted", () => {
  const result = checkProject(
    {
      "/App.js": `import "./styles.css";\nimport { A } from "./lib";\nexport default () => A;`,
      "/lib/index.js": `export * from "./a";`,
      "/lib/a.js": `export const A = 1;`,
    },
    CHECK
  );
  assert.equal(result.ok, true, formatProblems(result));
});

// ---------- the loop ----------

test("loop: writes files, checks, then answers", async () => {
  const provider = scripted([
    { calls: [{ name: "write_file", args: { path: "/App.js", content: GOOD_APP } }, { name: "write_file", args: { path: "/components/Header.js", content: GOOD_HEADER } }] },
    { calls: [{ name: "check_project", args: {} }] },
    { text: "Your app is ready." },
  ]);
  const events = [];
  const result = await runAgent({ provider, files: {}, messages: ask("build it"), ...CHECK, onEvent: (e) => events.push(e) });
  assert.equal(result.stopReason, "done");
  assert.equal(result.text, "Your app is ready.");
  assert.deepEqual(result.changed, ["/App.js", "/components/Header.js"]);
  assert.equal(result.steps, 3);
  assert.deepEqual(result.usage, { inputTokens: 30, outputTokens: 15 });
  assert.equal(result.problems.length, 0);
  // The project was already checked clean, so no second automatic check.
  assert.equal(events.filter((e) => e.name === "check_project").length, 1);
  // The model was shown the tool results.
  const last = provider.requests.at(-1).messages.at(-1);
  assert.equal(last.role, "tool");
  assert.match(last.results[0].content, /No problems found/);
});

test("loop: does not accept 'done' while the project is broken", async () => {
  const provider = scripted([
    { calls: [{ name: "write_file", args: { path: "/App.js", content: GOOD_APP } }] },
    { text: "All done!" }, // wrong: Header.js is missing
    { calls: [{ name: "write_file", args: { path: "/components/Header.js", content: GOOD_HEADER } }] },
    { text: "Fixed and done." },
  ]);
  const result = await runAgent({ provider, files: {}, messages: ask("build it"), ...CHECK });
  assert.equal(result.text, "Fixed and done.");
  assert.equal(result.problems.length, 0);
  const pushedBack = provider.requests[2].messages.at(-1);
  assert.equal(pushedBack.role, "user");
  assert.match(pushedBack.text, /automatic check.*found problems/s);
  assert.match(pushedBack.text, /components\/Header/);
});

test("loop: gives up pushing back after the limit and reports what is left", async () => {
  const provider = scripted([
    { calls: [{ name: "write_file", args: { path: "/App.js", content: GOOD_APP } }] },
    { text: "Done, honestly." },
  ]);
  const result = await runAgent({ provider, files: {}, messages: ask("build it"), ...CHECK, maxAutoChecks: 2 });
  assert.equal(result.stopReason, "done");
  assert.equal(result.problems.length, 1);
  assert.equal(result.steps, 4); // write, then "done" three times (two push-backs)
});

test("loop: tool mistakes go back to the model instead of crashing", async () => {
  const provider = scripted([
    { calls: [{ name: "read_file", args: { path: "/Missing.js" } }, { name: "fly_away", args: {} }, { name: "write_file", args: {}, argsError: "Unexpected end of JSON" }] },
    { text: "I only answered a question." },
  ]);
  const events = [];
  const result = await runAgent({ provider, files: { "/App.js": GOOD_APP }, messages: ask("hi"), ...CHECK, onEvent: (e) => events.push(e) });
  assert.equal(result.stopReason, "done");
  const results = provider.requests[1].messages.at(-1).results;
  assert.equal(results.every((r) => r.isError), true);
  assert.match(results[0].content, /does not exist/);
  assert.match(results[1].content, /no tool called "fly_away"/);
  assert.match(results[2].content, /not valid JSON/);
  assert.equal(events.filter((e) => e.type === "tool" && !e.ok).length, 3);
  // Nothing changed, so the files come back untouched and unchecked.
  assert.deepEqual(result.changed, []);
});

test("loop: keeps the work done so far when the model drops out", async () => {
  let n = 0;
  const flaky = {
    async generate() {
      n += 1;
      if (n === 1) return { message: { role: "assistant", text: "", toolCalls: [{ id: "a", name: "write_file", args: { path: "/App.js", content: GOOD_APP } }] }, usage: {} };
      throw Object.assign(new Error("503 high demand"), { retryable: true });
    },
  };
  const result = await runAgent({ provider: flaky, files: {}, messages: ask("build it"), ...CHECK });
  assert.equal(result.stopReason, "model_error");
  assert.deepEqual(result.changed, ["/App.js"]);
  assert.match(result.text, /stopped answering/);
  assert.equal(result.problems.length, 1); // Header.js was never written, and we say so
  // With nothing done yet there is nothing to keep, so the error is raised.
  const dead = { generate: async () => { throw new Error("down"); } };
  await assert.rejects(runAgent({ provider: dead, files: {}, messages: ask("build it"), ...CHECK }), /down/);
});

test("loop: at most 16 tools run from one reply, and every call gets an answer", async () => {
  const many = Array.from({ length: 20 }, () => ({ name: "list_files", args: {} }));
  const provider = scripted([{ calls: many }, { text: "Done." }]);
  const events = [];
  const files = { "/App.js": GOOD_APP, "/components/Header.js": GOOD_HEADER };
  const result = await runAgent({ provider, files, messages: ask("hi"), ...CHECK, onEvent: (e) => events.push(e) });
  assert.equal(result.stopReason, "done");
  const answers = provider.requests[1].messages.at(-1);
  assert.equal(answers.role, "tool");
  assert.equal(answers.results.length, 20);
  assert.equal(answers.results.filter((r) => r.isError).length, 4);
  assert.match(answers.results.at(-1).content, /at most 16 tools/);
  assert.equal(events.filter((e) => e.type === "tool").length, 16);
});

test("loop: tools are not run once the time is up", async () => {
  const provider = scripted([
    { calls: [{ name: "write_file", args: { path: "/App.js", content: GOOD_APP } }] },
    { text: "Done." },
  ]);
  const result = await runAgent({ provider, files: {}, messages: ask("hi"), ...CHECK, hardDeadline: Date.now() - 1 });
  const answers = provider.requests[1].messages.at(-1);
  assert.match(answers.results[0].content, /time for this request is up/);
  assert.deepEqual(result.changed, []);
});

test("loop: stops at the step limit", async () => {
  const provider = scripted([{ calls: [{ name: "list_files", args: {} }] }]);
  const result = await runAgent({ provider, files: {}, messages: ask("loop forever"), ...CHECK, maxSteps: 5 });
  assert.equal(result.stopReason, "max_steps");
  assert.equal(result.steps, 5);
  assert.match(result.text, /ran out of steps/);
});

test("loop: an empty reply is asked again, then given up on", async () => {
  const recovers = scripted([{ text: "" }, { text: "Here is the answer." }]);
  const ok = await runAgent({ provider: recovers, files: {}, messages: ask("hi"), ...CHECK });
  assert.equal(ok.text, "Here is the answer.");
  assert.match(recovers.requests[1].messages.at(-1).text, /last reply was empty/);

  const silent = await runAgent({ provider: scripted([{ text: "" }]), files: {}, messages: ask("hi"), ...CHECK });
  assert.equal(silent.stopReason, "empty_reply");
});

test("loop: chat history is cleaned up and the file list is attached", async () => {
  const provider = scripted([{ text: "ok" }]);
  await runAgent({
    provider,
    files: { "/App.js": GOOD_APP },
    messages: [
      { role: "ai", content: "stray opening message" },
      { role: "user", content: "make an app" },
      { role: "error", content: "ignored" },
      { role: "ai", content: "made it" },
      { role: "preview", content: "The preview shows an error" },
      { role: "user", content: "and make it blue" },
    ],
    ...CHECK,
  });
  const sent = provider.requests[0].messages;
  assert.deepEqual(sent.map((m) => m.role), ["user", "assistant", "user"]);
  assert.match(sent[2].text, /preview shows an error\n\nand make it blue/);
  assert.match(sent[2].text, /<project_files>\n\/App\.js \(3 lines\)/);
  await assert.rejects(
    runAgent({ provider, files: {}, messages: [{ role: "ai", content: "x" }], ...CHECK }),
    /must end with a message from the user/
  );
});

// ---------- model connections ----------

function fakeFetch(responses) {
  const calls = [];
  let n = 0;
  const fn = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body), headers: init.headers });
    const r = responses[Math.min(n, responses.length - 1)];
    n += 1;
    return { ok: r.status === 200, status: r.status, headers: new Headers(), text: async () => JSON.stringify(r.body) };
  };
  fn.calls = calls;
  return fn;
}
const noSleep = async () => {};
const TOOLS = [
  { name: "list_files", description: "List", parameters: { type: "object", properties: {} } },
  { name: "read_file", description: "Read", parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"] } },
];

test("gemini: request and reply are translated both ways", async () => {
  const modelParts = [
    { text: "Let me look." },
    { functionCall: { name: "read_file", args: { path: "/App.js" } }, thoughtSignature: "sig123" },
  ];
  const fetchImpl = fakeFetch([
    { status: 200, body: { candidates: [{ content: { role: "model", parts: modelParts }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 7 } } },
    { status: 200, body: { candidates: [{ content: { role: "model", parts: [{ text: "Done." }] } }], usageMetadata: {} } },
  ]);
  const provider = createGeminiProvider({ apiKey: "k", model: "m1", fallbackModels: [], fetchImpl, sleep: noSleep });

  const first = await provider.generate({ system: "SYS", messages: [{ role: "user", text: "hi" }], tools: TOOLS });
  assert.equal(first.message.text, "Let me look.");
  assert.deepEqual(first.message.toolCalls.map((c) => [c.name, c.args]), [["read_file", { path: "/App.js" }]]);
  assert.deepEqual(first.usage, { inputTokens: 100, outputTokens: 27 });

  const sent = fetchImpl.calls[0];
  assert.match(sent.url, /\/models\/m1:generateContent$/);
  assert.equal(sent.headers["x-goog-api-key"], "k");
  assert.equal(sent.body.systemInstruction.parts[0].text, "SYS");
  const declared = sent.body.tools[0].functionDeclarations;
  assert.equal("parameters" in declared[0], false); // no empty schema
  assert.deepEqual(declared[1].parameters.required, ["path"]);

  await provider.generate({
    system: "SYS",
    messages: [
      { role: "user", text: "hi" },
      first.message,
      { role: "tool", results: [{ id: first.message.toolCalls[0].id, name: "read_file", content: "code", isError: false }] },
      { role: "user", text: "extra note" },
    ],
    tools: TOOLS,
  });
  const contents = fetchImpl.calls[1].body.contents;
  assert.deepEqual(contents.map((c) => c.role), ["user", "model", "user"]);
  assert.deepEqual(contents[1].parts, modelParts); // signature kept
  assert.deepEqual(contents[2].parts[0], { functionResponse: { name: "read_file", response: { result: "code" } } });
  assert.deepEqual(contents[2].parts[1], { text: "extra note" }); // merged, turns alternate
});

test("gemini: switches to the fallback model when the main one is busy, and stays there", async () => {
  const ok = { status: 200, body: { candidates: [{ content: { parts: [{ text: "hi" }] } }] } };
  const busy = { status: 503, body: { error: { message: "high demand" } } };
  const fetchImpl = fakeFetch([busy, busy, ok, ok, ok]);
  const switched = [];
  const health = new Map();
  let clock = 1000;
  const options = { apiKey: "k", model: "big", fallbackModels: ["small"], fetchImpl, sleep: noSleep, health, now: () => clock, onFallback: (i) => switched.push(i) };
  const provider = createGeminiProvider(options);
  const reply = await provider.generate({ system: "s", messages: [{ role: "user", text: "hi" }] });
  assert.equal(reply.message.text, "hi");
  assert.equal(provider.model, "small");
  assert.equal(switched.length, 1);
  await provider.generate({ system: "s", messages: [{ role: "user", text: "again" }] });
  // A new request soon after skips the busy model straight away...
  assert.equal(createGeminiProvider(options).model, "small");
  // ...and gives it another chance once the cool-down is over.
  clock += 11 * 60 * 1000;
  const later = createGeminiProvider(options);
  assert.equal(later.model, "big");
  await later.generate({ system: "s", messages: [{ role: "user", text: "later" }] });
  assert.deepEqual(fetchImpl.calls.map((c) => c.url.match(/models\/(\w+):/)[1]), ["big", "big", "small", "small", "big"]);
});

test("gemini: a retired model (404) falls through to the next one", async () => {
  const fetchImpl = fakeFetch([
    { status: 404, body: { error: { message: "models/old is not found" } } },
    { status: 200, body: { candidates: [{ content: { parts: [{ text: "hi" }] } }] } },
  ]);
  const provider = createGeminiProvider({ apiKey: "k", model: "old", fallbackModels: ["new"], fetchImpl, sleep: noSleep, health: new Map() });
  const reply = await provider.generate({ system: "s", messages: [{ role: "user", text: "hi" }] });
  assert.equal(reply.message.text, "hi");
  assert.equal(provider.model, "new");
  assert.equal(fetchImpl.calls.length, 2);
});

test("gemini: a bad request is not retried and an empty reply is passed on", async () => {
  const bad = fakeFetch([{ status: 400, body: { error: { message: "Invalid argument" } } }]);
  const provider = createGeminiProvider({ apiKey: "k", fallbackModels: [], fetchImpl: bad, sleep: noSleep });
  await assert.rejects(provider.generate({ system: "s", messages: [{ role: "user", text: "hi" }] }), /400.*Invalid argument/);
  assert.equal(bad.calls.length, 1);

  const empty = fakeFetch([{ status: 200, body: { candidates: [{ finishReason: "MALFORMED_FUNCTION_CALL" }] } }]);
  const reply = await createGeminiProvider({ apiKey: "k", fetchImpl: empty, sleep: noSleep }).generate({ system: "s", messages: [{ role: "user", text: "hi" }] });
  assert.equal(reply.message.text, "");
  assert.deepEqual(reply.message.toolCalls, []);
  assert.equal(reply.message.raw, undefined);
});

test("openai-compatible: translation, and broken JSON arguments are flagged", async () => {
  const fetchImpl = fakeFetch([
    {
      status: 200,
      body: {
        choices: [{ message: { content: null, tool_calls: [
          { id: "a", type: "function", function: { name: "read_file", arguments: '{"path":"/App.js"}' } },
          { id: "b", type: "function", function: { name: "read_file", arguments: '{"path":' } },
        ] } }],
        usage: { prompt_tokens: 9, completion_tokens: 4 },
      },
    },
  ]);
  const provider = createOpenAiProvider({ model: "qwen", baseUrl: "http://localhost:11434/v1/", fetchImpl, sleep: noSleep });
  const reply = await provider.generate({
    system: "SYS",
    messages: [
      { role: "user", text: "hi" },
      { role: "assistant", text: "", toolCalls: [{ id: "x", name: "list_files", args: {} }] },
      { role: "tool", results: [{ id: "x", name: "list_files", content: "none", isError: false }] },
    ],
    tools: TOOLS,
  });
  assert.deepEqual(reply.message.toolCalls[0], { id: "a", name: "read_file", args: { path: "/App.js" } });
  assert.ok(reply.message.toolCalls[1].argsError);
  assert.deepEqual(reply.usage, { inputTokens: 9, outputTokens: 4 });

  const sent = fetchImpl.calls[0];
  assert.equal(sent.url, "http://localhost:11434/v1/chat/completions");
  assert.equal("authorization" in sent.headers, false);
  assert.deepEqual(sent.body.messages.map((m) => m.role), ["system", "user", "assistant", "tool"]);
  assert.equal(sent.body.messages[2].tool_calls[0].function.arguments, "{}");
  assert.equal(sent.body.messages[3].tool_call_id, "x");
  assert.equal(sent.body.tools[1].function.name, "read_file");
});

test("settings: the model connection is picked from the server settings", () => {
  assert.equal(providerFromEnv({ GEMINI_API_KEY: "k" }).name, "gemini");
  assert.equal(providerFromEnv({ NEXT_PUBLIC_GEMINI_API_KEY: "k" }).model, "gemini-flash-latest");
  assert.equal(providerFromEnv({ GEMINI_API_KEY: "k", AGENT_MODEL: "x" }).model, "x");
  const local = providerFromEnv({ AGENT_PROVIDER: "openai", AGENT_MODEL: "qwen", OPENAI_BASE_URL: "http://localhost:11434/v1" });
  assert.deepEqual([local.name, local.model], ["openai", "qwen"]);
  assert.throws(() => providerFromEnv({}), ConfigError);
  assert.throws(() => providerFromEnv({ AGENT_PROVIDER: "openai" }), /AGENT_MODEL/);
  assert.throws(() => providerFromEnv({ AGENT_PROVIDER: "other" }), /Unknown AGENT_PROVIDER/);
});
