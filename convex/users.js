import { v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { ensureUser, me } from '../lib/data/users.mjs';

export const ensure = mutation({
  args: { name: v.optional(v.string()), picture: v.optional(v.string()) },
  handler: (ctx, args) => ensureUser(ctx, args),
});

export const current = query({ args: {}, handler: (ctx) => me(ctx) });
