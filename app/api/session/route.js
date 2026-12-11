import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  createSessionToken,
  verifyGoogleAccessToken,
} from "@/lib/session.mjs";

export const runtime = "nodejs";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
};

// Called right after Google sign-in: swaps Google's short-lived token for our
// own sign-in cookie.
export async function POST(req) {
  const body = await req.json().catch(() => null);
  const user = await verifyGoogleAccessToken(body?.accessToken, {
    clientId: process.env.NEXT_PUBLIC_GOOGLE_AUTH_CLIENT_ID_KEY,
  });
  if (!user) {
    return NextResponse.json({ error: "Google sign-in could not be confirmed." }, { status: 401 });
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, createSessionToken(user.email), {
    ...cookieOptions,
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return response;
}

// Sign out.
export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  return response;
}
