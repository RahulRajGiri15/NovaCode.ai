// The daily allowance each signed-in person gets. The product is free, and
// the free model services are shared by everyone, so each person gets a fair
// share per day. Days are counted in UTC.
//
//   DAILY_CHAT_LIMIT    chat messages per day (default 30)
//   DAILY_BUILD_LIMIT   Code mode requests per day (default 5)
//
// "fix" is the automatic repair Code mode starts by itself when the preview
// shows an error. It is counted apart, so repairs do not eat the builds.

export const USAGE_KINDS = ["chat", "build", "fix"];

const DEFAULTS = { chat: 30, build: 5 };
const MAX_LIMIT = 10_000;

function readLimit(value, fallback) {
  // A setting left empty means "not set", not zero.
  if (value === undefined || value === null || String(value).trim() === "") return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0 || number > MAX_LIMIT) return fallback;
  return number;
}

export function dailyLimits(env = process.env) {
  const chat = readLimit(env.DAILY_CHAT_LIMIT, DEFAULTS.chat);
  const build = readLimit(env.DAILY_BUILD_LIMIT, DEFAULTS.build);
  return { chat, build, fix: build * 2 };
}

/** The UTC day a moment falls on, as "2026-12-18". */
export function dayKey(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10);
}

/** The moment (ms) the allowance is full again: the next midnight, UTC. */
export function nextReset(now = Date.now()) {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1);
}

/**
 * Decides one use. `counts` is today's tally so far ({ chat, build, fix }).
 * Returns whether it is allowed and the tally afterwards. A refused use is
 * not counted.
 */
export function spend(counts, kind, limit) {
  if (!USAGE_KINDS.includes(kind)) throw new Error(`Unknown kind of use: ${kind}`);
  const used = Math.max(0, Number(counts?.[kind]) || 0);
  if (!(limit > used)) return { allowed: false, used, counts: { ...counts } };
  return { allowed: true, used: used + 1, counts: { ...counts, [kind]: used + 1 } };
}

/** What the screen is told: how much is used and left today. */
export function usageSummary(counts, limits, now = Date.now()) {
  const used = (kind) => Math.max(0, Number(counts?.[kind]) || 0);
  return {
    chat: { used: used("chat"), limit: limits.chat },
    build: { used: used("build"), limit: limits.build },
    resetAt: nextReset(now),
  };
}
