"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Hourglass } from "lucide-react";
import { useData } from "@/context/DataContext";
import { untilText } from "@/lib/client/time.mjs";

// Shown in place of the composer when today's allowance is used up.
export default function LimitNotice({ kind }) {
  const { usage, base } = useData();
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 60_000);
    return () => clearInterval(timer);
  }, []);

  const entry = kind === "build" ? usage?.build : usage?.chat;
  const other = kind === "build" ? usage?.chat : usage?.build;
  const otherLeft = other ? Math.max(0, other.limit - other.used) : 0;
  const what = kind === "build" ? "builds" : "messages";

  return (
    <div role="status" className="well flex w-full items-start gap-3 px-4 py-4">
      <Hourglass className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
      <div className="min-w-0 text-sm">
        <p className="text-base text-ink">
          You’ve used today’s {entry?.limit ?? ""} {what}.
        </p>
        <p className="mt-1 text-ink-2">
          COID AI is free, so everyone gets the same share each day. Yours refills at midnight UTC
          {usage?.resetAt ? `, ${untilText(usage.resetAt)}` : ""}. Everything you made is still here.
        </p>
        {otherLeft > 0 && (
          <p className="mt-3">
            <Link href={`${base}/${kind === "build" ? "chat" : "code"}`} className="text-accent underline">
              {kind === "build"
                ? `You still have ${otherLeft} chat ${otherLeft === 1 ? "message" : "messages"} today`
                : `You still have ${otherLeft} ${otherLeft === 1 ? "build" : "builds"} in Code mode today`}
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}

/** Whether today's allowance for a kind of use is spent. */
export function limitReached(usage, kind) {
  const entry = kind === "build" ? usage?.build : usage?.chat;
  return Boolean(entry && entry.used >= entry.limit);
}
