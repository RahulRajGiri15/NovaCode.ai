import test from "node:test";
import assert from "node:assert/strict";
import { agentAccess, createSessionToken, readSessionToken, verifyGoogleAccessToken, SESSION_MAX_AGE_SECONDS } from "../lib/session.mjs";

const ENV = { SESSION_SECRET: "test-secret" };
const NOW = 1_800_000_000_000;

test("session: a signed cookie is accepted and gives back the email", () => {
  const token = createSessionToken("a@example.com", ENV, NOW);
  assert.deepEqual(readSessionToken(token, ENV, NOW + 1000), { email: "a@example.com" });
});

test("session: changed, forged, expired or malformed cookies are refused", () => {
  const token = createSessionToken("a@example.com", ENV, NOW);
  const [payload, signature] = token.split(".");
  const forgedPayload = Buffer.from(JSON.stringify({ email: "evil@example.com", exp: 9e9 })).toString("base64url");
  assert.equal(readSessionToken(`${forgedPayload}.${signature}`, ENV, NOW), null);
  assert.equal(readSessionToken(`${payload}.${signature.slice(0, -2)}xx`, ENV, NOW), null);
  assert.equal(readSessionToken(token, { SESSION_SECRET: "another-secret" }, NOW), null);
  assert.equal(readSessionToken(token, ENV, NOW + (SESSION_MAX_AGE_SECONDS + 1) * 1000), null);
  for (const bad of [undefined, "", "abc", "a.b.c", `${payload}.`]) {
    assert.equal(readSessionToken(bad, ENV, NOW), null);
  }
});

test("session: on the live site the AI needs a valid sign-in cookie; locally it does not", () => {
  const live = { ...ENV, NODE_ENV: "production" };
  const token = createSessionToken("a@example.com", live, NOW);
  assert.deepEqual(agentAccess(token, live, NOW), { allowed: true, session: { email: "a@example.com" } });
  assert.equal(agentAccess(undefined, live, NOW).allowed, false);
  assert.equal(agentAccess(`${token}x`, live, NOW).allowed, false);
  assert.equal(agentAccess(token, { SESSION_SECRET: "another-secret", NODE_ENV: "production" }, NOW).allowed, false);
  assert.equal(agentAccess(undefined, { ...ENV, NODE_ENV: "development" }, NOW).allowed, true);
});

test("session: with no server secret at all, nobody is let in", () => {
  assert.throws(() => createSessionToken("a@example.com", {}, NOW));
  assert.equal(readSessionToken("x.y", {}, NOW), null);
});

test("session: off the live site, the AI key works as the signing secret when no other is set", () => {
  const env = { GEMINI_API_KEY: "key-1" };
  const token = createSessionToken("a@example.com", env, NOW);
  assert.deepEqual(readSessionToken(token, env, NOW), { email: "a@example.com" });
  assert.equal(readSessionToken(token, { GEMINI_API_KEY: "key-2" }, NOW), null);
  // A key with a public name is never used as a secret.
  assert.throws(() => createSessionToken("a@example.com", { NEXT_PUBLIC_GEMINI_API_KEY: "key-1" }, NOW));
});

test("session: the live site signs only with its own secret", () => {
  const live = { NODE_ENV: "production", GEMINI_API_KEY: "key-1", CONVEX_AUTH_PRIVATE_KEY: "key-2" };
  assert.throws(() => createSessionToken("a@example.com", live, NOW));
  const token = createSessionToken("a@example.com", { ...live, SESSION_SECRET: "s" }, NOW);
  assert.deepEqual(readSessionToken(token, { ...live, SESSION_SECRET: "s" }, NOW), { email: "a@example.com" });
  assert.equal(readSessionToken(token, live, NOW), null);
});

const google = (status, body) => async () => ({ ok: status === 200, status, json: async () => body });
const GOOD = { aud: "my-app", email: "a@example.com", email_verified: "true", expires_in: "3000" };

test("google: a token issued to this app is accepted", async () => {
  const user = await verifyGoogleAccessToken("tok", { clientId: "my-app", fetchImpl: google(200, GOOD) });
  assert.deepEqual(user, { email: "a@example.com" });
});

test("google: tokens for another app, unverified emails and failures are refused", async () => {
  const check = (status, body, token = "tok") =>
    verifyGoogleAccessToken(token, { clientId: "my-app", fetchImpl: google(status, body) });
  assert.equal(await check(200, { ...GOOD, aud: "someone-elses-app" }), null);
  assert.equal(await check(200, { ...GOOD, email_verified: "false" }), null);
  assert.equal(await check(200, { ...GOOD, email: undefined }), null);
  assert.equal(await check(200, { ...GOOD, expires_in: "0" }), null);
  assert.equal(await check(400, { error: "invalid_token" }), null);
  assert.equal(await check(200, GOOD, ""), null);
  assert.equal(await verifyGoogleAccessToken("tok", { clientId: "", fetchImpl: google(200, GOOD) }), null);
  const down = async () => {
    throw new Error("network");
  };
  assert.equal(await verifyGoogleAccessToken("tok", { clientId: "my-app", fetchImpl: down }), null);
});
