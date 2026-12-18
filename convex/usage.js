import { v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { consumeUsage, refundUsage, usageToday } from '../lib/data/usage.mjs';

const kind = v.union(v.literal('chat'), v.literal('build'), v.literal('fix'));

// All three are only for our own server (see requireServer).
export const consume = mutation({
  args: { kind, limit: v.number() },
  handler: (ctx, args) => consumeUsage(ctx, args),
});

export const refund = mutation({ args: { kind }, handler: (ctx, args) => refundUsage(ctx, args) });

export const today = query({ args: {}, handler: (ctx) => usageToday(ctx, {}) });
