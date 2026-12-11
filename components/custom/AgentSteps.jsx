"use client";
import React, { useEffect, useRef } from "react";
import { Check, FilePlus, FileText, Loader2Icon, Pencil, Search, Trash, TriangleAlert, Zap } from "lucide-react";

// Turns one progress event into a line a non-programmer can follow.
function describe(event) {
  if (event.type === "fallback") {
    return { icon: Zap, text: "The main AI model is busy, so a faster one took over" };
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
        <Loader2Icon className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
        <h2 className="font-medium">{lines.length ? "Working on your app…" : "Thinking…"}</h2>
      </div>
      {lines.length > 0 && (
        <ul ref={listRef} className="mt-2 max-h-40 space-y-1 overflow-y-auto pr-1 text-sm text-gray-300">
          {lines.map((line, index) => {
            const Icon = line.icon;
            return (
              <li key={index} className="flex items-start gap-2 leading-5">
                {Icon ? (
                  <Icon
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${line.warn ? "text-amber-400" : "text-blue-400"}`}
                    aria-hidden="true"
                  />
                ) : (
                  <span className="w-3.5 shrink-0" />
                )}
                <span className={`min-w-0 break-words ${Icon ? "" : "italic text-gray-400"}`}>{line.text}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default AgentSteps;
