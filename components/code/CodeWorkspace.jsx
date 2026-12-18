"use client";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AgentProvider, useAgent } from "@/context/AgentContext";
import { useData } from "@/context/DataContext";
import Spinner from "@/components/shell/Spinner";
import AgentChat from "./AgentChat";
import WorkspacePanel from "./WorkspacePanel";
import { autoStartKey } from "./CodeHome";

const PANES = [
  { id: "chat", label: "Conversation" },
  { id: "app", label: "App" },
];

function Panes() {
  const { state, runCount } = useAgent();
  const { base } = useData();
  // On a small screen one side shows at a time.
  const [pane, setPane] = useState("chat");
  useEffect(() => {
    if (runCount > 0) setPane("app");
  }, [runCount]);

  if (state === "missing") {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="greeting text-4xl">this project is not here</h1>
        <p className="max-w-sm text-ink-2">It may have been deleted, or it belongs to another account.</p>
        <Link href={`${base}/code`} className="btn btn-quiet">
          Start a new project
        </Link>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col wide:flex-row">
      <div role="tablist" aria-label="Show" className="flex shrink-0 border-b border-rule wide:hidden">
        {PANES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={pane === id}
            onClick={() => setPane(id)}
            className={`h-11 flex-1 border-b-2 text-sm lowercase transition-colors duration-200 ${
              pane === id ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className={`min-h-0 flex-1 wide:block wide:w-[26rem] wide:flex-none wide:border-r wide:border-rule ${pane === "chat" ? "block" : "hidden"}`}>
        <AgentChat />
      </div>
      <div className={`min-h-0 min-w-0 flex-1 wide:block ${pane === "app" ? "block" : "hidden"}`}>
        <WorkspacePanel />
      </div>
    </div>
  );
}

/** One Code mode project: the conversation on one side, the app on the other. */
export default function CodeWorkspace() {
  const { id } = useParams();
  const data = useData();
  const { ready, loadWorkspace, saveWorkspace, chosen, setUsage } = data;
  const [autoStart] = useState(() => {
    try {
      return sessionStorage.getItem(autoStartKey(id)) === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.removeItem(autoStartKey(id));
    } catch {
      // Nothing stored.
    }
  }, [id]);

  const store = useMemo(
    () => ({
      async load() {
        const found = await loadWorkspace(id);
        return found ? { messages: found.messages, files: found.files } : null;
      },
      save: ({ messages, files }) => saveWorkspace(id, { messages, files }),
    }),
    [id, loadWorkspace, saveWorkspace]
  );

  if (!ready) {
    return (
      <p className="flex h-full items-center justify-center gap-2 text-sm text-muted" role="status">
        <Spinner /> Opening your project…
      </p>
    );
  }
  return (
    <AgentProvider key={id} store={store} model={chosen?.code} autoStart={autoStart} onUsage={setUsage}>
      <Panes />
    </AgentProvider>
  );
}
