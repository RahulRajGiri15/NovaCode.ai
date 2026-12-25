import Link from "next/link";
import Wordmark from "@/components/shell/Wordmark";
import SignInButton from "./SignInButton";

/** The bar across the top of the public pages. */
export default function SiteNav() {
  return (
    <header className="sticky top-0 z-nav border-b border-rule bg-paper">
      <div className="site-container flex h-16 items-center gap-2">
        <Wordmark />
        <nav aria-label="Site" className="ml-auto flex items-center gap-1">
          <Link href="/desktop" className="btn btn-ghost px-3 xs:px-4">
            Download
          </Link>
          {/* The narrowest phones have room for two links; Help is also in the footer. */}
          <Link href="/help" className="btn btn-ghost hidden xs:inline-flex">
            Help
          </Link>
          <SignInButton className="btn btn-quiet" signedInLabel="Open app">Sign in</SignInButton>
        </nav>
      </div>
    </header>
  );
}
