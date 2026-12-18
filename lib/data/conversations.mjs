// Chat mode: saved conversations. Each one belongs to one email.

import { optionalEmail, ownedConversation, refuse, requireEmail } from "./access.mjs";
import { cleanMessages, cleanTitle, titleFrom } from "./shape.mjs";

const LIST_SIZE = 100;
const MAX_PER_PERSON = 500;

export async function listConversations(ctx) {
  const email = await optionalEmail(ctx);
  if (!email) return [];
  const rows = await ctx.db
    .query("conversations")
    .withIndex("by_owner", (q) => q.eq("owner", email))
    .order("desc")
    .take(LIST_SIZE);
  return rows.map((row) => ({ id: row._id, title: row.title, updatedAt: row.updatedAt }));
}

export async function getConversation(ctx, { id }) {
  const email = await requireEmail(ctx);
  const row = await ownedConversation(ctx, id, email);
  if (!row) return null;
  return { id: row._id, title: row.title, messages: row.messages, model: row.model ?? null };
}

/** Creates a conversation (no id) or replaces the messages of one of your own. */
export async function saveConversation(ctx, { id, messages, model, title }, now = Date.now()) {
  const email = await requireEmail(ctx);
  const cleaned = cleanMessages(messages);
  const fields = {
    messages: cleaned,
    updatedAt: now,
    ...(typeof model === "string" && model ? { model: model.slice(0, 80) } : {}),
  };
  if (id) {
    const row = await ownedConversation(ctx, id, email);
    if (!row) throw refuse("missing", "This conversation could not be found.");
    const renamed = cleanTitle(title);
    await ctx.db.patch(id, { ...fields, ...(renamed ? { title: renamed } : {}) });
    return id;
  }
  const mine = await ctx.db
    .query("conversations")
    .withIndex("by_owner", (q) => q.eq("owner", email))
    .take(MAX_PER_PERSON);
  if (mine.length >= MAX_PER_PERSON) {
    throw refuse("full", "You have reached the number of saved conversations. Delete some to make room.");
  }
  return await ctx.db.insert("conversations", {
    owner: email,
    title: cleanTitle(title) || titleFrom(cleaned, "New chat"),
    ...fields,
  });
}

export async function removeConversation(ctx, { id }) {
  const email = await requireEmail(ctx);
  const row = await ownedConversation(ctx, id, email);
  if (!row) return false;
  await ctx.db.delete(id);
  return true;
}
