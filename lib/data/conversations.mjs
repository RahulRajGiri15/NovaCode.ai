// Chat mode: saved conversations. Each one belongs to one email.

import { optionalEmail, ownedConversation, refuse, requireEmail } from "./access.mjs";
import { cleanMessages, cleanTitle, readUpTo, titleFrom } from "./shape.mjs";

const LIST_SIZE = 100;
const MAX_PER_PERSON = 500;

const mineNewestFirst = (ctx, email) =>
  ctx.db
    .query("conversations")
    .withIndex("by_owner", (q) => q.eq("owner", email))
    .order("desc");

export async function listConversations(ctx) {
  const email = await optionalEmail(ctx);
  if (!email) return [];
  const { rows } = await readUpTo(mineNewestFirst(ctx, email), { maxRows: LIST_SIZE });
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
  const mine = await readUpTo(mineNewestFirst(ctx, email), { maxRows: MAX_PER_PERSON });
  if (mine.full) {
    throw refuse("full", "There is no room for more chats. Delete some to make room.");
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
