import { v } from 'convex/values';
import { mutation, query } from './_generated/server';
import {
  createWorkspace,
  getWorkspace,
  listWorkspaces,
  removeWorkspace,
  saveWorkspace,
} from '../lib/data/workspaces.mjs';

export const list = query({ args: {}, handler: (ctx) => listWorkspaces(ctx) });

export const get = query({
  args: { id: v.id('workspace') },
  handler: (ctx, args) => getWorkspace(ctx, args),
});

export const create = mutation({
  args: { messages: v.any() },
  handler: (ctx, args) => createWorkspace(ctx, args),
});

export const save = mutation({
  args: { id: v.id('workspace'), messages: v.optional(v.any()), files: v.optional(v.any()) },
  handler: (ctx, args) => saveWorkspace(ctx, args),
});

export const remove = mutation({
  args: { id: v.id('workspace') },
  handler: (ctx, args) => removeWorkspace(ctx, args),
});
