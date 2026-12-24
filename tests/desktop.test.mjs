// The download page for the desktop app: where each installer link leads.

import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { DESKTOP_SYSTEMS, desktopDownloads, downloadTarget, installerUrl } from "../lib/desktop.mjs";

test("desktop: Windows has an installer out of the box, Mac and Linux have none until they are set", () => {
  const files = desktopDownloads({});
  assert.match(files.windows, /^https:\/\/.+\/COID-AI-Setup\.exe$/);
  assert.equal(files.mac, null);
  assert.equal(files.linux, null);
  assert.deepEqual(Object.keys(files), DESKTOP_SYSTEMS);
});

test("desktop: a setting replaces the address, and one left empty means not set", () => {
  const files = desktopDownloads({
    DESKTOP_WIN_URL: " https://files.example.com/win/Setup.exe ",
    DESKTOP_MAC_URL: "https://files.example.com/mac/App.dmg",
    DESKTOP_LINUX_URL: "  ",
  });
  assert.equal(files.windows, "https://files.example.com/win/Setup.exe");
  assert.equal(files.mac, "https://files.example.com/mac/App.dmg");
  assert.equal(files.linux, null);
});

test("desktop: only a plain https address is accepted", () => {
  assert.equal(installerUrl("https://files.example.com/a.exe"), "https://files.example.com/a.exe");
  for (const bad of [
    "http://files.example.com/a.exe",
    "//files.example.com/a.exe",
    "/desktop",
    "files.example.com/a.exe",
    "javascript:alert(1)",
    "data:text/html,hello",
    "ftp://files.example.com/a.exe",
    "https://user:secret@files.example.com/a.exe",
    "https://",
    "",
    undefined,
    null,
    42,
  ]) {
    assert.equal(installerUrl(bad), null, String(bad));
  }
  // A Windows setting that makes no sense falls back to the built-in address.
  assert.equal(desktopDownloads({ DESKTOP_WIN_URL: "http://files.example.com/a.exe" }).windows, desktopDownloads({}).windows);
});

test("desktop: the link sends a visitor only to a configured installer", () => {
  const windows = desktopDownloads({}).windows;
  assert.deepEqual(downloadTarget("windows", {}), { url: windows, location: windows });
  // Capital letters in the address still mean the same system.
  assert.deepEqual(downloadTarget("Windows", {}), { url: windows, location: windows });
  // A system with no file yet sends the visitor back to the download page.
  assert.deepEqual(downloadTarget("mac", {}), { url: null, location: "/desktop" });
  assert.deepEqual(downloadTarget("linux", { DESKTOP_LINUX_URL: "https://files.example.com/app.deb" }), {
    url: "https://files.example.com/app.deb",
    location: "https://files.example.com/app.deb",
  });
  // Anything else in the address is not a system, whatever it looks like.
  for (const other of ["android", "", "https://evil.example.com", "//evil.example.com", "constructor", "__proto__", undefined, ["windows"]]) {
    assert.equal(downloadTarget(other, {}), null, String(other));
  }
});

test("desktop: the page links to this site and never shows where the files are kept", async () => {
  const page = await readFile(new URL("../app/desktop/page.jsx", import.meta.url), "utf8");
  assert.match(page, /"\/desktop\/windows"/);
  assert.doesNotMatch(page, /github|https?:\/\//i);
  const owner = new URL(desktopDownloads({}).windows).pathname.split("/")[1];
  assert.ok(owner.length > 0);
  assert.equal(page.toLowerCase().includes(owner.toLowerCase()), false);
});
