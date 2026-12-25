import Link from "next/link";
import SiteNav from "@/components/site/SiteNav";
import SiteFooter from "@/components/site/SiteFooter";
import "./site.css";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <SiteNav />
      <main className="site-container flex min-h-[60dvh] flex-col items-start justify-center gap-5 py-16">
        <h1 className="greeting text-5xl text-ink">this page is not here</h1>
        <p className="max-w-[50ch] text-ink-2">The address may be mistyped, or the page has moved.</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/" className="btn btn-primary">
            Go to the front page
          </Link>
          <Link href="/help" className="btn btn-quiet">
            Help
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
