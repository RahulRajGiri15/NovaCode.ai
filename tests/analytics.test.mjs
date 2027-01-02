// The cookie question: nothing from Google before a yes, and nothing private after it.

import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { campaignTags, cleanReferrer, countedPage, createAnalytics } from "../lib/client/analytics.mjs";
import { modelServices, privacy } from "../data/privacy.mjs";

const ID = "G-TEST1234";

function fakeWindow({ saved = null, cookies = {}, search = "", referrer = "", navigator = {}, blocked = false } = {}) {
  const store = new Map(saved ? [["coid-cookies", saved]] : []);
  const jar = new Map(Object.entries(cookies));
  const handlers = [];
  const win = {
    navigator,
    location: { origin: "https://site.example", hostname: "site.example", search },
    addEventListener: (name, handler) => handlers.push({ name, handler }),
    removeEventListener: (_name, handler) => handlers.splice(handlers.findIndex((entry) => entry.handler === handler), 1),
    handlers,
    happen: (name, event) => handlers.filter((entry) => entry.name === name).forEach((entry) => entry.handler(event)),
    frames: [],
    jar,
    store,
    otherTab(value) {
      if (value) store.set("coid-cookies", value);
      else store.delete("coid-cookies");
      win.happen("storage", { key: "coid-cookies" });
    },
  };
  Object.defineProperty(win, "localStorage", {
    get() {
      if (blocked) throw new Error("SecurityError");
      return { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
    },
  });
  win.document = {
    referrer,
    createElement: () => ({ remove() { this.removed = true; } }),
    body: { appendChild: (frame) => win.frames.push(frame) },
    get cookie() {
      return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
    },
    set cookie(text) {
      if (/Max-Age=0/.test(text)) jar.delete(text.split("=")[0]);
    },
  };
  return win;
}

/** The hidden page has opened. */
function load(win) {
  const frame = win.frames.at(-1);
  const scripts = [];
  frame.contentWindow = {
    scripts,
    document: { createElement: () => ({}), head: { appendChild: (script) => scripts.push(script.src) } },
  };
  frame.onload();
  return frame.contentWindow;
}

const sent = (inner) => (inner.dataLayer || []).map((entry) => [...entry]);
const views = (inner) => sent(inner).filter((entry) => entry[1] === "page_view").map((entry) => entry[2].page_location);

test("cookies: nothing is loaded before an answer, or after a no", () => {
  const win = fakeWindow({ cookies: { _ga: "1", _ga_TEST1234: "2", other: "3" } });
  const analytics = createAnalytics({ id: ID, win });
  analytics.open();
  analytics.visit("/");
  assert.equal(analytics.isAsking(), true);
  assert.deepEqual(win.frames, []);
  assert.deepEqual([...win.jar.keys()], ["other"], "cookies from before the question are removed, others are not touched");
  analytics.choose("no");
  analytics.visit("/help");
  assert.equal(analytics.isAsking(), false);
  assert.deepEqual(win.frames, []);
  assert.equal(win.store.get("coid-cookies"), "no");
});

test("cookies: after a yes the public pages are counted, and nothing of a person's own", () => {
  const win = fakeWindow({ search: "?utm_source=insta&code=secret", referrer: "https://other.example/?q=secret" });
  const analytics = createAnalytics({ id: ID, win });
  analytics.open();
  analytics.visit("/");
  analytics.choose("yes");
  win.location.search = "";
  analytics.visit("/desktop");
  const inner = load(win);
  for (const path of ["/chat", "/chat/k17private", "/code/k19private", "/settings", "/nothing-here"]) {
    analytics.visit(path);
    assert.equal(win.frames.length, 1);
    assert.equal(win.frames[0].removed, true, `Google's script is gone on ${path}`);
  }
  assert.deepEqual(views(inner), ["https://site.example/?utm_source=insta", "https://site.example/desktop"]);
  assert.doesNotMatch(JSON.stringify(sent(inner)), /private|secret/);
  analytics.visit("/help");
  const again = load(win);
  assert.deepEqual(views(again), ["https://site.example/help"]);
  assert.doesNotMatch(JSON.stringify(sent(again)), /private|secret/);
  const settings = (name) => sent(inner).find((entry) => entry[0] === name)[2];
  assert.equal(settings("config").send_page_view, false);
  assert.equal("page_location" in settings("config"), false, "a value in config would win over the later pages");
  const names = sent(inner).map((entry) => entry[0]);
  const first = sent(inner)[names.indexOf("set")][1];
  assert.ok(names.indexOf("set") < names.indexOf("js"), "Google's script starts at js with what it was told before");
  assert.deepEqual(
    [first.page_location, first.page_title, first.page_referrer, first.send_page_view, first.cookie_domain],
    ["https://site.example/?utm_source=insta", "COID AI: Home", "https://other.example", false, "site.example"],
  );
  const consent = settings("consent");
  assert.deepEqual([consent.ad_storage, consent.ad_user_data, consent.ad_personalization], ["denied", "denied", "denied"]);
});

test("cookies: Google's script runs in the hidden page only, never in ours", async () => {
  const win = fakeWindow({ saved: "yes" });
  const analytics = createAnalytics({ id: ID, win });
  analytics.open();
  analytics.visit("/");
  const inner = load(win);
  assert.equal(win.frames.length, 1);
  assert.equal(win.frames[0].src, "/visits.html");
  assert.equal(win.frames[0].hidden, true);
  assert.deepEqual(inner.scripts, [`https://www.googletagmanager.com/gtag/js?id=${ID}`]);
  assert.equal(win.gtag, undefined);
  assert.equal(win.dataLayer, undefined);
  const page = await readFile(new URL("../public/visits.html", import.meta.url), "utf8");
  assert.match(page, /<body><\/body>/);
  assert.doesNotMatch(page, /<(script|a|form)\b/);
});

test("cookies: the answer can be changed, and the link opens the question again", () => {
  const win = fakeWindow({ saved: "yes" });
  const analytics = createAnalytics({ id: ID, win });
  let told = 0;
  const leave = analytics.subscribe(() => (told += 1));
  analytics.open();
  analytics.visit("/");
  const first = load(win);
  assert.equal(views(first).length, 1);
  analytics.ask();
  assert.equal(analytics.isAsking(), true);
  win.jar.set("_ga", "1");
  analytics.choose("no");
  assert.equal(first[`ga-disable-${ID}`], true);
  assert.equal(win.frames[0].removed, true);
  assert.equal(win.jar.has("_ga"), false);
  analytics.visit("/help");
  assert.equal(win.frames.length, 1);
  analytics.choose("yes");
  assert.equal(win.frames.length, 2);
  assert.deepEqual(views(load(win)), ["https://site.example/help"]);
  assert.equal(told, 3);
  leave();
  analytics.ask();
  assert.equal(told, 3);
});

test("cookies: a hidden page that cannot load never breaks the site", () => {
  const win = fakeWindow({ saved: "yes", cookies: { _ga: "1" } });
  const analytics = createAnalytics({ id: ID, win });
  analytics.open();
  analytics.visit("/");
  const broken = win.frames[0];
  broken.contentWindow = {
    get document() {
      throw new Error("SecurityError");
    },
    get gtag() {
      throw new Error("SecurityError");
    },
  };
  analytics.visit("/desktop");
  broken.onload();
  assert.equal(broken.removed, true);
  analytics.visit("/help");
  assert.equal(win.frames.length, 2, "the next page tries again");
  win.frames[1].contentWindow = broken.contentWindow;
  analytics.choose("no");
  assert.equal(win.frames[1].removed, true);
  assert.equal(win.jar.has("_ga"), false);
  assert.equal(analytics.isAsking(), false);
});

test("cookies: a page brought back with the Back button reads the answer again", () => {
  const win = fakeWindow();
  const analytics = createAnalytics({ id: ID, win });
  const leave = analytics.open();
  analytics.visit("/");
  analytics.choose("yes");
  win.store.set("coid-cookies", "no");
  win.happen("pageshow", { persisted: false });
  assert.equal(win.frames[0].removed, undefined);
  win.happen("pageshow", { persisted: true });
  assert.equal(win.frames[0].removed, true);
  leave();
  assert.deepEqual(win.handlers, []);
});

test("cookies: a no before the hidden page has opened loads nothing", () => {
  const win = fakeWindow({ saved: "yes" });
  const analytics = createAnalytics({ id: ID, win });
  analytics.open();
  analytics.visit("/");
  analytics.choose("no");
  assert.deepEqual(load(win).scripts, []);
});

test("cookies: pressing the link counts even while the question is open", () => {
  const analytics = createAnalytics({ id: ID, win: fakeWindow() });
  assert.equal(analytics.isAsking(), true);
  analytics.ask();
  assert.equal(analytics.timesOpened(), 1);
});

test("cookies: a yes given in another tab, while a chat is open here, stays silent here", () => {
  const win = fakeWindow();
  const analytics = createAnalytics({ id: ID, win });
  analytics.open();
  analytics.visit("/chat/k17private");
  win.otherTab("yes");
  assert.deepEqual(win.frames, []);
});

test("cookies: an answer in another tab counts here too", () => {
  const win = fakeWindow();
  const analytics = createAnalytics({ id: ID, win });
  const leave = analytics.open();
  analytics.visit("/");
  win.otherTab("yes");
  assert.equal(analytics.isAsking(), false);
  assert.equal(win.frames.length, 1);
  win.otherTab("no");
  assert.equal(win.frames[0].removed, true);
  win.otherTab(null);
  assert.equal(analytics.isAsking(), true);
  leave();
});

test("cookies: a browser that says do not track is a standing no", () => {
  for (const navigator of [{ globalPrivacyControl: true }, { doNotTrack: "1" }]) {
    const win = fakeWindow({ saved: "yes", cookies: { _ga: "1" }, navigator });
    const analytics = createAnalytics({ id: ID, win });
    analytics.open();
    analytics.visit("/");
    assert.equal(analytics.canAsk(), false);
    assert.equal(analytics.isAsking(), false);
    assert.deepEqual(win.frames, []);
    assert.equal(win.jar.has("_ga"), false);
  }
});

test("cookies: with storage blocked the answer lasts for the visit", () => {
  const win = fakeWindow({ blocked: true });
  const analytics = createAnalytics({ id: ID, win });
  analytics.open();
  analytics.visit("/");
  assert.equal(analytics.isAsking(), true);
  analytics.choose("yes");
  assert.equal(analytics.isAsking(), false);
  assert.equal(win.frames.length, 1);
  win.happen("pageshow", { persisted: true });
  assert.equal(analytics.isAsking(), false, "the answer is still known");
});

test("cookies: without an id, or on the server, the whole feature is off", () => {
  for (const options of [{ id: "", win: fakeWindow({ saved: "yes" }) }, { id: ID, win: null }]) {
    const analytics = createAnalytics(options);
    analytics.open()();
    analytics.visit("/");
    analytics.choose("yes");
    assert.equal(analytics.canAsk(), false);
    assert.equal(analytics.isAsking(), false);
    assert.deepEqual(options.win?.frames ?? [], []);
  }
});

test("cookies: addresses are cleaned before they are sent", () => {
  assert.deepEqual(countedPage("/help"), { path: "/help", title: "COID AI: Help" });
  for (const path of ["/chat", "/code/k17abc", "/settings", "/lab/chat", "constructor", "/unknown", ""]) {
    assert.equal(countedPage(path), null, path);
  }
  assert.equal(campaignTags("?utm_source=a&email=me@example.com&utm_medium=b"), "?utm_source=a&utm_medium=b");
  assert.equal(campaignTags(""), "");
  const origin = "https://site.example";
  assert.equal(cleanReferrer("https://other.example/search?q=words", origin), "https://other.example");
  assert.equal(cleanReferrer(`${origin}/chat/k17abc?x=1`, origin), origin);
  assert.equal(cleanReferrer(`${origin}/help?x=1`, origin), `${origin}/help`);
  assert.equal(cleanReferrer("", origin), "");
  assert.equal(cleanReferrer("https://accounts.google.com/", origin), "", "coming back from signing in is not a new source");
});

test("privacy page: names every model service that is switched on", () => {
  assert.equal(modelServices({}), "Google Gemini");
  assert.equal(modelServices({ GEMINI_API_KEY: "x" }), "Google Gemini");
  assert.equal(modelServices({ GEMINI_API_KEY: "x", GROQ_API_KEY: "y" }), "Groq and Google Gemini");
  assert.match(JSON.stringify(privacy({ GROQ_API_KEY: "y" })), /Today we use: Groq\./);
});
