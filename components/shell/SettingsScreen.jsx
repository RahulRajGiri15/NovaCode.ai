"use client";
import React from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import Avatar from "./Avatar";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { untilText } from "@/lib/client/time.mjs";

function Meter({ label, entry }) {
  const used = Math.min(entry.used, entry.limit);
  return (
    <div className="py-4">
      <div className="flex items-baseline justify-between gap-4">
        <dt className="text-base text-ink">{label}</dt>
        <dd className="text-base text-ink">
          {used} of {entry.limit} used
        </dd>
      </div>
      <progress
        className="mt-3 block h-1.5 w-full overflow-hidden rounded-pill [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-rule [&::-webkit-progress-value]:bg-accent"
        value={used}
        max={entry.limit || 1}
        aria-label={`${label}: ${used} of ${entry.limit} used`}
      />
    </div>
  );
}

export default function SettingsScreen() {
  const { user, usage, limits, isLab, configFailed } = useData();
  const { signOut } = useAuth();
  const chat = usage?.chat || (limits ? { used: 0, limit: limits.chat } : null);
  const build = usage?.build || (limits ? { used: 0, limit: limits.build } : null);

  return (
    <div className="scroll-quiet h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-2xl px-3 py-8 xs:px-4">
        <h1 className="greeting text-4xl text-ink">settings</h1>

        <section aria-labelledby="account-heading" className="mt-8">
          <h2 id="account-heading" className="text-sm lowercase text-muted">
            Account
          </h2>
          <div className="mt-2 flex items-center gap-4 border-y border-rule py-4">
            <Avatar user={user} size={48} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-medium text-ink">{user?.name}</p>
              <p className="truncate text-sm text-muted">{user?.email}</p>
            </div>
          </div>
          <p className="mt-3 text-sm text-ink-2">
            You sign in with Google. Your chats and projects are tied to this email, and only you can open them.
          </p>
        </section>

        <section aria-labelledby="usage-heading" className="mt-10">
          <h2 id="usage-heading" className="text-sm lowercase text-muted">
            Today
          </h2>
          {chat && build ? (
            <>
              <dl className="mt-2 divide-y divide-rule border-y border-rule">
                <Meter label="Chat messages" entry={chat} />
                <Meter label="Builds in Code mode" entry={build} />
              </dl>
              <p className="mt-3 text-sm text-ink-2">
                COID AI is free. Everyone gets the same share each day, and it refills at midnight UTC
                {usage?.resetAt ? ` (${untilText(usage.resetAt)})` : ""}.
              </p>
            </>
          ) : configFailed ? (
            <p role="alert" className="mt-2 border-y border-rule py-4 text-ink-2">
              Today’s allowance could not be loaded. Reload the page to try again.
            </p>
          ) : (
            <div aria-hidden="true" className="mt-2 space-y-3 border-y border-rule py-4">
              <div className="h-4 w-2/3 rounded-control bg-paper-3" />
              <div className="h-4 w-1/2 rounded-control bg-paper-3" />
            </div>
          )}
        </section>

        <section className="mt-10 flex flex-wrap items-center gap-3">
          {!isLab && (
            <button type="button" className="btn btn-quiet" onClick={() => signOut()}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </button>
          )}
          <Link href="/help" className="btn btn-ghost">
            Read the help page
          </Link>
          <Link href="/privacy" className="btn btn-ghost">
            Privacy
          </Link>
        </section>
      </div>
    </div>
  );
}
