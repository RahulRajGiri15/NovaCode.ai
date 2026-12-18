import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  // One row per person. `token` is left over from the old paid plans and is
  // no longer read.
  users: defineTable({
    name: v.string(),
    email: v.string(),
    picture: v.string(),
    uid: v.string(),
    token: v.optional(v.number()),
  }).index('by_email', ['email']),
  // Code mode projects.
  workspace: defineTable({
    messages: v.any(),
    fileData: v.optional(v.any()),
    user: v.id('users'),
    title: v.optional(v.string()),
    updatedAt: v.optional(v.number()),
  }).index('by_user', ['user']),
  // Chat mode conversations, owned by an email.
  conversations: defineTable({
    owner: v.string(),
    title: v.string(),
    messages: v.any(),
    model: v.optional(v.string()),
    updatedAt: v.number(),
  }).index('by_owner', ['owner', 'updatedAt']),
  // How much each person used per day (UTC).
  usage: defineTable({
    owner: v.string(),
    day: v.string(),
    chat: v.number(),
    build: v.number(),
    fix: v.number(),
  }).index('by_owner_day', ['owner', 'day']),
});
