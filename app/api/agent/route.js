import { NextResponse } from "next/server";
import { runAgent, providerFromEnv } from "@/lib/agent/index.mjs";
import { readRequest, publicMessage } from "@/lib/agent/request.mjs";
import { IMPORTABLE_PACKAGES } from "@/lib/agent/sandbox.mjs";
import { KNOWN_EXPORTS } from "@/lib/agent/knownExports.mjs";
import { SESSION_COOKIE, agentAccess } from "@/lib/session.mjs";
import { LIMIT_MESSAGES, countUse, giveBack } from "@/lib/usageServer.mjs";
import { ndjsonResponse } from "@/lib/ndjson.mjs";

export const runtime = "nodejs";
// The longest the hosting platform lets one request run.
export const maxDuration = 300;
// Stop starting new steps a little earlier, so the work done so far is
// returned instead of being cut off.
const TIME_BUDGET_MS = 230_000;
// A model call still waiting at this point is given up, for the same reason.
const HARD_STOP_MS = 280_000;

// A run that fails within this many model calls is not counted.
const FREE_STEPS = 2;

const isDev = process.env.NODE_ENV !== "production";

export async function POST(req) {
  const access = agentAccess(req.cookies.get(SESSION_COOKIE)?.value);
  if (!access.allowed) {
    return NextResponse.json({ error: "Please sign in again to continue.", code: "signin" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const request = readRequest(body);
  if (request.error) return NextResponse.json({ error: request.error }, { status: 400 });
  const startedAt = Date.now();

  // A request that ends with the preview's own short error report, right after
  // an answer, is an automatic repair. It has its own, separate allowance.
  const last = request.messages[request.messages.length - 1];
  const before = request.messages[request.messages.length - 2];
  const isRepair = last?.role === "preview" && before?.role === "ai" && last.content.length <= 4000;
  const kind = isRepair ? "fix" : "build";
  const email = access.session?.email ?? null;
  let counted;
  try {
    counted = await countUse(email, kind);
  } catch (error) {
    console.error("[agent] could not check the daily limit:", error);
    return NextResponse.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
  }
  if (!counted.allowed) {
    return NextResponse.json({ error: LIMIT_MESSAGES[kind], code: "limit", usage: counted.usage }, { status: 429 });
  }

  return ndjsonResponse(async (send) => {
    if (counted.usage) send({ type: "usage", usage: counted.usage });
    let steps = 0;
    try {
      const provider = providerFromEnv(process.env, {
        model: typeof body.model === "string" ? body.model : undefined,
        onFallback: (info) => {
          console.warn(`[agent] ${info.from} unavailable, using ${info.to}: ${info.reason}`);
          send({ type: "fallback", label: info.label });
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
        onEvent: (event) => {
          if (event.type === "thinking") steps += 1;
          send(event);
        },
        signal: req.signal,
      });
      const { modelError, ...shown } = result;
      if (modelError) console.warn("[agent] stopped early:", modelError);
      send({ type: "done", ...shown, ...(isDev && modelError ? { modelError } : {}) });
    } catch (error) {
      if (req.signal.aborted) return;
      console.error("[agent] run failed:", error);
      // Nothing was built. The use is given back when the AI was not available
      // from the start; a longer run has already spent the shared free requests.
      const usage = steps <= FREE_STEPS ? await giveBack(email, kind) : null;
      send({ type: "error", message: publicMessage(error, { isDev }), ...(usage ? { usage } : {}) });
    }
  });
}
