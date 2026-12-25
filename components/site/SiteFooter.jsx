import Link from "next/link";
import { CookieLink } from "./CookieBar";

/** The close of the public pages: the name, set large, and the few links. */
export default function SiteFooter() {
  return (
    <footer className="border-t border-rule">
      <div className="site-container flex flex-col gap-10 py-16 wide:flex-row wide:items-end wide:justify-between">
        <p className="greeting site-statement text-ink">
          coid <span className="text-accent">ai</span>
        </p>
        <div className="flex flex-col gap-3 text-sm text-ink-2 wide:items-end">
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6">
            <Link href="/" className="site-link inline-block py-2">Home</Link>
            <Link href="/desktop" className="site-link inline-block py-2">Download</Link>
            <Link href="/help" className="site-link inline-block py-2">Help</Link>
            <Link href="/privacy" className="site-link inline-block py-2">Privacy</Link>
            <CookieLink className="site-link inline-block py-2" />
            <Link href="/chat" className="site-link inline-block py-2">Open the app</Link>
          </nav>
          <p className="text-muted">Free to use, with a daily allowance in the browser. AI can be wrong, so check anything that matters.</p>
        </div>
      </div>
    </footer>
  );
}
