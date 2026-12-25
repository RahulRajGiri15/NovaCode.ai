import { NextResponse } from "next/server";
import { SIGN_IN_COOKIE, SIGN_IN_MAX_AGE_SECONDS, googleSignInUrl, newSecret } from "@/lib/google.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// "Continue with Google": sends the browser to Google's own page. Google sends
// it back to the front page, which hands the answer to POST /api/session.
export async function GET(req) {
  const { origin } = req.nextUrl;
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_AUTH_CLIENT_ID_KEY;
  if (!clientId) {
    console.error("[session] NEXT_PUBLIC_GOOGLE_AUTH_CLIENT_ID_KEY is not set on the server.");
    return NextResponse.redirect(`${origin}/#error=not_set_up`);
  }
  const secret = newSecret();
  const response = NextResponse.redirect(googleSignInUrl({ clientId, origin, secret }));
  response.headers.set("cache-control", "no-store");
  response.cookies.set(SIGN_IN_COOKIE, secret, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/session",
    maxAge: SIGN_IN_MAX_AGE_SECONDS,
  });
  return response;
}
