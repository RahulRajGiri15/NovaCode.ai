import { accountsFor, optionalEmail, requireEmail } from "./access.mjs";

const text = (value, max) => (typeof value === "string" ? value.slice(0, max) : "");

/** Called after sign-in: makes sure the person has an account, and returns it. */
export async function ensureUser(ctx, { name, picture }) {
  const email = await requireEmail(ctx);
  const existing = await accountsFor(ctx, email);
  if (existing.length) {
    const account = existing[0];
    const next = { name: text(name, 120) || account.name, picture: text(picture, 500) || account.picture };
    if (next.name !== account.name || next.picture !== account.picture) await ctx.db.patch(account._id, next);
    return account._id;
  }
  return await ctx.db.insert("users", {
    name: text(name, 120) || email.split("@")[0],
    email,
    picture: text(picture, 500),
    uid: crypto.randomUUID(),
  });
}

/** The signed-in person's own profile, or null. */
export async function me(ctx) {
  const email = await optionalEmail(ctx);
  if (!email) return null;
  const [account] = await accountsFor(ctx, email);
  if (!account) return { email, name: email.split("@")[0], picture: "" };
  return { email, name: account.name, picture: account.picture };
}
