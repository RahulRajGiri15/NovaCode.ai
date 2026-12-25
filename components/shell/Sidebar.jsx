"use client";
import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Check, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import Wordmark from "./Wordmark";
import UsageNote from "./UsageNote";
import { useData } from "@/context/DataContext";
import { groupByAge } from "@/lib/client/time.mjs";
import { NEW_CHAT_EVENT } from "@/components/chat/useChat";

function HistoryRow({ item, href, active, onNavigate, onRemove }) {
  const [confirming, setConfirming] = useState(false);
  if (confirming) {
    return (
      <li className="flex min-h-10 items-center gap-1 rounded-control bg-paper-3 pl-3 pr-1 text-sm">
        <span className="min-w-0 flex-1 truncate text-ink-2">Delete this?</span>
        <button type="button" className="icon-btn text-error" aria-label={`Delete "${item.title}" for good`} onClick={() => onRemove(item)}>
          <Check className="h-4 w-4" aria-hidden="true" />
        </button>
        <button type="button" className="icon-btn" aria-label="Keep it" autoFocus onClick={() => setConfirming(false)}>
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </li>
    );
  }
  return (
    <li className={`group relative flex min-h-10 items-center rounded-control ${active ? "bg-rule" : "hover:bg-paper-3"}`}>
      <Link
        href={href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        title={item.title}
        className={`min-w-0 flex-1 truncate rounded-control py-2 pl-3 pr-10 text-sm no-underline ${active ? "text-ink" : "text-ink-2"}`}
      >
        {item.title}
      </Link>
      <button
        type="button"
        aria-label={`Delete "${item.title}"`}
        onClick={() => setConfirming(true)}
        className="icon-btn absolute right-0.5 opacity-0 focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </button>
    </li>
  );
}

function Skeleton() {
  return (
    <ul aria-hidden="true" className="space-y-2 px-3 pt-2">
      {["w-4/5", "w-3/5", "w-2/3"].map((width) => (
        <li key={width} className={`h-4 rounded-control bg-paper-3 ${width}`} />
      ))}
    </ul>
  );
}

/** The history for the mode in use, with a button to start something new. */
export default function Sidebar({ mode, onNavigate }) {
  const data = useData();
  const pathname = usePathname();
  const router = useRouter();
  const isCode = mode === "code";
  const items = isCode ? data.workspaces : data.conversations;
  const section = isCode ? "code" : "chat";
  const home = `${data.base}/${section}`;

  const remove = async (item) => {
    try {
      await (isCode ? data.removeWorkspace(item.id) : data.removeConversation(item.id));
      if (pathname === `${home}/${item.id}`) router.push(home);
    } catch (error) {
      console.error(error);
      toast("That could not be deleted. Please try again.");
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-paper-2">
      <div className="flex h-14 shrink-0 items-center px-4">
        <Wordmark href={home} />
      </div>
      <div className="px-3 pb-3">
        <Link
          href={home}
          onClick={(event) => {
            // With a modifier key the link opens in another tab; this one stays as it is.
            if (event.ctrlKey || event.metaKey || event.shiftKey) return;
            if (!isCode) window.dispatchEvent(new Event(NEW_CHAT_EVENT));
            onNavigate?.();
          }}
          className="btn btn-quiet w-full justify-start lowercase">
          <Plus className="h-4 w-4" aria-hidden="true" />
          {isCode ? "New project" : "New chat"}
        </Link>
      </div>
      <nav aria-label={isCode ? "Your projects" : "Your chats"} className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {items === undefined ? (
          <Skeleton />
        ) : items.length === 0 ? (
          <p className="px-3 pt-2 text-sm text-muted">
            {isCode ? "Apps you build are kept here." : "Your conversations are kept here."}
          </p>
        ) : (
          groupByAge(items).map((group) => (
            <section key={group.label} className="mt-3 first:mt-0">
              <h2 className="px-3 pb-1 text-xs font-normal lowercase text-muted">{group.label}</h2>
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <HistoryRow
                    key={item.id}
                    item={item}
                    href={`${home}/${item.id}`}
                    active={pathname === `${home}/${item.id}`}
                    onNavigate={onNavigate}
                    onRemove={remove}
                  />
                ))}
              </ul>
            </section>
          ))
        )}
      </nav>
      <UsageNote />
    </div>
  );
}
