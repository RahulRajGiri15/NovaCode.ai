import Link from "next/link";

const anchor = (question) => question.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * Questions as rows. On the home page each row leads to its answer in Help
 * (`linkTo`); in Help the answers are written out in full.
 */
export default function Questions({ items, linkTo }) {
  if (linkTo) {
    return (
      <ul className="border-t border-rule">
        {items.map(({ q }) => (
          <li key={q} className="border-b border-rule">
            <Link href={`${linkTo}#${anchor(q)}`} className="site-row flex items-center justify-between gap-6 py-5 text-lg text-ink no-underline">
              {q}
              <span className="text-sm text-muted">Read the answer</span>
            </Link>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <dl className="border-t border-rule">
      {items.map(({ q, a }) => (
        <div key={q} id={anchor(q)} className="grid gap-3 border-b border-rule py-6 wide:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] wide:gap-16">
          <dt className="text-lg text-ink">{q}</dt>
          <dd className="max-w-[62ch] text-ink-2">{a}</dd>
        </div>
      ))}
    </dl>
  );
}
