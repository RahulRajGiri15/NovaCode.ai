"use client";
import React from "react";
import { useData } from "@/context/DataContext";

const left = (entry) => Math.max(0, entry.limit - entry.used);

// Today's allowance, as two plain figures at the foot of the sidebar.
export default function UsageNote() {
  const { usage, limits } = useData();
  const chat = usage?.chat || (limits ? { used: 0, limit: limits.chat } : null);
  const build = usage?.build || (limits ? { used: 0, limit: limits.build } : null);
  if (!chat || !build) return null;
  return (
    <dl className="grid grid-cols-2 gap-3 border-t border-rule px-4 py-3 text-xs text-muted">
      <div>
        <dt className="lowercase">Messages left today</dt>
        <dd className={`mt-0.5 text-sm ${left(chat) ? "text-ink" : "text-error"}`}>
          {left(chat)} of {chat.limit}
        </dd>
      </div>
      <div>
        <dt className="lowercase">Builds left today</dt>
        <dd className={`mt-0.5 text-sm ${left(build) ? "text-ink" : "text-error"}`}>
          {left(build)} of {build.limit}
        </dd>
      </div>
    </dl>
  );
}
