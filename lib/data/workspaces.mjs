// Code mode: saved projects ("workspace" rows). Each points at the account
// of the person who made it.

import { accountsFor, optionalEmail, ownedWorkspace, refuse, requireEmail } from "./access.mjs";
import { MAX_SAVED_BYTES, cleanFiles, cleanMessages, readUpTo, titleFrom } from "./shape.mjs";

const LIST_SIZE = 100;
const MAX_PER_PERSON = 300;

async function allMine(ctx, email) {
  const accounts = await accountsFor(ctx, email);
  const rows = [];
  let total = 0;
  for (const account of accounts) {
    const found = await readUpTo(
      ctx.db
        .query("workspace")
        .withIndex("by_user", (q) => q.eq("user", account._id))
        .order("desc"),
      { maxRows: MAX_PER_PERSON - rows.length, maxBytes: MAX_SAVED_BYTES - total }
    );
    rows.push(...found.rows);
    total += found.total;
    if (found.full) return { rows, full: true };
  }
  return { rows, full: false };
}

const changedAt = (row) => row.updatedAt ?? row._creationTime;

export async function listWorkspaces(ctx) {
  const email = await optionalEmail(ctx);
  if (!email) return [];
  const { rows } = await allMine(ctx, email);
  return rows
    .sort((a, b) => changedAt(b) - changedAt(a))
    .slice(0, LIST_SIZE)
    .map((row) => ({
      id: row._id,
      title: row.title || titleFrom(row.messages, "Untitled project"),
      updatedAt: changedAt(row),
    }));
}

export async function getWorkspace(ctx, { id }) {
  const email = await requireEmail(ctx);
  const row = await ownedWorkspace(ctx, id, email);
  if (!row) return null;
  return {
    id: row._id,
    title: row.title || titleFrom(row.messages, "Untitled project"),
    messages: Array.isArray(row.messages) ? row.messages : [],
    files: row.fileData ?? {},
  };
}

/** Starts a project from the first request. */
export async function createWorkspace(ctx, { messages }, now = Date.now()) {
  const email = await requireEmail(ctx);
  const [account] = await accountsFor(ctx, email);
  if (!account) throw refuse("signin", "Please sign in again to continue.");
  if ((await allMine(ctx, email)).full) {
    throw refuse("full", "There is no room for more projects. Delete some to make room.");
  }
  const cleaned = cleanMessages(messages);
  return await ctx.db.insert("workspace", {
    user: account._id,
    messages: cleaned,
    title: titleFrom(cleaned, "Untitled project"),
    updatedAt: now,
  });
}

/** Saves the conversation and, when given, the files of one of your own projects. */
export async function saveWorkspace(ctx, { id, messages, files }, now = Date.now()) {
  const email = await requireEmail(ctx);
  const row = await ownedWorkspace(ctx, id, email);
  if (!row) throw refuse("missing", "This project could not be found.");
  const patch = { updatedAt: now };
  if (messages !== undefined) patch.messages = cleanMessages(messages);
  if (files !== undefined) {
    patch.fileData = cleanFiles(files);
    // Saving part of a project would quietly break it.
    const given = files && typeof files === "object" ? Object.keys(files).length : 0;
    if (Object.keys(patch.fileData).length < given) throw refuse("too_large", "This project is too large to save.");
  }
  if (!row.title && patch.messages) patch.title = titleFrom(patch.messages, "Untitled project");
  await ctx.db.patch(id, patch);
  return id;
}

export async function removeWorkspace(ctx, { id }) {
  const email = await requireEmail(ctx);
  const row = await ownedWorkspace(ctx, id, email);
  if (!row) return false;
  await ctx.db.delete(id);
  return true;
}
