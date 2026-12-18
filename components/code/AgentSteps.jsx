"use client";
import React, { useEffect, useRef } from "react";
import { Check, FilePlus, FileText, Pencil, Search, Trash, TriangleAlert, Zap } from "lucide-react";
import Spinner from "@/components/shell/Spinner";

// Turns one progress event into a line a non-programmer can follow.
function describe(event) {
  if (event.type === "fallback") {
    return { icon: Zap, text: event.label ? `That model is busy, so ${event.label} took over` : "That model is busy, so another one took over" };
  }
  if (event.type === "note") {
    const text = event.text.length > 160 ? event.text.slice(0, 160) + "…" : event.text;
    return { icon: null, text };
  }
  if (event.type !== "tool") return null;
  const path = event.path || "a file";
  if (!event.ok) {
    return { icon: TriangleAlert, text: `A step on ${path} did not work, trying another way`, warn: true };
  }
  switch (event.name) {
    case "list_files":
      return { icon: Search, text: "Looked at the project files" };
    case "read_file":
      return { icon: FileText, text: `Read ${path}` };
    case "write_file":
      return { icon: FilePlus, text: `${event.created ? "Created" : "Rewrote"} ${path}` };
    case "edit_file":
      return { icon: Pencil, text: `Edited ${path}` };
    case "delete_file":
      return { icon: Trash, text: `Deleted ${path}` };
    case "check_project":
      return event.problems
        ? {
            icon: TriangleAlert,
            text: `Checked the app and found ${event.problems} problem${event.problems === 1 ? "" : "s"} to fix`,
            warn: true,
          }
        : { icon: Check, text: "Checked the app: no problems" };
    default:
      return null;
  }
}

function AgentSteps({ steps }) {
  const lines = steps.map(describe).filter(Boolean);
  const listRef = useRef(null);
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [lines.length]);

  return (
    <div className="min-w-0 flex-1" role="status" aria-live="polite">
      <div className="flex items-center gap-2">
        <Spinner />
        <p className="text-sm font-medium text-ink">{lines.length ? "Working on your app…" : "Thinking…"}</p>
      </div>
      {lines.length > 0 && (
        <ul ref={listRef} className="scroll-quiet mt-2 max-h-40 space-y-1 overflow-y-auto pr-1 text-sm text-ink-2">
          {lines.map((line, index) => {
            const Icon = line.icon;
            return (
              <li key={index} className="flex items-start gap-2 leading-5">
                {Icon ? (
                  <Icon
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${line.warn ? "text-accent" : "text-muted"}`}
                    aria-hidden="true"
                  />
                ) : (
                  <span className="w-3.5 shrink-0" />
                )}
                <span className={`min-w-0 break-words ${Icon ? "" : "text-muted"}`}>{line.text}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default AgentSteps;
