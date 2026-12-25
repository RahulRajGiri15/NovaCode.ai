import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { googleSignInUrl, newSecret, verifyGoogleIdToken } from "../lib/google.mjs";
import { readGoogleReturn, signInProblem } from "../lib/client/googleReturn.mjs";

const NOW = 1_800_000_000_000;
const NONCE = new URL(googleSignInUrl({ clientId: "x", origin: "https://x.example", secret: "once" })).searchParams.get("nonce");
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const stranger = generateKeyPairSync("rsa", { modulusLength: 2048 });
const KEY = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256" };
const CLAIMS = {
  iss: "https://accounts.google.com",
  aud: "my-app",
  exp: NOW / 1000 + 3600,
  nonce: NONCE,
  email: "a@example.com",
  email_verified: true,
  name: "Ada",
  picture: "https://example.com/a.png",
};

const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
function token(claims = {}, { header = {}, key = privateKey } = {}) {
  const text = `${part({ alg: "RS256", kid: "k1", ...header })}.${part({ ...CLAIMS, ...claims })}`;
  return `${text}.${sign("RSA-SHA256", Buffer.from(text), key).toString("base64url")}`;
}
const googleKeys = async () => ({ ok: true, json: async () => ({ keys: [KEY] }) });
const check = (value, options) =>
  verifyGoogleIdToken(value, { clientId: "my-app", secret: "once", fetchImpl: googleKeys, now: NOW, ...options });

async function quietly(run) {
  const before = console.error;
  console.error = () => {};
  try {
    return await run();
  } finally {
    console.error = before;
  }
}

test("google: a note signed by Google for this app and this browser is accepted", async () => {
  assert.deepEqual(await check(token()), { email: "a@example.com", name: "Ada", picture: "https://example.com/a.png" });
  assert.deepEqual(await check(token({ name: undefined, picture: 5 })), { email: "a@example.com", name: "", picture: "" });
});

test("google: a note for another app or another browser is refused", async () => {
  assert.equal(await check(token({ aud: "someone-elses-app" })), null);
  assert.equal(await check(token({ nonce: "another" })), null);
  assert.equal(await check(token({ nonce: undefined })), null);
  assert.equal(await check(token(), { secret: undefined }), null, "no cookie from the start of the sign-in");
  assert.equal(await check(token(), { clientId: "" }), null);
  assert.equal(await check(token(), { secret: NONCE }), null, "what the note itself says does not open it elsewhere");
});

test("google: a forged, changed, old or unverified note is refused", async () => {
  assert.equal(await check(token({}, { key: stranger.privateKey })), null);
  const [head, , signature] = token().split(".");
  assert.equal(await check(`${head}.${part({ ...CLAIMS, email: "evil@example.com" })}.${signature}`), null);
  assert.equal(await check(`${part({ alg: "none", kid: "k1" })}.${part(CLAIMS)}.x`), null);
  assert.equal(await check(token({}, { header: { alg: "HS256" } })), null);
  assert.equal(await check(token({}, { header: { kid: "unknown" } })), null);
  assert.equal(await check(token({ iss: "https://evil.example" })), null);
  assert.equal(await check(token({ exp: NOW / 1000 - 120 })), null);
  assert.equal(await check(token({ exp: undefined })), null);
  assert.equal(await check(token({ email_verified: false })), null);
  assert.equal(await check(token({ email: undefined })), null);
  for (const bad of [undefined, "", "a.b", "a.b.c.d", "x".repeat(9000)]) assert.equal(await check(bad), null);
  assert.equal(await quietly(() => check("not.a.token")), null);
});

test("google: its keys are read again after an hour, and an outage signs nobody in", async () => {
  let reads = 0;
  const counting = async () => {
    reads += 1;
    return googleKeys();
  };
  const later = NOW + 24 * 3600 * 1000;
  const fresh = token({ exp: later / 1000 + 7200 });
  assert.ok(await check(fresh, { fetchImpl: counting, now: later }));
  assert.ok(await check(fresh, { fetchImpl: counting, now: later + 1000 }));
  assert.equal(reads, 1);
  assert.ok(await check(fresh, { fetchImpl: counting, now: later + 3_700_000 }));
  assert.equal(reads, 2);
  const unknown = token({ exp: later / 1000 + 7200 }, { header: { kid: "made-up" } });
  await check(unknown, { fetchImpl: counting, now: later + 3_701_000 });
  await check(unknown, { fetchImpl: counting, now: later + 3_702_000 });
  assert.equal(reads, 2, "made-up keys do not send us to Google every time");
  await check(unknown, { fetchImpl: counting, now: later + 3_770_000 });
  assert.equal(reads, 3, "a new key is found within a minute");
  const down = async () => {
    throw new Error("network");
  };
  assert.equal(await quietly(() => check(fresh, { fetchImpl: down, now: later + 7_500_000 })), null);
  const broken = async () => ({ ok: false, status: 500 });
  assert.equal(await quietly(() => check(fresh, { fetchImpl: broken, now: later + 7_500_000 })), null);
});

test("google: the sign-in page is asked for this app, this site and this browser", () => {
  const url = new URL(googleSignInUrl({ clientId: "my-app", origin: "https://site.example", secret: "once" }));
  assert.equal(url.origin + url.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    client_id: "my-app",
    redirect_uri: "https://site.example",
    response_type: "id_token",
    scope: "openid email profile",
    prompt: "select_account",
    nonce: NONCE,
  });
  assert.notEqual(NONCE, "once");
  assert.notEqual(newSecret(), newSecret());
  assert.ok(newSecret().length >= 40);
});

test("google: its answer is read from the address, and nothing else is", () => {
  assert.deepEqual(readGoogleReturn("#id_token=a.b.c&authuser=0&prompt=none"), { idToken: "a.b.c" });
  assert.deepEqual(readGoogleReturn("#error=access_denied"), { error: "access_denied" });
  for (const other of ["", "#", "#main", undefined, "#id_token="]) assert.equal(readGoogleReturn(other), null);
  assert.match(signInProblem("access_denied"), /cancelled/);
  assert.match(signInProblem("anything"), /try again/);
});
