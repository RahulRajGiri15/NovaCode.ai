// Where the installers of the COID AI desktop app are kept.
//
//   DESKTOP_WIN_URL     Windows installer (has a default)
//   DESKTOP_MAC_URL     Mac installer (none until it is ready)
//   DESKTOP_LINUX_URL   Linux installer (none until it is ready)
//
// These are read on the server only. The download page never shows the
// addresses: its buttons point at /desktop/<system> on this site, which
// sends the visitor on to the file.

export const DESKTOP_SYSTEMS = ["windows", "mac", "linux"];

/** The download page, where a system with no installer yet is sent back to. */
export const DESKTOP_PAGE = "/desktop";

// "latest" always answers with the newest published installer.
const DEFAULT_WINDOWS_URL = "https://github.com/RahulRajGiri15/coidai/releases/latest/download/COID-AI-Setup.exe";

const SETTINGS = {
  windows: "DESKTOP_WIN_URL",
  mac: "DESKTOP_MAC_URL",
  linux: "DESKTOP_LINUX_URL",
};

/** A setting is used only when it is a plain https address; anything else counts as not set. */
export function installerUrl(value) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return null;
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  return url.href;
}

/** The installer address for each system, or null where there is no file to offer yet. */
export function desktopDownloads(env = process.env) {
  return {
    windows: installerUrl(env[SETTINGS.windows]) || DEFAULT_WINDOWS_URL,
    mac: installerUrl(env[SETTINGS.mac]),
    linux: installerUrl(env[SETTINGS.linux]),
  };
}

/**
 * Where /desktop/<system> sends a visitor. The address comes only from the
 * settings above, never from the request, so the link cannot be bent to
 * point anywhere else.
 *   { url, location: url }                 the installer
 *   { url: null, location: "/desktop" }    a system we know, with no file yet
 *   null                                   not a system at all
 */
export function downloadTarget(system, env = process.env) {
  const name = typeof system === "string" ? system.toLowerCase() : "";
  if (!DESKTOP_SYSTEMS.includes(name)) return null;
  const url = desktopDownloads(env)[name];
  return { url, location: url || DESKTOP_PAGE };
}
