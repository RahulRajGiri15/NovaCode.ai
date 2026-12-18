import { v } from 'convex/values';
import { mutation, query } from './_generated/server';
import {
  getConversation,
  listConversations,
  removeConversation,
  saveConversation,
} from '../lib/data/conversations.mjs';

export const list = query({ args: {}, handler: (ctx) => listConversations(ctx) });

export const get = query({
  args: { id: v.id('conversations') },
  handler: (ctx, args) => getConversation(ctx, args),
});

export const save = mutation({
  args: {
    id: v.optional(v.id('conversations')),
    messages: v.any(),
    model: v.optional(v.string()),
    title: v.optional(v.string()),
  },
  handler: (ctx, args) => saveConversation(ctx, args),
});

export const remove = mutation({
  args: { id: v.id('conversations') },
  handler: (ctx, args) => removeConversation(ctx, args),
});
