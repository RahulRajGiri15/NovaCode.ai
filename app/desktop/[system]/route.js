import { downloadTarget } from "@/lib/desktop.mjs";

export const runtime = "nodejs";

const sendTo = (location) => new Response(null, { status: 307, headers: { location, "cache-control": "no-store" } });

// /desktop/windows, /desktop/mac, /desktop/linux: sends the visitor on to
// the installer, so the download page links only to this site. A system with
// no installer yet goes back to the download page.
export async function GET(_req, { params }) {
  const { system } = await params;
  const target = downloadTarget(system);
  if (!target) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  return sendTo(target.location);
}
