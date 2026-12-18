// Sign-in tokens for the database (Convex).
//
// After Google sign-in our server holds a signed cookie (lib/session.mjs).
// The database cannot read that cookie, so the server turns it into a
// short-lived token the database can check by itself. The token is signed
// with a private key only the server has; the database holds the public half
// (convex/auth.config.js).
//
//   CONVEX_AUTH_PRIVATE_KEY   the private key, as PEM text or as that text
//                             in base64 (one line, easier to paste)
//
// Make a pair with: node scripts/make-auth-keys.mjs

import { createHash, createPrivateKey, createPublicKey, createSign, randomUUID } from "node:crypto";
import { BROWSER_ISSUER, SERVER_ISSUER, TOKEN_AUDIENCE } from "./data/access.mjs";

export const BROWSER_TOKEN_SECONDS = 60 * 60;
const SERVER_TOKEN_SECONDS = 5 * 60;

const base64url = (value) => Buffer.from(value).toString("base64url");

function privateKeyFrom(env) {
  const raw = (env.CONVEX_AUTH_PRIVATE_KEY || "").trim();
  if (!raw) return null;
  const pem = raw.includes("-----BEGIN") ? raw.replace(/\\n/g, "\n") : Buffer.from(raw, "base64").toString("utf8");
  return createPrivateKey(pem);
}

/** Whether the server can sign database tokens at all. */
export function convexAuthReady(env = process.env) {
  return Boolean((env.CONVEX_AUTH_PRIVATE_KEY || "").trim());
}

function publicJwk(privateKey) {
  const jwk = createPublicKey(privateKey).export({ format: "jwk" });
  const kid = createHash("sha256").update(`${jwk.n}.${jwk.e}`).digest("base64url").slice(0, 16);
  return { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", use: "sig", kid };
}

/** The public half, in the form convex/auth.config.js reads from AUTH_JWKS. */
export function jwksDataUri(privateKeyPem) {
  const jwks = JSON.stringify({ keys: [publicJwk(createPrivateKey(privateKeyPem))] });
  return `data:text/plain;charset=utf-8;base64,${Buffer.from(jwks).toString("base64")}`;
}

function mint(email, issuer, seconds, env, now) {
  const key = privateKeyFrom(env);
  if (!key) throw new Error("CONVEX_AUTH_PRIVATE_KEY is not set on the server.");
  const issuedAt = Math.floor(now / 1000);
  const header = { alg: "RS256", typ: "JWT", kid: publicJwk(key).kid };
  const claims = {
    iss: issuer,
    aud: TOKEN_AUDIENCE,
    sub: email,
    email,
    iat: issuedAt,
    exp: issuedAt + seconds,
    jti: randomUUID(),
  };
  const body = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(claims))}`;
  const signature = createSign("RSA-SHA256").update(body).sign(key).toString("base64url");
  return `${body}.${signature}`;
}

/** The token handed to a signed-in browser. It only opens that person's own data. */
export function mintBrowserToken(email, env = process.env, now = Date.now()) {
  return mint(email, BROWSER_ISSUER, BROWSER_TOKEN_SECONDS, env, now);
}

/** A token that never leaves the server. Used to count a person's use. */
export function mintServerToken(email, env = process.env, now = Date.now()) {
  return mint(email, SERVER_ISSUER, SERVER_TOKEN_SECONDS, env, now);
}
