"use client";
import React, { useMemo } from "react";
import { AgentProvider } from "@/context/AgentContext";
import ChatView from "./ChatView";
import CodeView from "./CodeView";

const STORAGE_KEY = "novacode-lab";

// The same chat and code panels as a real workspace, but no account is
// needed and the work is kept only in this browser tab. Used to try the
// agent on your own machine.
function LabWorkspace() {
  const store = useMemo(
    () => ({
      async load() {
        try {
          return JSON.parse(sessionStorage.getItem(STORAGE_KEY)) || { messages: [], files: {} };
        } catch {
          return { messages: [], files: {} };
        }
      },
      async save({ messages, files }) {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ messages, files }));
      },
    }),
    []
  );

  return (
    <AgentProvider store={store}>
      <div className="p-3 lg:pr-10 mt-3">
        <p className="mb-3 text-sm text-gray-400 lg:pl-4 xl:pl-10">
          Test page: runs on this computer only. The work is kept until you close this tab.
        </p>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 xl:gap-10">
          <ChatView />
          <div className="lg:col-span-2 min-w-0">
            <CodeView />
          </div>
        </div>
      </div>
    </AgentProvider>
  );
}

export default LabWorkspace;
