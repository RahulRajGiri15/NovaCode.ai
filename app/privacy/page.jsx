import "../site.css";
import SiteNav from "@/components/site/SiteNav";
import SiteFooter from "@/components/site/SiteFooter";
import { SUPPORT_EMAIL, UPDATED, privacy } from "@/data/privacy.mjs";

export const metadata = {
  title: "Privacy",
  description: "What COID AI keeps about you, who else gets it, how cookies are used, and how to have it deleted.",
};

/** The support address inside a sentence becomes a link. */
function Text({ children }) {
  const [before, after] = children.split(SUPPORT_EMAIL);
  if (after === undefined) return children;
  return (
    <>
      {before}
      <a href={`mailto:${SUPPORT_EMAIL}`} className="site-link text-ink">
        {SUPPORT_EMAIL}
      </a>
      {after}
    </>
  );
}

export default function Privacy() {
  return (
    <>
      <SiteNav />
      <main>
        <section className="site-container pb-8 pt-16">
          <h1 className="site-head site-head-hero">privacy</h1>
          <p className="site-lead mt-5">What we keep, who else gets it, and how to have it deleted.</p>
          <p className="readout mt-5">Last changed: {UPDATED}</p>
        </section>
        <section className="site-container pb-24">
          <div className="border-t border-rule">
            {privacy().map(({ title, text }) => (
              <div key={title} className="grid gap-4 border-b border-rule py-8 wide:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] wide:gap-16">
                <h2 className="site-head text-4xl">{title}</h2>
                <div className="space-y-4 text-ink-2">
                  {text.map((line) => (
                    <p key={line}>
                      <Text>{line}</Text>
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
