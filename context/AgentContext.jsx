"use client";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import Lookup from "@/data/Lookup";
import { MessagesContext } from "@/context/MessagesContext";
import { streamAgent } from "@/lib/agentClient.mjs";

const AgentContext = createContext(null);
export const useAgent = () => useContext(AgentContext);

// Roles that are part of the saved conversation. "error" notes are shown on
// screen only and never saved or sent to the model.
const CHAT_ROLES = ["user", "ai", "preview"];
const onlyChat = (messages) =>
  (Array.isArray(messages) ? messages : []).filter((m) => CHAT_ROLES.includes(m?.role));

// How many times in a row the agent may be sent back, without the user
// asking, to fix an error the live preview reports.
const MAX_AUTO_FIXES = 2;
// Matches what the server reads (REQUEST_LIMITS.messages).
const SENT_MESSAGES = 20;

/**
 * Runs the agent for one workspace and shares its state with the chat and
 * code panels.
 *
 * `store` says where the work is kept:
 *   load()  -> { messages, files }
 *   save({ messages, files, result })
 *   canRun()  -> false when the user may not start a run (optional)
 * It must keep the same identity between renders (wrap it in useMemo).
 */
export function AgentProvider({ store, children }) {
  const { messages, setMessages } = useContext(MessagesContext);
  const [files, setFiles] = useState(Lookup.DEFAULT_FILE);
  const [loaded, setLoaded] = useState(false);
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState([]);
  const [runCount, setRunCount] = useState(0);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const filesRef = useRef(files);
  const stateRef = useRef({ loaded, running, runCount });
  const startedFor = useRef(null);
  const autoFixes = useRef(0);
  const reportedForRun = useRef(0);
  const abortRef = useRef(null);
  useEffect(() => {
    filesRef.current = files;
    stateRef.current = { loaded, running, runCount };
  });

  // Open the workspace.
  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    setLoadError(false);
    store
      .load()
      .then((data) => {
        if (cancelled) return;
        setMessages(Array.isArray(data?.messages) ? data.messages : []);
        setFiles({ ...Lookup.DEFAULT_FILE, ...(data?.files || {}) });
        setLoaded(true);
      })
      .catch((error) => {
        console.error(error);
        if (cancelled) return;
        setLoadError(true);
        toast("This workspace could not be opened. Please reload the page.");
      });
    return () => {
      cancelled = true;
      abortRef.current?.abort();
    };
  }, [store, setMessages]);

  const run = useCallback(
    async (allMessages) => {
      const controller = new AbortController();
      abortRef.current = controller;
      const chat = onlyChat(allMessages);
      setRunning(true);
      setSteps([]);
      setNeedsSignIn(false);
      try {
        const result = await streamAgent({
          // The agent only reads the newest messages; the full list is still
          // kept and saved.
          messages: chat.slice(-SENT_MESSAGES),
          files: filesRef.current,
          signal: controller.signal,
          onEvent: (event) => setSteps((prev) => [...prev, event].slice(-200)),
        });
        const nextMessages = [...chat, { role: "ai", content: result.text }];
        setFiles({ ...Lookup.DEFAULT_FILE, ...result.files });
        setMessages(nextMessages);
        setRunCount((count) => count + 1);
        try {
          await store.save({ messages: nextMessages, files: result.files, result });
        } catch (error) {
          console.error(error);
          toast("Your app was built, but saving it failed. Check your connection.");
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        // A preview crash from the last successful run is not sent to the
        // agent after a failed run: that would quietly resend the failed
        // request. It is reported again after the next run that succeeds.
        reportedForRun.current = stateRef.current.runCount;
        console.error(error);
        if (error.code === "signin") setNeedsSignIn(true);
        setMessages((prev) => [
          ...onlyChat(prev),
          { role: "error", content: error.message || "Something went wrong. Please try again." },
        ]);
      } finally {
        setRunning(false);
      }
    },
    [store, setMessages]
  );

  // Start the agent whenever the conversation ends with a request.
  useEffect(() => {
    if (!loaded || running || !Array.isArray(messages) || !messages.length) return;
    const last = messages[messages.length - 1];
    if (last?.role !== "user" && last?.role !== "preview") return;
    if (startedFor.current === messages) return;
    startedFor.current = messages;
    if (store.canRun && !store.canRun()) {
      setMessages((prev) => [
        ...onlyChat(prev),
        { role: "error", content: "You don't have enough tokens left to build. Add tokens to continue." },
      ]);
      return;
    }
    run(messages);
  }, [loaded, running, messages, run, store, setMessages]);

  const send = useCallback(
    (text) => {
      const content = String(text || "").trim();
      if (!content || stateRef.current.running || !stateRef.current.loaded) return;
      autoFixes.current = 0;
      setMessages((prev) => [...onlyChat(prev), { role: "user", content }]);
    },
    [setMessages]
  );

  // Drops the error note; the request before it is then picked up again.
  const retry = useCallback(() => {
    if (stateRef.current.running) return;
    setMessages((prev) => onlyChat(prev));
  }, [setMessages]);

  // Called by the preview when the built app crashes. Only errors from work
  // done in this visit are sent back, at most once per run, so opening an
  // old workspace never spends tokens on its own.
  const reportPreviewError = useCallback(
    (errorText) => {
      const state = stateRef.current;
      if (!errorText || !state.loaded || state.running || state.runCount === 0) return;
      if (reportedForRun.current === state.runCount) return;
      reportedForRun.current = state.runCount;
      if (autoFixes.current >= MAX_AUTO_FIXES) return;
      if (store.canRun && !store.canRun()) return;
      autoFixes.current += 1;
      setMessages((prev) => [
        ...onlyChat(prev),
        {
          role: "preview",
          content: `The live preview shows this error. Find the cause and fix it.\n\n${String(errorText).slice(0, 2000)}`,
        },
      ]);
    },
    [store, setMessages]
  );

  const value = useMemo(
    () => ({ files, loaded, loadError, running, steps, runCount, needsSignIn, setNeedsSignIn, send, retry, reportPreviewError }),
    [files, loaded, loadError, running, steps, runCount, needsSignIn, send, retry, reportPreviewError]
  );

  return <AgentContext.Provider value={value}>{children}</AgentContext.Provider>;
}
