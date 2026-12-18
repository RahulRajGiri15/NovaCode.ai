// Who may read and change what in the database.
//
// Every database function starts here. The browser proves who it is with a
// short-lived signed token that our own server hands out after Google
// sign-in (see lib/convexAuth.mjs). Nothing the browser merely claims, such
// as an email or a user id in the request, is trusted.

import { ConvexError } from "convex/values";

// Two kinds of token, told apart by who issued them. The browser gets the
// first kind. The second is made and used only on our server, for things a
// person must not be able to do to their own account, such as counting use.
export const BROWSER_ISSUER = "https://coidai.vercel.app";
export const SERVER_ISSUER = "https://coidai.vercel.app/server";
export const TOKEN_AUDIENCE = "coid-ai";

export function refuse(code, message) {
  return new ConvexError({ code, message });
}

async function identityOf(ctx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  if (identity.issuer !== BROWSER_ISSUER && identity.issuer !== SERVER_ISSUER) return null;
  // The token's subject is the email Google confirmed at sign-in.
  const email = typeof identity.subject === "string" ? identity.subject : "";
  if (!email) return null;
  return { email, issuer: identity.issuer };
}

/** The signed-in person's email, or a refusal. */
export async function requireEmail(ctx) {
  const who = await identityOf(ctx);
  if (!who) throw refuse("signin", "Please sign in to continue.");
  return who.email;
}

/** The signed-in person's email, or null. For queries that may run signed out. */
export async function optionalEmail(ctx) {
  return (await identityOf(ctx))?.email ?? null;
}

/** For functions only our own server may call, on behalf of a person. */
export async function requireServer(ctx) {
  const who = await identityOf(ctx);
  if (!who || who.issuer !== SERVER_ISSUER) throw refuse("forbidden", "This is not available.");
  return who.email;
}

/**
 * Every account row for an email. There is normally one; a few people have
 * older duplicates from before sign-in stopped creating them.
 */
export async function accountsFor(ctx, email) {
  return await ctx.db
    .query("users")
    .withIndex("by_email", (q) => q.eq("email", email))
    .collect();
}

/** A project (Code mode) belongs to the person whose account it points at. */
export async function ownedWorkspace(ctx, workspaceId, email) {
  const workspace = await ctx.db.get(workspaceId);
  if (!workspace) return null;
  const owner = await ctx.db.get(workspace.user);
  if (!owner || owner.email !== email) return null;
  return workspace;
}

/** A chat conversation belongs to the email stored on it. */
export async function ownedConversation(ctx, conversationId, email) {
  const conversation = await ctx.db.get(conversationId);
  if (!conversation || conversation.owner !== email) return null;
  return conversation;
}
