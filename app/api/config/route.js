import { NextResponse } from "next/server";
import { SESSION_COOKIE, readSessionToken } from "@/lib/session.mjs";
import { availableModels, publicModel } from "@/lib/models.mjs";
import { dailyLimits } from "@/lib/limits.mjs";
import { readUsage } from "@/lib/usageServer.mjs";

export const runtime = "nodejs";

// What the screens need to know: which models can be picked in each mode,
// the daily allowance, and how much of it the signed-in person has used.
export async function GET(req) {
  const session = readSessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  const limits = dailyLimits();
  return NextResponse.json(
    {
      models: {
        chat: availableModels(process.env, "chat").map(publicModel),
        code: availableModels(process.env, "code").map(publicModel),
      },
      limits: { chat: limits.chat, build: limits.build },
      usage: session ? await readUsage(session.email) : null,
    },
    { headers: { "cache-control": "no-store" } }
  );
}
