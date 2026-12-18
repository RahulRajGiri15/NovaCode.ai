// Checks the database's sign-in rules against a real, running database:
//
//   node scripts/check-access.mjs
//
// It reads NEXT_PUBLIC_CONVEX_URL and CONVEX_AUTH_PRIVATE_KEY from
// .env.development.local (or the environment), signs in as two made-up
// people and makes sure neither can touch the other's data. It refuses to
// run against anything but a database on this computer, because it writes
// test rows.

import fs from "node:fs";
import assert from "node:assert/strict";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";
import { mintBrowserToken, mintServerToken } from "../lib/convexAuth.mjs";

for (const file of [".env.development.local"]) {
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const at = line.indexOf("=");
    if (at < 1 || line.trim().startsWith("#")) continue;
    const key = line.slice(0, at).trim();
    if (!(key in process.env)) process.env[key] = line.slice(at + 1).trim();
  }
}

const url = process.env.NEXT_PUBLIC_CONVEX_URL || "";
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) {
  console.error(`Refusing to run: ${url || "no database address"} is not a database on this computer.`);
  process.exit(1);
}

const as = (token) => {
  const client = new ConvexHttpClient(url);
  if (token) client.setAuth(token);
  return client;
};
const refused = async (promise, what) => {
  await assert.rejects(promise, undefined, what);
  console.log("  refused, as it should be:", what);
};
const ok = (what) => console.log("  ok:", what);

const stamp = Date.now();
const ana = `ana-${stamp}@example.com`;
const ben = `ben-${stamp}@example.com`;
const anaClient = as(mintBrowserToken(ana));
const benClient = as(mintBrowserToken(ben));
const nobody = as(null);

console.log("Signed out");
assert.deepEqual(await nobody.query(api.conversations.list, {}), []);
assert.deepEqual(await nobody.query(api.workspace.list, {}), []);
assert.equal(await nobody.query(api.users.current, {}), null);
ok("lists are empty and there is no profile");
await refused(nobody.mutation(api.users.ensure, { name: "x" }), "creating an account");
await refused(nobody.mutation(api.conversations.save, { messages: [] }), "saving a conversation");
await refused(nobody.mutation(api.workspace.create, { messages: [] }), "creating a project");
await refused(nobody.mutation(api.usage.consume, { kind: "chat", limit: 5 }), "counting use");

console.log("Two people");
await anaClient.mutation(api.users.ensure, { name: "Ana", picture: "" });
await benClient.mutation(api.users.ensure, { name: "Ben", picture: "" });
assert.equal((await anaClient.query(api.users.current, {})).email, ana);
const chat = await anaClient.mutation(api.conversations.save, {
  messages: [{ role: "user", content: "Ana's private question" }],
});
const project = await anaClient.mutation(api.workspace.create, {
  messages: [{ role: "user", content: "Ana's project" }],
});
assert.equal((await anaClient.query(api.conversations.get, { id: chat })).messages.length, 1);
assert.equal((await anaClient.query(api.conversations.list, {})).length, 1);
ok("Ana can read her own conversation and project");

assert.equal(await benClient.query(api.conversations.get, { id: chat }), null);
assert.equal(await benClient.query(api.workspace.get, { id: project }), null);
assert.deepEqual(await benClient.query(api.conversations.list, {}), []);
assert.deepEqual(await benClient.query(api.workspace.list, {}), []);
ok("Ben sees none of it");
await refused(benClient.mutation(api.conversations.save, { id: chat, messages: [] }), "Ben overwriting Ana's conversation");
await refused(benClient.mutation(api.workspace.save, { id: project, messages: [] }), "Ben overwriting Ana's project");
assert.equal(await benClient.mutation(api.conversations.remove, { id: chat }), false);
assert.equal(await benClient.mutation(api.workspace.remove, { id: project }), false);
assert.equal((await anaClient.query(api.conversations.get, { id: chat })).messages[0].content, "Ana's private question");
ok("Ben cannot delete it either");

console.log("Daily allowance");
await refused(anaClient.mutation(api.usage.consume, { kind: "chat", limit: 2 }), "a browser counting (or skipping) its own use");
await refused(anaClient.mutation(api.usage.refund, { kind: "chat" }), "a browser giving itself a use back");
const server = as(mintServerToken(ana));
assert.equal((await server.mutation(api.usage.consume, { kind: "chat", limit: 2 })).allowed, true);
assert.equal((await server.mutation(api.usage.consume, { kind: "chat", limit: 2 })).allowed, true);
const third = await server.mutation(api.usage.consume, { kind: "chat", limit: 2 });
assert.equal(third.allowed, false);
assert.equal(third.counts.chat, 2);
ok("the third message of a 2-a-day allowance is refused");
await server.mutation(api.usage.refund, { kind: "chat" });
assert.equal((await server.query(api.usage.today, {})).chat, 1);
ok("a failed message is given back");

console.log("A forged token");
const forged = mintBrowserToken(ana).split(".");
forged[1] = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(forged[1], "base64url")), sub: ben, email: ben })).toString("base64url");
const forger = as(forged.join("."));
await refused(forger.query(api.conversations.list, {}), "reading with a token whose name was changed after signing");
await refused(forger.mutation(api.conversations.save, { messages: [] }), "writing with that token");

await anaClient.mutation(api.conversations.remove, { id: chat });
await anaClient.mutation(api.workspace.remove, { id: project });
console.log("\nAll sign-in checks passed.");
