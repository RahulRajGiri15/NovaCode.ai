// Run the agent from a terminal, without the website:
//
//   node scripts/agent-cli.mjs "Create a to-do app"
//   node scripts/agent-cli.mjs "Add a dark mode switch" --in run.json --out run.json
//
// --in   start from the files of an earlier run
// --out  save the result (files, answer, steps, token use) as JSON
//
// It reads the same settings as the website, from .env.local and
// .env.development.local.

import fs from "node:fs";
import { runAgent, providerFromEnv } from "../lib/agent/index.mjs";
import { IMPORTABLE_PACKAGES } from "../lib/agent/sandbox.mjs";
import { KNOWN_EXPORTS } from "../lib/agent/knownExports.mjs";

function loadEnvFile(path) {
  if (!fs.existsSync(path)) return;
  for (const line of fs.readFileSync(path, "utf8").split(/\r?\n/)) {
    const at = line.indexOf("=");
    if (at < 1 || line.trim().startsWith("#")) continue;
    const key = line.slice(0, at).trim();
    const value = line.slice(at + 1).trim().replace(/^["']|["']$/g, "");
    if (!(key in process.env)) process.env[key] = value;
  }
}

const args = process.argv.slice(2);
const flag = (name) => {
  const at = args.indexOf(name);
  return at >= 0 ? args.splice(at, 2)[1] : null;
};
const inFile = flag("--in");
const outFile = flag("--out");
const prompt = args.join(" ").trim();
if (!prompt) {
  console.error('Usage: node scripts/agent-cli.mjs "what to build" [--in file.json] [--out file.json]');
  process.exit(1);
}

loadEnvFile(".env.local");
loadEnvFile(".env.development.local");
const provider = providerFromEnv(process.env, {
  onFallback: (info) => console.log(`  (${info.from} is busy -> switching to ${info.to}: ${info.reason})`),
});
const previous = inFile ? JSON.parse(fs.readFileSync(inFile, "utf8")) : {};
const messages = [...(previous.messages || []), { role: "user", content: prompt }];

console.log(`Model: ${provider.name} / ${provider.model}`);
const started = Date.now();
const result = await runAgent({
  provider,
  files: previous.files || {},
  messages,
  packages: IMPORTABLE_PACKAGES,
  knownExports: KNOWN_EXPORTS,
  onEvent(event) {
    if (event.type === "thinking") console.log(`\n[step ${event.step}] thinking…`);
    else if (event.type === "note") console.log(`  note: ${event.text.slice(0, 200)}`);
    else if (event.type === "tool") {
      const extra =
        event.name === "check_project"
          ? `${event.problems} problem(s)${event.automatic ? " (automatic)" : ""}`
          : event.path || "";
      console.log(`  ${event.ok ? "ok " : "ERR"} ${event.name} ${extra}${event.ok ? "" : ` -> ${event.error}`}`);
    }
  },
});

const seconds = ((Date.now() - started) / 1000).toFixed(1);
console.log(`\nFinished: ${result.stopReason} in ${result.steps} steps, ${seconds}s`);
console.log(`Tokens: ${result.usage.inputTokens} in, ${result.usage.outputTokens} out`);
console.log(`Changed: ${result.changed.join(", ") || "(nothing)"}`);
console.log(`Problems left: ${result.problems.length}`);
console.log(`\nAnswer:\n${result.text}`);

if (outFile) {
  fs.writeFileSync(
    outFile,
    JSON.stringify({ ...result, messages: [...messages, { role: "ai", content: result.text }] }, null, 2)
  );
  console.log(`\nSaved to ${outFile}`);
}
