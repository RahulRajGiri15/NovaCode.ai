"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { streamEvents } from "@/lib/client/stream.mjs";

const routeIdFrom = (pathname, home) => (pathname.startsWith(`${home}/`) ? decodeURIComponent(pathname.slice(home.length + 1)) : null);

/**
 * One chat conversation: loading it, sending a message, showing the answer
 * as it is written, stopping, and saving.
 *
 * Messages are { role: "user" | "ai", content, model?, stopped? }.
 */
export function useChat() {
  const data = useData();
  const { openSignIn } = useAuth();
  const pathname = usePathname();
  const home = `${data.base}/chat`;
  const routeId = routeIdFrom(pathname, home);

  const [messages, setMessages] = useState([]);
  // "loading" | "ready" | "missing"
  const [state, setState] = useState(routeId ? "loading" : "ready");
  const [streaming, setStreaming] = useState(false);
  const [draft, setDraft] = useState(null); // the answer being written: { text, model }
  const [error, setError] = useState(null); // { message, code }

  const idRef = useRef(null);
  const abortRef = useRef(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const dataRef = useRef(data);
  dataRef.current = data;

  // Open the conversation the address names, or start an empty one.
  const shown = useRef(undefined);
  const loadPending = useRef(false);
  useEffect(() => {
    if (shown.current !== routeId) {
      shown.current = routeId;
      // The address changed because this screen just saved a new conversation.
      if (routeId && routeId === idRef.current) return;
      abortRef.current?.abort();
      abortRef.current = null;
      idRef.current = routeId;
      setMessages([]);
      setDraft(null);
      setError(null);
      setStreaming(false);
      loadPending.current = Boolean(routeId);
      setState(routeId ? "loading" : "ready");
    }
    if (!loadPending.current || !data.ready) return;
    loadPending.current = false;
    dataRef.current.loadConversation(routeId).then((found) => {
      if (shown.current !== routeId) return;
      if (!found) {
        setState("missing");
        return;
      }
      setMessages(Array.isArray(found.messages) ? found.messages : []);
      setState("ready");
    });
  }, [routeId, data.ready]);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      abortRef.current?.abort();
    };
  }, []);

  const save = useCallback(
    async (list, model) => {
      try {
        const id = await dataRef.current.saveConversation({ id: idRef.current || undefined, messages: list, model });
        if (!idRef.current) {
          idRef.current = id;
          // Put the new conversation's address in the bar without reloading the
          // screen, unless the person has already gone somewhere else.
          if (mounted.current && window.location.pathname === home) {
            window.history.replaceState(null, "", `${home}/${id}`);
          }
        }
      } catch (saveError) {
        console.error(saveError);
        setError({ message: "This conversation could not be saved. Check your connection.", code: "save" });
      }
    },
    [home]
  );

  const run = useCallback(
    async (list) => {
      const controller = new AbortController();
      abortRef.current = controller;
      setStreaming(true);
      setError(null);
      setDraft({ text: "", model: null });
      let text = "";
      let model = null;
      const finish = async (extra) => {
        const next = text ? [...list, { role: "ai", content: text, ...(model ? { model: model.label } : {}), ...extra }] : list;
        setMessages(next);
        setDraft(null);
        await save(next, dataRef.current.chosen?.chat);
      };
      try {
        const done = await streamEvents(
          "/api/chat",
          { messages: list.map(({ role, content }) => ({ role, content })), model: dataRef.current.chosen?.chat },
          {
            signal: controller.signal,
            onEvent: (event) => {
              if (event.type === "usage") dataRef.current.setUsage(event.usage);
              else if (event.type === "model") {
                model = event;
                setDraft({ text, model });
              } else if (event.type === "delta") {
                text += event.text;
                setDraft({ text, model });
              }
            },
          }
        );
        await finish(done.cut ? { stopped: true } : {});
      } catch (runError) {
        if (controller.signal.aborted) {
          // Stopped by the person: keep what was written so far.
          if (abortRef.current === controller) await finish({ stopped: true });
          return;
        }
        console.error(runError);
        if (runError.usage) dataRef.current.setUsage(runError.usage);
        if (runError.code === "limit") {
          // Nothing was sent: hand the message back to the box.
          setMessages(list.slice(0, -1));
          setDraft(null);
          setError({ code: "limit", restore: list[list.length - 1]?.content || "" });
          return;
        }
        if (text) await finish({ stopped: true });
        else {
          setMessages(list);
          setDraft(null);
        }
        setError({ message: runError.message || "Something went wrong. Please try again.", code: runError.code });
      } finally {
        if (abortRef.current === controller) {
          setStreaming(false);
          abortRef.current = null;
        }
      }
    },
    [save]
  );

  const send = useCallback(
    (text) => {
      const content = String(text || "").trim();
      if (!content || abortRef.current) return;
      const next = [...messagesRef.current, { role: "user", content }];
      setMessages(next);
      run(next);
    },
    [run]
  );

  // Asks again for an answer to the last message.
  const retry = useCallback(() => {
    if (abortRef.current) return;
    const list = messagesRef.current;
    if (!list.length || list[list.length - 1].role !== "user") {
      setError(null);
      return;
    }
    run(list);
  }, [run]);

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const signInAndRetry = useCallback(() => openSignIn(() => retry()), [openSignIn, retry]);

  return { messages, state, streaming, draft, error, setError, send, retry, stop, signInAndRetry };
}
