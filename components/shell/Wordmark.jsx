import Link from "next/link";

// The name, set in the display face. The only place it appears as a mark.
export default function Wordmark({ href = "/", className = "" }) {
  return (
    <Link
      href={href}
      aria-label="COID AI, home"
      className={`inline-flex items-baseline gap-1.5 rounded-control py-2 font-serif text-2xl leading-none text-ink no-underline ${className}`}
    >
      <span>coid</span>
      <span className="text-accent">ai</span>
    </Link>
  );
}
