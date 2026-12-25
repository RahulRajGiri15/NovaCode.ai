"use client";
import React, { useEffect, useRef, useState } from "react";
import { CircleStop, TriangleAlert, Wrench } from "lucide-react";
import { useAgent } from "@/context/AgentContext";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import Composer from "@/components/shell/Composer";
import LimitNotice, { limitReached } from "@/components/shell/LimitNotice";
import Markdown from "@/components/shell/Markdown";
import { openQuestion, takeUnsent } from "@/lib/client/returnPath.mjs";
import AgentSteps from "./AgentSteps";

/** The left-hand side of Code mode: what you asked for and what the AI did. */
export default function AgentChat() {
  const { messages, running, state, steps, problem, send, retry, stop } = useAgent();
  const { openSignIn } = useAuth();
  const { usage } = useData();
  const [input, setInput] = useState("");
  const scrollRef = useRef(null);
  const atLimit = usage ? limitReached(usage, "build") : problem === "limit";

  // A request that could not be sent because the sign-in had ended.
  const restored = useRef(false);
  useEffect(() => {
    if (state !== "ready" || restored.current) return;
    restored.current = true;
    const text = takeUnsent(messages);
    if (text) setInput((current) => current || text);
  }, [state, messages]);

  // Keep the newest message in view.
  useEffect(() => {
    const box = scrollRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messages.length, running, steps.length]);

  return (
    <section aria-label="Conversation" className="flex h-full min-h-0 flex-col">
      <div ref={scrollRef} className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-3 py-4">
        <div className="flex flex-col gap-4">
          {messages.map((message, index) => {
            if (message.role === "preview") {
              return (
                <p key={index} className="flex items-start gap-2 text-sm text-ink-2">
                  <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                  The preview showed an error, so I went back to fix it.
                </p>
              );
            }
            if (message.role === "error") {
              const Icon = message.stopped ? CircleStop : TriangleAlert;
              return (
                <div
                  key={index}
                  role={message.stopped ? "status" : "alert"}
                  className={`rounded-card border bg-paper-2 px-3 py-3 text-sm ${message.stopped ? "border-rule" : "border-error"}`}
                >
                  <p className="flex items-start gap-2 text-ink">
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${message.stopped ? "text-muted" : "text-error"}`} aria-hidden="true" />
                    <span className="min-w-0 break-words">{message.content}</span>
                  </p>
                  {problem === "signin" ? (
                    <button type="button" className="btn btn-quiet mt-3" onClick={() => openSignIn(openQuestion(messages))}>
                      Sign in again
                    </button>
                  ) : !(problem === "limit" && atLimit) ? (
                    <button type="button" className="btn btn-quiet mt-3" onClick={retry} disabled={running}>
                      Try again
                    </button>
                  ) : null}
                </div>
              );
            }
            if (message.role === "user") {
              return (
                <div key={index} className="flex justify-end">
                  <p className="max-w-[92%] whitespace-pre-wrap break-words rounded-card bg-paper-3 px-3 py-2 text-base text-ink">
                    {message.content}
                  </p>
                </div>
              );
            }
            return (
              <div key={index} className="min-w-0">
                <Markdown>{message.content}</Markdown>
              </div>
            );
          })}
          {running && (
            <div className="well px-3 py-3">
              <AgentSteps steps={steps} />
            </div>
          )}
        </div>
      </div>
      <div className="pb-safe shrink-0 px-3 pt-2">
        {atLimit && !running ? (
          <LimitNotice kind="build" />
        ) : (
          <Composer
            mode="code"
            compact
            value={input}
            onChange={setInput}
            onSubmit={(text) => {
              send(text);
              setInput("");
            }}
            onStop={stop}
            busy={running}
            disabled={state !== "ready"}
            placeholder="Describe a change"
          />
        )}
      </div>
    </section>
  );
}
