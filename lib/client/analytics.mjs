// Visitor statistics with Google Analytics, only for people who say yes.
//
// Google Analytics is not loaded and sets no cookie until the visitor presses
// Accept. Without an id (local builds and preview deploys) the whole feature
// is off: nothing is asked and nothing below does anything.
//
// Google's script also reports by itself: every new address, the links people
// press, the forms they fill in. Here an address holds a chat's id and a link
// can come from an answer. So the script never runs in the page. It runs in
// an empty hidden page of its own (public/visits.html), where nothing happens
// that it could report, and is told only the name of a public page. The hidden
// page is taken away while a person's own chats, projects or account are open.

const FRAME = "/visits.html";
const CHOICE_KEY = "coid-cookies";

// The pages that are counted, with the names sent to Google. Other COID websites report to the same place,
// so each name begins with the site it belongs to.
const PAGES = {
  "/": "COID AI: Home",
  "/desktop": "COID AI: Download",
  "/help": "COID AI: Help",
  "/privacy": "COID AI: Privacy",
};

/** The page as it is counted, or null for one that is not. */
export function countedPage(path) {
  return Object.hasOwn(PAGES, path) ? { path, title: PAGES[path] } : null;
}

/** Only campaign tags survive from the address. */
export function campaignTags(search) {
  const kept = new URLSearchParams();
  new URLSearchParams(search).forEach((value, key) => {
    if (/^utm_[a-z_]{1,20}$/.test(key)) kept.set(key, value.slice(0, 100));
  });
  const text = kept.toString();
  return text ? `?${text}` : "";
}

/** Where the visitor came from: another site by its address only, this site by a public page only. */
export function cleanReferrer(referrer, origin) {
  try {
    const from = new URL(referrer);
    // Coming back from signing in is not a visit that Google's sign-in page sent.
    if (from.origin === "https://accounts.google.com") return "";
    if (from.origin !== origin) return from.origin;
    return countedPage(from.pathname) ? origin + from.pathname : origin;
  } catch {
    return "";
  }
}

export function createAnalytics({ id, win }) {
  const available = Boolean(win) && /^G-[A-Z0-9]{4,}$/.test(id || "");
  const listeners = new Set();
  // The answer for this visit, for a browser that will not store it.
  let answer = null;
  let asking = false;
  let opened = 0;
  let page = null;
  let lastSent = "";
  // The hidden page, and the views that wait for it to open.
  let frame = null;
  let waiting = [];

  // The browser already says "do not track me": a standing no.
  const refusedByBrowser = () => win.navigator.globalPrivacyControl === true || win.navigator.doNotTrack === "1";

  function choice() {
    if (answer) return answer;
    try {
      const saved = win.localStorage.getItem(CHOICE_KEY);
      return saved === "yes" || saved === "no" ? saved : null;
    } catch {
      return null;
    }
  }

  function storageBlocked() {
    try {
      win.localStorage.getItem(CHOICE_KEY);
      return false;
    } catch {
      return true;
    }
  }

  const canAsk = () => available && !refusedByBrowser();
  const allowed = () => canAsk() && choice() === "yes";
  const isAsking = () => canAsk() && (asking || choice() === null);
  const tell = () => listeners.forEach((listener) => listener());

  /** Loads Google's script inside the hidden page. */
  function setUp(inner) {
    inner.dataLayer = inner.dataLayer || [];
    // Google's script reads the special `arguments` object, not an array.
    inner.gtag = function gtag() {
      inner.dataLayer.push(arguments);
    };
    // Statistics only: the advertising uses stay off.
    inner.gtag("consent", "default", {
      analytics_storage: "granted",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    // Everything is set before "js": a tag that Google runs as a "container" starts there with its own defaults
    // and ignores the "config" after it. Other tags read "config", so the same settings go to both.
    const settings = {
      send_page_view: false,
      cookie_domain: win.location.hostname,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    };
    inner.gtag("set", {
      ...settings,
      ...waiting[0],
      page_referrer: cleanReferrer(win.document.referrer, win.location.origin),
    });
    inner.gtag("js", new Date());
    inner.gtag("config", id, settings);
    const script = inner.document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
    inner.document.head.appendChild(script);
  }

  // Every event reports these two instead of the hidden page's own address.
  const show = (inner, view) => inner.gtag("set", view);

  function report(inner, view) {
    show(inner, view);
    inner.gtag("event", "page_view", view);
  }

  /** The inside of the hidden page, or null while it cannot be reached (it failed to load). */
  function inside(element) {
    try {
      return element.contentWindow.document ? element.contentWindow : null;
    } catch {
      return null;
    }
  }

  function closeFrame() {
    frame?.remove();
    frame = null;
    waiting = [];
    lastSent = "";
  }

  function openFrame() {
    const next = win.document.createElement("iframe");
    next.src = FRAME;
    next.title = "Visits";
    next.hidden = true;
    next.tabIndex = -1;
    next.onload = () => {
      // Taken away before it opened, or already set up.
      if (frame !== next || !waiting.length) return;
      const inner = inside(next);
      // Offline, or blocked: the next page tries again.
      if (!inner) return closeFrame();
      setUp(inner);
      waiting.forEach((view) => report(inner, view));
      waiting = [];
    };
    frame = next;
    win.document.body.appendChild(next);
  }

  function send() {
    if (!page || !allowed()) return;
    const view = {
      page_location: `${win.location.origin}${page.path}${campaignTags(win.location.search)}`,
      page_title: page.title,
    };
    if (view.page_location === lastSent) return;
    lastSent = view.page_location;
    const inner = frame && inside(frame);
    if (inner?.gtag) return report(inner, view);
    waiting.push(view);
    if (!frame) openFrame();
  }

  function stop() {
    const inner = frame && inside(frame);
    // Google's documented switch: its script sends nothing while this is true.
    if (inner) inner[`ga-disable-${id}`] = true;
    closeFrame();
    const host = win.location.hostname;
    for (const cookie of win.document.cookie.split(";")) {
      const name = cookie.split("=")[0].trim();
      if (name !== "_ga" && !name.startsWith("_ga_")) continue;
      for (const domain of ["", `; domain=${host}`, `; domain=.${host}`]) {
        win.document.cookie = `${name}=; Max-Age=0; path=/${domain}`;
      }
    }
  }

  return {
    canAsk: () => canAsk(),
    isAsking,
    /** Calls `listener` whenever the question opens or closes. Returns how to stop. */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** Opens the question again, from the "Cookies" link. */
    ask() {
      asking = true;
      opened += 1;
      tell();
    },
    /** How often the link was pressed, so that a press while the question is open is noticed too. */
    timesOpened: () => opened,
    /** @param {"yes" | "no"} next */
    choose(next) {
      if (!available) return;
      answer = next;
      asking = false;
      try {
        win.localStorage.setItem(CHOICE_KEY, next);
      } catch {
        // Storage is blocked: the answer lasts for this visit.
      }
      if (allowed()) send();
      else stop();
      tell();
    },
    /** Call on every change of page. */
    visit(pathname) {
      if (!available) return;
      page = countedPage(pathname);
      if (page) send();
      else closeFrame();
    },
    /** Call once when the site opens. Returns how to stop. */
    open() {
      if (!available) return () => {};
      // Cookies from before the visitor was asked, or before a "do not track" signal.
      if (!allowed()) stop();
      // The latest answer, from any tab, wins in every tab.
      const readAgain = () => {
        // With storage blocked there is nothing to read, so this visit's answer stays.
        const before = answer;
        answer = null;
        if (choice() === null && storageBlocked()) answer = before;
        asking = false;
        if (allowed()) send();
        else stop();
        tell();
      };
      const onStorage = (event) => {
        if (event.key === CHOICE_KEY || event.key === null) readAgain();
      };
      // A page brought back with the Back button was not told about other tabs.
      const onPageShow = (event) => {
        if (event.persisted) readAgain();
      };
      win.addEventListener("storage", onStorage);
      win.addEventListener("pageshow", onPageShow);
      return () => {
        win.removeEventListener("storage", onStorage);
        win.removeEventListener("pageshow", onPageShow);
      };
    },
  };
}

export const analytics = createAnalytics({
  id: process.env.NEXT_PUBLIC_GA_ID,
  win: typeof window === "undefined" ? null : window,
});
