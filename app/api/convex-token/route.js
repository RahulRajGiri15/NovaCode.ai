import { NextResponse } from "next/server";
import { SESSION_COOKIE, readSessionToken } from "@/lib/session.mjs";
import { BROWSER_TOKEN_SECONDS, convexAuthReady, mintBrowserToken } from "@/lib/convexAuth.mjs";

export const runtime = "nodejs";

// Hands a signed-in browser the short-lived token the database accepts.
export async function GET(req) {
  const headers = { "cache-control": "no-store" };
  const session = readSessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return NextResponse.json({ token: null }, { status: 401, headers });
  if (!convexAuthReady()) {
    console.error("[convex-token] CONVEX_AUTH_PRIVATE_KEY is not set on the server.");
    return NextResponse.json({ token: null }, { status: 503, headers });
  }
  return NextResponse.json({ token: mintBrowserToken(session.email), expiresIn: BROWSER_TOKEN_SECONDS }, { headers });
}
