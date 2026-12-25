import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  createSessionToken,
  readSessionToken,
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
  // A form on another website can only send plain text or form data. Refusing
  // those stops it from signing a visitor into somebody else's account.
  if (!/^application\/json\b/i.test(req.headers.get("content-type") || "")) {
    return NextResponse.json({ error: "The request is not in the expected form." }, { status: 415 });
  }
  const body = await req.json().catch(() => null);
  const user = await verifyGoogleAccessToken(body?.accessToken, {
    clientId: process.env.NEXT_PUBLIC_GOOGLE_AUTH_CLIENT_ID_KEY,
  });
  if (!user) {
    return NextResponse.json({ error: "Google sign-in could not be confirmed." }, { status: 401 });
  }
  const response = NextResponse.json({ ok: true, email: user.email });
  response.cookies.set(SESSION_COOKIE, createSessionToken(user.email), {
    ...cookieOptions,
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return response;
}

// Who is signed in, if anyone. The cookie cannot be read by the page itself.
export async function GET(req) {
  const session = readSessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  return NextResponse.json(
    { email: session?.email ?? null },
    { headers: { "cache-control": "no-store" } }
  );
}

// Sign out.
export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  return response;
}
