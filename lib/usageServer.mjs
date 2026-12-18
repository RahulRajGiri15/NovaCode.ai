// The server's side of the daily allowance: asks the database to count a use
// before the AI is called.

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";
import { convexAuthReady, mintServerToken } from "./convexAuth.mjs";
import { dailyLimits, usageSummary } from "./limits.mjs";

function clientFor(email, env) {
  const url = env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) throw new Error("NEXT_PUBLIC_CONVEX_URL is not set on the server.");
  const client = new ConvexHttpClient(url);
  client.setAuth(mintServerToken(email, env));
  return client;
}

/**
 * Counts one use for a signed-in person.
 * @returns {{ allowed: boolean, usage: object | null }}
 *   `usage` is null when there is nobody to count for (the local test pages).
 */
export async function countUse(email, kind, env = process.env) {
  if (!email) return { allowed: true, usage: null };
  if (!convexAuthReady(env)) {
    // Without the signing key nothing can be counted. On the live site that
    // is a setup mistake, and the AI stays off rather than run unmetered.
    if (env.NODE_ENV === "production") throw new Error("CONVEX_AUTH_PRIVATE_KEY is not set on the server.");
    return { allowed: true, usage: null };
  }
  const limits = dailyLimits(env);
  const result = await clientFor(email, env).mutation(api.usage.consume, { kind, limit: limits[kind] });
  return { allowed: result.allowed, usage: usageSummary(result.counts, limits) };
}

/**
 * Gives a use back when the AI produced nothing at all. Never throws.
 * Returns today's use afterwards, or null when it could not be read.
 */
export async function giveBack(email, kind, env = process.env) {
  if (!email || !convexAuthReady(env)) return null;
  try {
    const counts = await clientFor(email, env).mutation(api.usage.refund, { kind });
    return counts && typeof counts === "object" ? usageSummary(counts, dailyLimits(env)) : null;
  } catch (error) {
    console.warn("[usage] could not give a use back:", error?.message);
    return null;
  }
}

/** Today's use for the settings screen, or null when it cannot be read. */
export async function readUsage(email, env = process.env) {
  if (!email || !convexAuthReady(env)) return null;
  try {
    const counts = await clientFor(email, env).query(api.usage.today, {});
    return usageSummary(counts, dailyLimits(env));
  } catch (error) {
    console.warn("[usage] could not read today's use:", error?.message);
    return null;
  }
}

export const LIMIT_MESSAGES = {
  chat: "You've reached today's limit for chat messages. It resets at midnight UTC.",
  build: "You've reached today's limit for builds. It resets at midnight UTC.",
  fix: "Today's automatic fixes are used up. You can still describe the problem yourself.",
};
