// Tests whether one model from lib/models.mjs can do Code mode: it must call
// the agent's tools correctly, several times in a row, and finish a small app.
//
//   node scripts/check-model.mjs gemini-flash
//   node scripts/check-model.mjs groq-gpt-oss-120b
//
// A model that passes can be given `code: true` in lib/models.mjs.
// Keys are read from .env.local, the same ones the website uses.

import fs from "node:fs";
import { runAgent } from "../lib/agent/index.mjs";
import { createChainProvider } from "../lib/agent/providers/chain.mjs";
import { IMPORTABLE_PACKAGES } from "../lib/agent/sandbox.mjs";
import { KNOWN_EXPORTS } from "../lib/agent/knownExports.mjs";
import { MODELS, PROVIDERS } from "../lib/models.mjs";

for (const file of [".env.local", ".env.development.local"]) {
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const at = line.indexOf("=");
    if (at < 1 || line.trim().startsWith("#")) continue;
    const key = line.slice(0, at).trim();
    if (!(key in process.env)) process.env[key] = line.slice(at + 1).trim().replace(/^["']|["']$/g, "");
  }
}

const id = process.argv[2];
const entry = MODELS.find((model) => model.id === id);
if (!entry) {
  console.error(`Usage: node scripts/check-model.mjs <id>\nKnown ids: ${MODELS.map((model) => model.id).join(", ")}`);
  process.exit(1);
}
const service = PROVIDERS[entry.provider];
const apiKey = service.apiKey(process.env);
if (!apiKey) {
  console.error(`The key for ${service.label} is not set, so ${id} cannot be tested.`);
  process.exit(1);
}

const provider = createChainProvider(
  [{ id: entry.id, label: entry.label, provider: entry.provider, model: entry.model, baseUrl: service.baseUrl(process.env), apiKey }],
  { health: new Map() }
);

const started = Date.now();
let toolCalls = 0;
let toolErrors = 0;
try {
  const result = await runAgent({
    provider,
    files: {},
    messages: [{ role: "user", content: "A counter with plus and minus buttons and a reset button." }],
    packages: IMPORTABLE_PACKAGES,
    knownExports: KNOWN_EXPORTS,
    onEvent(event) {
      if (event.type !== "tool") return;
      toolCalls += 1;
      if (!event.ok) toolErrors += 1;
    },
  });
  const seconds = Math.round((Date.now() - started) / 1000);
  const passed = result.changed.length > 0 && result.problems.length === 0 && toolCalls >= 2;
  console.log(
    `${passed ? "PASS" : "FAIL"} ${id}: ${result.stopReason} in ${result.steps} steps and ${seconds}s, ` +
      `${toolCalls} tool calls (${toolErrors} refused), ${result.changed.length} files written, ${result.problems.length} problems left`
  );
  process.exit(passed ? 0 : 1);
} catch (error) {
  console.log(`FAIL ${id}: ${error.message}`);
  process.exit(1);
}
