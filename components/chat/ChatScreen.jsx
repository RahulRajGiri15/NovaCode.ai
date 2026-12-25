"use client";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Copy, TriangleAlert } from "lucide-react";
import Composer from "@/components/shell/Composer";
import LimitNotice, { limitReached } from "@/components/shell/LimitNotice";
import Markdown from "@/components/shell/Markdown";
import Spinner from "@/components/shell/Spinner";
import { useData } from "@/context/DataContext";
import { takeUnsent } from "@/lib/client/returnPath.mjs";
import { useChat } from "./useChat";

const STARTERS = [
  { label: "Explain compound interest", prompt: "Explain how compound interest works, with one worked example" },
  { label: "Write a polite email", prompt: "Help me write a polite email asking for a deadline extension" },
  { label: "A 20-minute dinner idea", prompt: "Give me a 20-minute dinner idea with rice, eggs and spinach" },
  { label: "Buying a used laptop", prompt: "What should I check before buying a used laptop?" },
];

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={copied ? "Copied" : "Copy this answer"}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          // The browser refused clipboard access: nothing to show.
        }
      }}
    >
      {copied ? <Check className="h-4 w-4 text-live" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}

function Answer({ message, live = false }) {
  return (
    <article className="min-w-0">
      {message.content ? (
        <Markdown>{message.content}</Markdown>
      ) : (
        <p className="flex items-center gap-2 text-sm text-muted" role="status">
          <Spinner /> Thinking…
        </p>
      )}
      <footer className="mt-2 flex min-h-9 items-center gap-2">
        {message.model && <span className="readout text-muted">{message.model}</span>}
        {message.stopped && !live && <span className="text-xs text-muted">Stopped early</span>}
        {!live && message.content && <CopyButton text={message.content} />}
      </footer>
    </article>
  );
}

function ErrorNote({ error, onRetry, onSignIn }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-card border border-error bg-paper-2 px-4 py-3 text-sm">
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-error" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="break-words text-ink">{error.message}</p>
        {error.code === "signin" ? (
          <button type="button" className="btn btn-quiet mt-3" onClick={onSignIn}>
            Sign in again
          </button>
        ) : error.code !== "save" && onRetry ? (
          <button type="button" className="btn btn-quiet mt-3" onClick={onRetry}>
            Try again
          </button>
        ) : null}
      </div>
    </div>
  );
}

export default function ChatScreen() {
  const data = useData();
  const chat = useChat();
  const { messages, state, streaming, draft, error } = chat;
  const [input, setInput] = useState("");
  const scrollRef = useRef(null);
  const stick = useRef(true);
  const firstName = (data.user?.name || "").trim().split(/\s+/)[0];
  const atLimit = data.usage ? limitReached(data.usage, "chat") : error?.code === "limit";

  // A message refused by the daily limit goes back into the box.
  useEffect(() => {
    if (error?.code === "limit" && error.restore) setInput((current) => current || error.restore);
  }, [error]);

  // So does a message that could not be sent because the sign-in had ended.
  const restored = useRef(false);
  useEffect(() => {
    if (state !== "ready" || restored.current) return;
    restored.current = true;
    const text = takeUnsent(messages);
    if (text) setInput((current) => current || text);
  }, [state, messages]);

  // Follow the answer as it is written, unless the person scrolled up to read.
  useEffect(() => {
    const box = scrollRef.current;
    if (box && stick.current) box.scrollTop = box.scrollHeight;
  }, [messages, draft, error]);
  const onScroll = () => {
    const box = scrollRef.current;
    if (box) stick.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  };

  const send = (text) => {
    stick.current = true;
    chat.send(text);
    setInput("");
  };

  const composer = atLimit && !streaming ? (
    <LimitNotice kind="chat" />
  ) : (
    <Composer
      mode="chat"
      value={input}
      onChange={setInput}
      onSubmit={send}
      onStop={chat.stop}
      busy={streaming}
      disabled={state !== "ready"}
      placeholder="Ask anything"
      autoFocus
    />
  );

  if (state === "error") {
    return (
      <div role="alert" className="flex h-full flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-ink">This chat could not be opened.</p>
        <button type="button" className="btn btn-quiet" onClick={() => window.location.reload()}>
          Reload the page
        </button>
      </div>
    );
  }
  if (state === "missing") {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="greeting text-4xl">this chat is not here</h1>
        <p className="max-w-sm text-ink-2">It may have been deleted, or it belongs to another account.</p>
        <Link href={`${data.base}/chat`} className="btn btn-quiet">
          Start a new chat
        </Link>
      </div>
    );
  }

  const empty = state === "ready" && !messages.length && !draft;
  if (empty) {
    return (
      <div className="scroll-quiet flex h-full flex-col overflow-y-auto">
        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-3 py-8 xs:px-4">
          <h1 className="greeting text-4xl text-ink sm:text-5xl">
            what’s on your mind{firstName ? <>, <span className="normal-case">{firstName}</span></> : null}?
          </h1>
          {composer}
          {!atLimit && (
            <ul className="grid gap-2 sm:grid-cols-2">
              {STARTERS.map(({ label, prompt }) => (
                <li key={label} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => send(prompt)}
                    className="flex h-10 w-full items-center rounded-control border border-field px-4 text-left text-sm text-ink-2 transition-colors duration-200 hover:bg-paper-2 hover:text-ink"
                  >
                    <span className="truncate">{label}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={scrollRef} onScroll={onScroll} className="scroll-quiet min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-3 py-6 xs:px-4">
          {state === "loading" && (
            <p className="flex items-center gap-2 text-sm text-muted" role="status">
              <Spinner /> Opening your chat…
            </p>
          )}
          {messages.map((message, index) =>
            message.role === "user" ? (
              <div key={index} className="flex justify-end">
                <p className="max-w-[min(85%,36rem)] whitespace-pre-wrap break-words rounded-card bg-paper-3 px-4 py-2.5 text-base text-ink">
                  {message.content}
                </p>
              </div>
            ) : (
              <Answer key={index} message={message} />
            )
          )}
          {draft && <Answer live message={{ content: draft.text, model: draft.model?.label }} />}
          {error && error.code !== "limit" && (
            <ErrorNote error={error} onRetry={atLimit ? null : chat.retry} onSignIn={chat.signIn} />
          )}
        </div>
      </div>
      <div className="pb-safe mx-auto w-full max-w-3xl shrink-0 px-3 pt-2 xs:px-4">
        {composer}
        <p className="mt-2 text-center text-xs text-muted short:hidden">AI can be wrong. Check anything that matters.</p>
      </div>
    </div>
  );
}
