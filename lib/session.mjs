// Proof, held in a cookie the browser cannot read or change, that the visitor
// signed in with Google. The server checks it before spending the AI keys.

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "nc_session";
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

// SESSION_SECRET signs the cookie. On a developer's machine, without it,
// the key is derived from another secret only the server holds.
function signingKey(env) {
  // The live site must have its own secret: a key shared with a model
  // service must never be able to sign someone in.
  const seed =
    env.SESSION_SECRET ||
    (env.NODE_ENV === "production" ? null : env.CONVEX_AUTH_PRIVATE_KEY || env.GEMINI_API_KEY);
  if (!seed) return null;
  // The label is part of the key: changing it signs everyone out.
  return createHash("sha256").update(`novacode-session:${seed}`).digest();
}

function sign(payload, key) {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

export function createSessionToken(email, env = process.env, now = Date.now()) {
  const key = signingKey(env);
  if (!key) throw new Error("No server secret is available to sign sessions.");
  const payload = Buffer.from(
    JSON.stringify({ email, exp: Math.floor(now / 1000) + SESSION_MAX_AGE_SECONDS })
  ).toString("base64url");
  return `${payload}.${sign(payload, key)}`;
}

/** @returns {{ email: string } | null} */
export function readSessionToken(token, env = process.env, now = Date.now()) {
  const key = signingKey(env);
  if (!key || typeof token !== "string") return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(payload, key));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof data.email !== "string" || !data.email) return null;
    if (typeof data.exp !== "number" || data.exp * 1000 <= now) return null;
    return { email: data.email };
  } catch {
    return null;
  }
}

/**
 * Whether a request may use the AI. In production only signed-in visitors
 * may. On your own machine the check is skipped, so the /lab page works
 * without an account.
 * @returns {{ allowed: boolean, session: { email: string } | null }}
 */
export function agentAccess(cookieValue, env = process.env, now = Date.now()) {
  const session = readSessionToken(cookieValue, env, now);
  if (session) return { allowed: true, session };
  return { allowed: env.NODE_ENV !== "production", session: null };
}

/**
 * Asks Google whether an access token is real and was issued to THIS app.
 * The "issued to this app" part matters: without it, a token from any other
 * website that uses Google sign-in would be accepted.
 * @returns {Promise<{ email: string } | null>}
 */
export async function verifyGoogleAccessToken(accessToken, { clientId, fetchImpl = fetch } = {}) {
  if (typeof accessToken !== "string" || !accessToken || accessToken.length > 4096 || !clientId) return null;
  let response;
  try {
    response = await fetchImpl(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
      { signal: AbortSignal.timeout(10_000) }
    );
  } catch {
    return null;
  }
  if (!response.ok) return null;
  const info = await response.json().catch(() => null);
  if (!info || info.aud !== clientId) return null;
  if (!info.email || String(info.email_verified) !== "true") return null;
  if (!(Number(info.expires_in) > 0)) return null;
  return { email: info.email };
}
