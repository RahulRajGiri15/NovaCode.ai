import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, createVerify, createPublicKey } from "node:crypto";

import { mintBrowserToken, mintServerToken, jwksDataUri } from "../lib/convexAuth.mjs";
import { BROWSER_ISSUER, SERVER_ISSUER, TOKEN_AUDIENCE } from "../lib/data/access.mjs";
import { countUse } from "../lib/usageServer.mjs";
import authConfig from "../convex/auth.config.js";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = privateKey.export({ type: "pkcs8", format: "pem" });
const env = { CONVEX_AUTH_PRIVATE_KEY: Buffer.from(pem).toString("base64") };
const NOW = Date.UTC(2026, 11, 18, 12);

const decode = (part) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));

test("tokens: what the server signs is what the database is told to accept", () => {
  const accepted = authConfig.providers.map((provider) => `${provider.issuer} ${provider.applicationID} ${provider.algorithm}`);
  for (const [token, issuer] of [
    [mintBrowserToken("ana@example.com", env, NOW), BROWSER_ISSUER],
    [mintServerToken("ana@example.com", env, NOW), SERVER_ISSUER],
  ]) {
    const [header, claims] = token.split(".").map((part, index) => (index < 2 ? decode(part) : part));
    assert.equal(claims.iss, issuer);
    assert.equal(claims.aud, TOKEN_AUDIENCE);
    assert.equal(claims.sub, "ana@example.com");
    assert.ok(claims.exp > claims.iat);
    assert.ok(accepted.includes(`${claims.iss} ${claims.aud} ${header.alg}`), "the database config lists this issuer and audience");
  }
  assert.notEqual(BROWSER_ISSUER, SERVER_ISSUER);
});

test("tokens: the published key checks the signature and names the same key", () => {
  const token = mintBrowserToken("ana@example.com", env, NOW);
  const [head, body, signature] = token.split(".");
  const uri = jwksDataUri(pem);
  const jwks = JSON.parse(Buffer.from(uri.slice(uri.indexOf("base64,") + 7), "base64").toString("utf8"));
  assert.equal(jwks.keys.length, 1);
  assert.equal(jwks.keys[0].kid, decode(head).kid);
  assert.equal(jwks.keys[0].d, undefined, "the private half is never published");
  const key = createPublicKey({ key: jwks.keys[0], format: "jwk" });
  assert.ok(createVerify("RSA-SHA256").update(`${head}.${body}`).verify(key, signature, "base64url"));
});

test("usage: the live site refuses to run unmetered when the signing key is missing", async () => {
  await assert.rejects(() => countUse("ana@example.com", "chat", { NODE_ENV: "production" }));
  assert.deepEqual(await countUse("ana@example.com", "chat", {}), { allowed: true, usage: null });
  assert.deepEqual(await countUse(null, "chat", { NODE_ENV: "production" }), { allowed: true, usage: null });
});
