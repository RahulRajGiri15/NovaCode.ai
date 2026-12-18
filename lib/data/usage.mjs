// Counts each person's use per day. Only our own server may add to the
// count, so nobody can reset or skip their own.

import { requireServer } from "./access.mjs";
import { USAGE_KINDS, dayKey, spend } from "../limits.mjs";

const EMPTY = { chat: 0, build: 0, fix: 0 };

async function todayRow(ctx, email, day) {
  return await ctx.db
    .query("usage")
    .withIndex("by_owner_day", (q) => q.eq("owner", email).eq("day", day))
    .first();
}

const countsOf = (row) => ({ chat: row?.chat ?? 0, build: row?.build ?? 0, fix: row?.fix ?? 0 });

/** Counts one use if the person is under `limit` today. Runs as one transaction. */
export async function consumeUsage(ctx, { kind, limit }, now = Date.now()) {
  const email = await requireServer(ctx);
  if (!USAGE_KINDS.includes(kind)) throw new Error("Unknown kind of use.");
  const day = dayKey(now);
  const row = await todayRow(ctx, email, day);
  const result = spend(countsOf(row), kind, limit);
  if (result.allowed) {
    if (row) await ctx.db.patch(row._id, { [kind]: result.used });
    else await ctx.db.insert("usage", { owner: email, day, ...EMPTY, [kind]: result.used });
  }
  return { allowed: result.allowed, counts: countsOf(result.counts) };
}

/** Gives one use back, when the AI could not answer at all. */
export async function refundUsage(ctx, { kind }, now = Date.now()) {
  const email = await requireServer(ctx);
  if (!USAGE_KINDS.includes(kind)) throw new Error("Unknown kind of use.");
  const row = await todayRow(ctx, email, dayKey(now));
  const counts = countsOf(row);
  if (row && row[kind] > 0) {
    counts[kind] -= 1;
    await ctx.db.patch(row._id, { [kind]: counts[kind] });
  }
  return counts;
}

export async function usageToday(ctx, _args, now = Date.now()) {
  const email = await requireServer(ctx);
  return countsOf(await todayRow(ctx, email, dayKey(now)));
}
