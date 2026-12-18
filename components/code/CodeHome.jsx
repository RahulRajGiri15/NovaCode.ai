"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import Composer from "@/components/shell/Composer";
import LimitNotice, { limitReached } from "@/components/shell/LimitNotice";
import { useData } from "@/context/DataContext";
import { BUILD_IDEAS } from "@/data/starter.mjs";

export const autoStartKey = (id) => `coid-build-${id}`;

/** Where a new app starts: say what you want, and a project is opened for it. */
export default function CodeHome() {
  const data = useData();
  const router = useRouter();
  const [input, setInput] = useState("");
  const [starting, setStarting] = useState(false);
  const atLimit = limitReached(data.usage, "build");

  const start = async (text) => {
    if (starting || !data.ready) return;
    setStarting(true);
    try {
      const id = await data.createWorkspace([{ role: "user", content: text }]);
      // Tells the project screen this request is new and should be built now.
      sessionStorage.setItem(autoStartKey(id), "1");
      router.push(`${data.base}/code/${id}`);
    } catch (error) {
      console.error(error);
      toast(error?.data?.message || "The project could not be started. Please try again.");
      setStarting(false);
    }
  };

  return (
    <div className="scroll-quiet flex h-full flex-col overflow-y-auto">
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-3 py-8 xs:px-4">
        <div>
          <h1 className="greeting text-4xl text-ink sm:text-5xl">what should we build?</h1>
          <p className="mt-3 max-w-xl text-base text-ink-2">
            Describe an app in plain words. COID AI writes it, checks it, and shows it running beside the conversation.
          </p>
        </div>
        {atLimit ? (
          <LimitNotice kind="build" />
        ) : (
          <>
            <Composer
              mode="code"
              value={input}
              onChange={setInput}
              onSubmit={start}
              busy={false}
              disabled={starting || !data.ready}
              placeholder="Describe the app you want"
              autoFocus
            />
            <ul className="grid gap-2 sm:grid-cols-2">
              {BUILD_IDEAS.map(({ label, prompt }) => (
                <li key={label} className="min-w-0">
                  <button
                    type="button"
                    disabled={starting}
                    onClick={() => start(prompt)}
                    className="flex h-10 w-full items-center rounded-control border border-field px-4 text-left text-sm text-ink-2 transition-colors duration-200 hover:bg-paper-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    <span className="truncate">{label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
