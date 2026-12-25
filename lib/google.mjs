// Google sign-in by going to Google's own page and back. It needs no pop-up
// window, which many browsers block.
//
// Google answers with an "id token": a short note, signed by Google, that says
// who the person is. Only the server reads it, and only after checking it.

import { createHash, createPublicKey, randomBytes, timingSafeEqual, verify } from "node:crypto";

export const SIGN_IN_COOKIE = "nc_signin";
export const SIGN_IN_MAX_AGE_SECONDS = 10 * 60;

const CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const CERTS_MAX_AGE_MS = 60 * 60 * 1000;
// A key we do not know may be a new one, so the list is read again, but not for
// every made-up key somebody sends.
const CERTS_MIN_AGE_MS = 60 * 1000;
const CLOCK_SLACK_SECONDS = 60;

/**
 * A secret used once, that ties Google's answer to the browser that asked.
 * The browser keeps the secret in a cookie. Google is given only its hash and
 * writes that in the note, so the note alone does not give the secret away.
 */
export const newSecret = () => randomBytes(32).toString("base64url");
const nonceFor = (secret) => createHash("sha256").update(secret).digest("base64url");

/**
 * The address of Google's sign-in page. `origin` must be one of the
 * "Authorised redirect URIs" of the Google client, written without a slash.
 */
export function googleSignInUrl({ clientId, origin, secret }) {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: origin,
    response_type: "id_token",
    scope: "openid email profile",
    prompt: "select_account",
    nonce: nonceFor(secret),
  }).toString();
  return url.toString();
}

let certs = { keys: [], readAt: -Infinity };

async function findKey(kid, { fetchImpl, now }) {
  const age = now - certs.readAt;
  const known = certs.keys.find((key) => key.kid === kid);
  if (known ? age < CERTS_MAX_AGE_MS : age < CERTS_MIN_AGE_MS) return known || null;
  const response = await fetchImpl(CERTS_URL, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Google's keys could not be read (${response.status}).`);
  const { keys } = await response.json();
  certs = { keys: Array.isArray(keys) ? keys : [], readAt: now };
  return certs.keys.find((key) => key.kid === kid) || null;
}

const decode = (part) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));

function same(a, b) {
  const [left, right] = [Buffer.from(String(a)), Buffer.from(String(b))];
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Checks that Google signed the token, for THIS app, for THIS browser, and
 * that it is still good.
 * @returns {Promise<{ email: string, name: string, picture: string } | null>}
 */
export async function verifyGoogleIdToken(token, { clientId, secret, fetchImpl = fetch, now = Date.now() } = {}) {
  if (typeof token !== "string" || token.length > 8192 || !clientId || !secret) return null;
  const [head, body, signature, extra] = token.split(".");
  if (!head || !body || !signature || extra !== undefined) return null;
  try {
    const header = decode(head);
    if (header.alg !== "RS256" || typeof header.kid !== "string") return null;
    const key = await findKey(header.kid, { fetchImpl, now });
    if (!key) return null;
    const signed = verify(
      "RSA-SHA256",
      Buffer.from(`${head}.${body}`),
      createPublicKey({ key, format: "jwk" }),
      Buffer.from(signature, "base64url")
    );
    if (!signed) return null;
    const claims = decode(body);
    if (!ISSUERS.includes(claims.iss) || claims.aud !== clientId) return null;
    if (typeof claims.exp !== "number" || (claims.exp + CLOCK_SLACK_SECONDS) * 1000 <= now) return null;
    if (!same(claims.nonce ?? "", nonceFor(secret))) return null;
    if (typeof claims.email !== "string" || !claims.email || claims.email_verified !== true) return null;
    const text = (value) => (typeof value === "string" ? value : "");
    return { email: claims.email, name: text(claims.name), picture: text(claims.picture) };
  } catch (error) {
    console.error("[google] The sign-in could not be checked:", error?.message);
    return null;
  }
}
