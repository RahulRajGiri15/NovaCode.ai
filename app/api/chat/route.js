import { NextResponse } from "next/server";
import { SESSION_COOKIE, agentAccess } from "@/lib/session.mjs";
import { modelChain } from "@/lib/models.mjs";
import { AllBusyError, readChatRequest, streamChat } from "@/lib/chat/stream.mjs";
import { LIMIT_MESSAGES, countUse, giveBack } from "@/lib/usageServer.mjs";
import { ndjsonResponse } from "@/lib/ndjson.mjs";

export const runtime = "nodejs";
export const maxDuration = 120;

const isDev = process.env.NODE_ENV !== "production";

export async function POST(req) {
  const access = agentAccess(req.cookies.get(SESSION_COOKIE)?.value);
  if (!access.allowed) {
    return NextResponse.json({ error: "Please sign in again to continue.", code: "signin" }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  const request = readChatRequest(body);
  if (request.error) return NextResponse.json({ error: request.error }, { status: 400 });

  const chain = modelChain(process.env, "chat", typeof body.model === "string" ? body.model : undefined);
  if (!chain.length) {
    console.error("[chat] no model provider key is set on the server.");
    return NextResponse.json({ error: "The AI is not set up on the server yet.", code: "setup" }, { status: 503 });
  }

  const email = access.session?.email ?? null;
  let counted;
  try {
    counted = await countUse(email, "chat");
  } catch (error) {
    console.error("[chat] could not check the daily limit:", error);
    return NextResponse.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
  }
  if (!counted.allowed) {
    return NextResponse.json({ error: LIMIT_MESSAGES.chat, code: "limit", usage: counted.usage }, { status: 429 });
  }

  return ndjsonResponse(async (send) => {
    if (counted.usage) send({ type: "usage", usage: counted.usage });
    try {
      const result = await streamChat({
        chain,
        messages: request.messages,
        signal: req.signal,
        onModel: (model) => send({ type: "model", ...model }),
        onDelta: (text) => send({ type: "delta", text }),
        onFallback: (info) => console.warn(`[chat] ${info.from} unavailable, trying ${info.to}: ${info.reason}`),
      });
      send({ type: "done", model: result.modelId, cut: result.finishReason === "cut" });
    } catch (error) {
      if (req.signal.aborted) return;
      // Nothing was answered, so the message is not counted.
      const usage = await giveBack(email, "chat");
      const refund = usage ? { usage } : {};
      if (error instanceof AllBusyError) {
        console.warn("[chat] every model failed:", error.reasons.join(" | "));
        send({
          type: "error",
          code: "busy",
          message: "Every free model is busy or used up for now. Please try again in a few minutes.",
          ...refund,
        });
      } else {
        console.error("[chat] failed:", error);
        const base = "Something went wrong while answering. Please try again.";
        send({ type: "error", message: isDev ? `${base} (${error?.message})` : base, ...refund });
      }
    }
  });
}
