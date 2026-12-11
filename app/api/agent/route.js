import { NextResponse } from "next/server";
import { runAgent, providerFromEnv } from "@/lib/agent/index.mjs";
import { readRequest, publicMessage } from "@/lib/agent/request.mjs";
import { IMPORTABLE_PACKAGES } from "@/lib/agent/sandbox.mjs";
import { KNOWN_EXPORTS } from "@/lib/agent/knownExports.mjs";
import { SESSION_COOKIE, readSessionToken } from "@/lib/session.mjs";

export const runtime = "nodejs";
// The longest the hosting platform lets one request run.
export const maxDuration = 300;
// Stop starting new steps a little earlier, so the work done so far is
// returned instead of being cut off.
const TIME_BUDGET_MS = 230_000;
// A model call still waiting at this point is given up, for the same reason.
const HARD_STOP_MS = 280_000;

const isDev = process.env.NODE_ENV !== "production";

export async function POST(req) {
  // In production only signed-in visitors may use the AI. On your own
  // machine the check is skipped so the /lab page works without an account.
  const session = readSessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session && !isDev) {
    return NextResponse.json({ error: "Please sign in again to continue.", code: "signin" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const request = readRequest(body);
  if (request.error) return NextResponse.json({ error: request.error }, { status: 400 });
  const startedAt = Date.now();

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let open = true;
      // One JSON object per line, sent as it happens.
      const send = (event) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          open = false;
        }
      };
      try {
        const provider = providerFromEnv(process.env, {
          onFallback: (info) => {
            console.warn(`[agent] ${info.from} unavailable, using ${info.to}: ${info.reason}`);
            send({ type: "fallback" });
          },
        });
        const result = await runAgent({
          provider,
          files: request.files,
          messages: request.messages,
          packages: IMPORTABLE_PACKAGES,
          knownExports: KNOWN_EXPORTS,
          deadline: startedAt + TIME_BUDGET_MS,
          hardDeadline: startedAt + HARD_STOP_MS,
          onEvent: send,
          signal: req.signal,
        });
        const { modelError, ...shown } = result;
        if (modelError) console.warn("[agent] stopped early:", modelError);
        send({ type: "done", ...shown, ...(isDev && modelError ? { modelError } : {}) });
      } catch (error) {
        if (!req.signal.aborted) {
          console.error("[agent] run failed:", error);
          send({ type: "error", message: publicMessage(error, { isDev }) });
        }
      } finally {
        open = false;
        try {
          controller.close();
        } catch {
          // The visitor already left.
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store, no-transform",
      "x-accel-buffering": "no",
    },
  });
}
