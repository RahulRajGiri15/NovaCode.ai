"use client";
import React, { useEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { analytics, countedPage } from "@/lib/client/analytics.mjs";

const never = () => false;
const zero = () => 0;

/** Whether the cookie question is open. Never on the server, so the built pages do not contain it. */
const useAsking = () => useSyncExternalStore(analytics.subscribe, analytics.isAsking, never);

/** The one-time cookie question, a card at the bottom of the public pages. */
function CookieBar() {
  const asking = useAsking();
  const timesOpened = useSyncExternalStore(analytics.subscribe, analytics.timesOpened, zero);
  const bar = useRef(null);
  // The "Cookies" link that opened the question, to give keyboard focus back to.
  const opener = useRef(null);

  useEffect(() => {
    if (!asking) return;
    const from = document.activeElement;
    if (!from?.hasAttribute("data-cookie-link")) return;
    opener.current = from;
    bar.current?.focus();
  }, [asking, timesOpened]);

  if (!asking) return null;

  const choose = (next) => {
    analytics.choose(next);
    opener.current?.focus();
    opener.current = null;
  };

  return (
    <section ref={bar} tabIndex={-1} aria-label="Cookies" className="consent anim-rise">
      <div className="consent-text">
        <p className="font-medium text-ink">We use cookies</p>
        <p className="mt-1 text-sm text-ink-2">
          Cookies help us see how people use COID AI, so we can make it better. Your chats and projects are never counted.{" "}
          <Link href="/privacy" className="site-link">
            Privacy
          </Link>
        </p>
      </div>
      <div className="consent-actions">
        <button type="button" className="btn btn-quiet" onClick={() => choose("no")}>
          Decline
        </button>
        <button type="button" className="btn btn-primary" onClick={() => choose("yes")}>
          Accept
        </button>
      </div>
    </section>
  );
}

/** Counts the public pages (after a yes) and shows the question on them. */
export function Cookies() {
  const pathname = usePathname();
  useEffect(() => analytics.open(), []);
  useEffect(() => analytics.visit(pathname), [pathname]);
  return countedPage(pathname) ? <CookieBar /> : null;
}

/** Opens the question again, to change the answer. Absent where it is never asked. */
export function CookieLink({ className }) {
  const pathname = usePathname();
  const canAsk = useSyncExternalStore(analytics.subscribe, analytics.canAsk, never);
  if (!canAsk || !countedPage(pathname)) return null;
  return (
    <button type="button" data-cookie-link="" className={className} onClick={analytics.ask}>
      Cookies
    </button>
  );
}
