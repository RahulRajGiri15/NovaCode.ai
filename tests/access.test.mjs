// The database's sign-in rules: a person can only read and change their own
// data, and only our server can count use.

import test from "node:test";
import assert from "node:assert/strict";

import { fakeCtx, as, SERVER } from "./fakeDb.mjs";
import { ensureUser, me } from "../lib/data/users.mjs";
import {
  getConversation,
  listConversations,
  removeConversation,
  saveConversation,
} from "../lib/data/conversations.mjs";
import { createWorkspace, getWorkspace, listWorkspaces, removeWorkspace, saveWorkspace } from "../lib/data/workspaces.mjs";
import { consumeUsage, refundUsage, usageToday } from "../lib/data/usage.mjs";
import { cleanMessages, titleFrom } from "../lib/data/shape.mjs";

const ANA = "ana@example.com";
const BEN = "ben@example.com";
const refusedWith = (code) => (error) => error?.data?.code === code;

test("access: signed out, nothing can be read or written", async () => {
  const nobody = as(fakeCtx(), null);
  assert.deepEqual(await listConversations(nobody), []);
  assert.deepEqual(await listWorkspaces(nobody), []);
  assert.equal(await me(nobody), null);
  await assert.rejects(ensureUser(nobody, { name: "x" }), refusedWith("signin"));
  await assert.rejects(saveConversation(nobody, { messages: [] }), refusedWith("signin"));
  await assert.rejects(createWorkspace(nobody, { messages: [] }), refusedWith("signin"));
  await assert.rejects(getConversation(nobody, { id: "conversations:1" }), refusedWith("signin"));
});

test("access: a token from somewhere else is treated as signed out", async () => {
  const stranger = as(fakeCtx(), ANA, "https://accounts.example.com");
  await assert.rejects(ensureUser(stranger, { name: "x" }), refusedWith("signin"));
  assert.deepEqual(await listConversations(stranger), []);
});

test("access: signing in twice keeps one account and updates the profile", async () => {
  const db = fakeCtx();
  const first = await ensureUser(as(db, ANA), { name: "Ana", picture: "a.png" });
  const second = await ensureUser(as(db, ANA), { name: "Ana B", picture: "b.png" });
  assert.equal(first, second);
  assert.deepEqual(await me(as(db, ANA)), { email: ANA, name: "Ana B", picture: "b.png" });
});

test("access: a conversation is only its owner's", async () => {
  const db = fakeCtx();
  const id = await saveConversation(as(db, ANA), { messages: [{ role: "user", content: "Ana's question" }] }, 1000);
  assert.equal((await getConversation(as(db, ANA), { id })).title, "Ana's question");
  assert.equal(await getConversation(as(db, BEN), { id }), null);
  assert.deepEqual(await listConversations(as(db, BEN)), []);
  await assert.rejects(saveConversation(as(db, BEN), { id, messages: [] }), refusedWith("missing"));
  assert.equal(await removeConversation(as(db, BEN), { id }), false);
  assert.equal((await getConversation(as(db, ANA), { id })).messages.length, 1);
  assert.equal(await removeConversation(as(db, ANA), { id }), true);
  assert.equal(await getConversation(as(db, ANA), { id }), null);
});

test("access: the owner on a conversation comes from the sign-in, never from the request", async () => {
  const db = fakeCtx();
  const id = await saveConversation(as(db, BEN), { owner: ANA, messages: [{ role: "user", content: "hi" }] });
  assert.equal((await db.db.get(id)).owner, BEN);
});

test("access: conversations list newest first, without their messages", async () => {
  const db = fakeCtx();
  const older = await saveConversation(as(db, ANA), { messages: [{ role: "user", content: "older" }] }, 1000);
  const newer = await saveConversation(as(db, ANA), { messages: [{ role: "user", content: "newer" }] }, 2000);
  assert.deepEqual(await listConversations(as(db, ANA)), [
    { id: newer, title: "newer", updatedAt: 2000 },
    { id: older, title: "older", updatedAt: 1000 },
  ]);
});

test("access: a project is only its owner's, including through an older duplicate account", async () => {
  const db = fakeCtx();
  // Ana has two account rows from the time sign-in could create duplicates.
  const oldAccount = await db.db.insert("users", { name: "Ana", email: ANA, picture: "", uid: "1" });
  await db.db.insert("users", { name: "Ana", email: ANA, picture: "", uid: "2" });
  await ensureUser(as(db, BEN), { name: "Ben" });
  // A project with no title and no date, tied to one of the rows.
  const legacy = await db.db.insert("workspace", {
    user: oldAccount,
    messages: [{ role: "user", content: "Build a to-do app" }],
    fileData: { "/App.js": { code: "x" } },
  });
  const fresh = await createWorkspace(as(db, ANA), { messages: [{ role: "user", content: "A quiz" }] }, 5000);

  const mine = await listWorkspaces(as(db, ANA));
  assert.deepEqual(mine.map((row) => row.title), ["A quiz", "Build a to-do app"]);
  assert.deepEqual((await getWorkspace(as(db, ANA), { id: legacy })).files, { "/App.js": { code: "x" } });

  assert.deepEqual(await listWorkspaces(as(db, BEN)), []);
  assert.equal(await getWorkspace(as(db, BEN), { id: legacy }), null);
  await assert.rejects(saveWorkspace(as(db, BEN), { id: fresh, files: {} }), refusedWith("missing"));
  assert.equal(await removeWorkspace(as(db, BEN), { id: fresh }), false);
  assert.equal(await removeWorkspace(as(db, ANA), { id: fresh }), true);
});

test("access: saving a project keeps what was not sent", async () => {
  const db = fakeCtx();
  await ensureUser(as(db, ANA), { name: "Ana" });
  const id = await createWorkspace(as(db, ANA), { messages: [{ role: "user", content: "A quiz" }] });
  await saveWorkspace(as(db, ANA), { id, files: { "/App.js": { code: "one" } } });
  await saveWorkspace(as(db, ANA), { id, messages: [{ role: "user", content: "A quiz" }, { role: "ai", content: "Done" }] });
  const saved = await getWorkspace(as(db, ANA), { id });
  assert.equal(saved.messages.length, 2);
  assert.deepEqual(saved.files, { "/App.js": { code: "one" } });
});

test("limit: only the server can count, and the count stops at the limit", async () => {
  const db = fakeCtx();
  const now = Date.UTC(2026, 11, 18, 10);
  await assert.rejects(consumeUsage(as(db, ANA), { kind: "chat", limit: 2 }, now), refusedWith("forbidden"));
  await assert.rejects(refundUsage(as(db, ANA), { kind: "chat" }, now), refusedWith("forbidden"));
  await assert.rejects(usageToday(as(db, ANA), {}, now), refusedWith("forbidden"));

  const server = as(db, ANA, SERVER);
  assert.equal((await consumeUsage(server, { kind: "chat", limit: 2 }, now)).allowed, true);
  assert.equal((await consumeUsage(server, { kind: "chat", limit: 2 }, now)).allowed, true);
  const third = await consumeUsage(server, { kind: "chat", limit: 2 }, now);
  assert.equal(third.allowed, false);
  assert.deepEqual(third.counts, { chat: 2, build: 0, fix: 0 });
  // Builds are counted apart from chat, and other people have their own count.
  assert.equal((await consumeUsage(server, { kind: "build", limit: 1 }, now)).allowed, true);
  assert.equal((await consumeUsage(as(db, BEN, SERVER), { kind: "chat", limit: 2 }, now)).allowed, true);
});

test("limit: a new day starts from zero, and a failed request is given back", async () => {
  const db = fakeCtx();
  const server = as(db, ANA, SERVER);
  const today = Date.UTC(2026, 11, 18, 23, 59);
  const tomorrow = Date.UTC(2026, 11, 19, 0, 1);
  await consumeUsage(server, { kind: "chat", limit: 1 }, today);
  assert.equal((await consumeUsage(server, { kind: "chat", limit: 1 }, today)).allowed, false);
  assert.equal((await consumeUsage(server, { kind: "chat", limit: 1 }, tomorrow)).allowed, true);

  await refundUsage(server, { kind: "chat" }, tomorrow);
  assert.deepEqual(await usageToday(server, {}, tomorrow), { chat: 0, build: 0, fix: 0 });
  await refundUsage(server, { kind: "chat" }, tomorrow);
  assert.equal((await usageToday(server, {}, tomorrow)).chat, 0);
});

test("limit: a limit of zero turns a mode off", async () => {
  const server = as(fakeCtx(), ANA, SERVER);
  assert.equal((await consumeUsage(server, { kind: "build", limit: 0 })).allowed, false);
});

test("stored messages are trimmed to safe sizes and odd entries are dropped", () => {
  const cleaned = cleanMessages(
    [
      { role: "user", content: "a".repeat(50) },
      { role: "error", content: "shown on screen only" },
      { role: "ai", content: "b".repeat(50), model: "gemini-flash", extra: "dropped" },
      { role: "ai" },
      null,
    ],
    { messages: 10, messageChars: 20, totalBytes: 1000 }
  );
  assert.deepEqual(cleaned, [
    { role: "user", content: "a".repeat(20) },
    { role: "ai", content: "b".repeat(20), model: "gemini-flash" },
  ]);
  assert.equal(titleFrom([{ role: "user", content: "  Build   a\nquiz  " }]), "Build a quiz");
  assert.equal(titleFrom([], "New chat"), "New chat");
});

test("a project too large to store whole is refused, never saved in part", async () => {
  const db = fakeCtx();
  await ensureUser(as(db, ANA), { name: "Ana" });
  const id = await createWorkspace(as(db, ANA), { messages: [{ role: "user", content: "A big app" }] });
  const files = { "/App.js": { code: "a".repeat(300_000) }, "/data.js": { code: "b".repeat(300_000) } };
  await assert.rejects(saveWorkspace(as(db, ANA), { id, files }), refusedWith("too_large"));
  assert.equal((await db.db.get(id)).fileData?.["/App.js"], undefined);
});

test("a person with a great deal saved still gets a list, and must make room before adding more", async () => {
  const ctx = fakeCtx();
  const ann = as(ctx, "ann@example.com");
  const user = await ensureUser(ann, { name: "Ann" });
  const big = "x".repeat(400_000);
  for (let n = 0; n < 30; n += 1) {
    await ctx.db.insert("conversations", { owner: "ann@example.com", title: `chat ${n}`, messages: [{ role: "user", content: big }], updatedAt: n });
    await ctx.db.insert("workspace", { user, messages: [{ role: "user", content: big }], title: `app ${n}` });
  }
  const chats = await listConversations(ann);
  assert.ok(chats.length >= 19 && chats.length <= 21, `read ${chats.length} rows`);
  assert.equal(chats[0].title, "chat 29", "the newest come first");
  const apps = await listWorkspaces(ann);
  assert.ok(apps.length >= 19 && apps.length <= 21, `read ${apps.length} rows`);
  assert.equal(apps[0].title, "app 29");
  const message = [{ role: "user", content: "hi" }];
  await assert.rejects(saveConversation(ann, { messages: message }), (error) => error.data?.code === "full");
  await assert.rejects(createWorkspace(ann, { messages: message }), (error) => error.data?.code === "full");
  await saveConversation(ann, { id: chats[0].id, messages: message });
});
