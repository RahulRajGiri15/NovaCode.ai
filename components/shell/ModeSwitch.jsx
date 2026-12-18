"use client";
import React from "react";
import Link from "next/link";
import { Code2, MessageSquare } from "lucide-react";

const MODES = [
  { id: "chat", label: "Chat", icon: MessageSquare },
  { id: "code", label: "Code", icon: Code2 },
];

// The two modes of the product, as two links. The address says which is on.
export default function ModeSwitch({ base, mode }) {
  return (
    <nav aria-label="Mode" className="inline-flex rounded-pill bg-paper-2 p-1 ring-1 ring-inset ring-rule">
      {MODES.map(({ id, label, icon: Icon }) => {
        const active = mode === id;
        return (
          <Link
            key={id}
            href={`${base}/${id}`}
            aria-current={active ? "page" : undefined}
            className={`inline-flex h-8 items-center gap-2 rounded-pill px-3 text-sm lowercase no-underline transition-colors duration-200 xs:px-4 ${
              active ? "bg-rule-2 text-ink" : "text-muted hover:text-ink"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
