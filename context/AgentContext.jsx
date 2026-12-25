"use client";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { STARTER_FILES } from "@/data/starter.mjs";
import { streamAgent } from "@/lib/agentClient.mjs";

const AgentContext = createContext(null);
export const useAgent = () => useContext(AgentContext);

// Roles that are part of the saved conversation. "error" and "stopped" notes
// are shown on screen only and never saved or sent to the model.
const CHAT_ROLES = ["user", "ai", "preview"];
const onlyChat = (messages) =>
  (Array.isArray(messages) ? messages : []).filter((m) => CHAT_ROLES.includes(m?.role));
const endsWithRequest = (messages) => ["user", "preview"].includes(messages[messages.length - 1]?.role);

// How many times in a row the agent may be sent back, without the user
// asking, to fix an error the live preview reports.
const MAX_AUTO_FIXES = 2;
// Matches what the server reads (REQUEST_LIMITS.messages).
const SENT_MESSAGES = 20;

/**
 * Runs the agent for one project and shares its state with the chat and
 * code panels.
 *
 * `store` says where the work is kept:
 *   load()  -> { messages, files } or null when the project does not exist
 *   save({ messages, files })
 * It must keep the same identity between renders (wrap it in useMemo).
 *
 * `autoStart`: a project that was just created starts building at once. An
 * older project whose last request never finished waits for "Try again",
 * so opening it does not spend one of today's builds.
 */
export function AgentProvider({ store, model, autoStart = false, onUsage, children }) {
  const [messages, setMessages] = useState([]);
  const [files, setFiles] = useState(STARTER_FILES);
  // "loading" | "ready" | "missing" | "error"
  const [state, setState] = useState("loading");
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState([]);
  const [runCount, setRunCount] = useState(0);
  const [problem, setProblem] = useState(null); // "signin" | "limit" | null

  const filesRef = useRef(files);
  const live = useRef({ state, running, runCount, model, onUsage });
  const startedFor = useRef(null);
  const autoFixes = useRef(0);
  const reportedForRun = useRef(0);
  const abortRef = useRef(null);
  useEffect(() => {
    filesRef.current = files;
    live.current = { state, running, runCount, model, onUsage };
  });

  // Open the project.
  useEffect(() => {
    let cancelled = false;
    setState("loading");
    store
      .load()
      .then((data) => {
        if (cancelled) return;
        if (!data) {
          setState("missing");
          return;
        }
        const loaded = onlyChat(data.messages);
        if (endsWithRequest(loaded) && !autoStart) {
          // Wait for the person instead of building on open.
          startedFor.current = loaded;
          setMessages([...loaded, { role: "error", content: "This request was not finished." }]);
        } else {
          setMessages(loaded);
        }
        setFiles({ ...STARTER_FILES, ...(data.files || {}) });
        setState("ready");
      })
      .catch((error) => {
        console.error(error);
        if (!cancelled) setState("error");
      });
    return () => {
      cancelled = true;
      abortRef.current?.abort();
    };
  }, [store, autoStart]);

  const run = useCallback(
    async (allMessages) => {
      const controller = new AbortController();
      abortRef.current = controller;
      const chat = onlyChat(allMessages);
      setRunning(true);
      setSteps([]);
      setProblem(null);
      try {
        const result = await streamAgent({
          // The agent only reads the newest messages; the full list is still
          // kept and saved.
          messages: chat.slice(-SENT_MESSAGES),
          files: filesRef.current,
          model: live.current.model,
          signal: controller.signal,
          onEvent: (event) => {
            if (event.type === "usage") live.current.onUsage?.(event.usage);
            else setSteps((prev) => [...prev, event].slice(-200));
          },
        });
        const nextMessages = [...chat, { role: "ai", content: result.text }];
        setFiles({ ...STARTER_FILES, ...result.files });
        setMessages(nextMessages);
        setRunCount((count) => count + 1);
        try {
          await store.save({ messages: nextMessages, files: result.files });
        } catch (error) {
          console.error(error);
          toast(`Your app was built, but saving it failed. ${error?.data?.message || "Check your connection."}`);
        }
      } catch (error) {
        // A preview crash from the last successful run is not sent to the
        // agent after a failed run: that would quietly resend the failed
        // request. It is reported again after the next run that succeeds.
        reportedForRun.current = live.current.runCount;
        if (controller.signal.aborted) {
          // Stopped by the person. The server drops the unfinished work.
          if (abortRef.current === controller) {
            setMessages([...chat, { role: "error", stopped: true, content: "Stopped. Nothing was changed." }]);
          }
          return;
        }
        console.error(error);
        if (error.usage) live.current.onUsage?.(error.usage);
        // An automatic repair that could not run is dropped without a fuss.
        if (error.code === "limit" && chat[chat.length - 1]?.role === "preview") {
          setMessages(chat.slice(0, -1));
          return;
        }
        if (error.code === "signin" || error.code === "limit") setProblem(error.code);
        setMessages([
          ...chat,
          { role: "error", content: error.message || "Something went wrong. Please try again." },
        ]);
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setRunning(false);
        }
      }
    },
    [store]
  );

  // Start the agent whenever the conversation ends with a request.
  useEffect(() => {
    if (state !== "ready" || running || !messages.length) return;
    if (!endsWithRequest(messages)) return;
    if (startedFor.current === messages) return;
    startedFor.current = messages;
    run(messages);
  }, [state, running, messages, run]);

  const send = useCallback((text) => {
    const content = String(text || "").trim();
    if (!content || live.current.running || live.current.state !== "ready") return;
    autoFixes.current = 0;
    setMessages((prev) => [...onlyChat(prev), { role: "user", content }]);
  }, []);

  // Drops the note; the request before it is then picked up again.
  const retry = useCallback(() => {
    if (live.current.running) return;
    setMessages((prev) => onlyChat(prev));
  }, []);

  const stop = useCallback(() => abortRef.current?.abort(), []);

  // Called by the preview when the built app crashes. Only errors from work
  // done in this visit are sent back, at most once per run, so opening an
  // old project never spends a build on its own.
  const reportPreviewError = useCallback((errorText) => {
    const now = live.current;
    if (!errorText || now.state !== "ready" || now.running || now.runCount === 0) return;
    if (reportedForRun.current === now.runCount) return;
    reportedForRun.current = now.runCount;
    if (autoFixes.current >= MAX_AUTO_FIXES) return;
    autoFixes.current += 1;
    setMessages((prev) => [
      ...onlyChat(prev),
      {
        role: "preview",
        content: `The live preview shows this error. Find the cause and fix it.\n\n${String(errorText).slice(0, 2000)}`,
      },
    ]);
  }, []);

  const value = useMemo(
    () => ({ messages, files, state, running, steps, runCount, problem, send, retry, stop, reportPreviewError }),
    [messages, files, state, running, steps, runCount, problem, send, retry, stop, reportPreviewError]
  );

  return <AgentContext.Provider value={value}>{children}</AgentContext.Provider>;
}
