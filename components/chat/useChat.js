"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { openQuestion } from "@/lib/client/returnPath.mjs";
import { retryList } from "@/lib/client/retry.mjs";
import { streamEvents } from "@/lib/client/stream.mjs";

/** Pressing "New chat" on an unsaved chat leaves the address as it is, so the screen is told. */
export const NEW_CHAT_EVENT = "coid:new-chat";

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
  // "loading" | "ready" | "missing" | "error"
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
  // Goes up each time another conversation takes the screen.
  const opened = useRef(0);
  const clear = useCallback((id) => {
    opened.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    idRef.current = id;
    setMessages([]);
    setDraft(null);
    setError(null);
    setStreaming(false);
  }, []);
  useEffect(() => {
    if (shown.current !== routeId) {
      shown.current = routeId;
      // The address changed because this screen just saved a new conversation.
      if (routeId && routeId === idRef.current) return;
      clear(routeId);
      loadPending.current = Boolean(routeId);
      setState(routeId ? "loading" : "ready");
    }
    if (!loadPending.current || !data.ready) return;
    loadPending.current = false;
    dataRef.current
      .loadConversation(routeId)
      .then((found) => {
        if (shown.current !== routeId) return;
        if (!found) {
          setState("missing");
          return;
        }
        setMessages(Array.isArray(found.messages) ? found.messages : []);
        setState("ready");
      })
      .catch((loadError) => {
        console.error(loadError);
        if (shown.current === routeId) setState("error");
      });
  }, [routeId, data.ready, clear]);

  useEffect(() => {
    const startNew = () => {
      if (window.location.pathname === home) clear(null);
    };
    window.addEventListener(NEW_CHAT_EVENT, startNew);
    return () => window.removeEventListener(NEW_CHAT_EVENT, startNew);
  }, [home, clear]);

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
      const conversation = opened.current;
      try {
        const id = await dataRef.current.saveConversation({ id: idRef.current || undefined, messages: list, model });
        if (conversation === opened.current && !idRef.current) {
          idRef.current = id;
          // Put the new conversation's address in the bar without reloading the
          // screen, unless the person has already gone somewhere else.
          if (mounted.current && window.location.pathname === home) {
            window.history.replaceState(null, "", `${home}/${id}`);
          }
        }
      } catch (saveError) {
        console.error(saveError);
        if (conversation !== opened.current) return;
        setError({
          message: saveError?.data?.message || "This conversation could not be saved. Check your connection.",
          code: "save",
        });
      }
    },
    [home]
  );

  // `previous` is what to show again if a second try brings nothing at all.
  const run = useCallback(
    async (list, previous = list) => {
      const conversation = opened.current;
      const controller = new AbortController();
      abortRef.current = controller;
      setStreaming(true);
      setError(null);
      setDraft({ text: "", model: null });
      let text = "";
      let model = null;
      const finish = async (extra) => {
        const next = text ? [...list, { role: "ai", content: text, ...(model ? { model: model.label } : {}), ...extra }] : previous;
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
          // Nothing was sent: hand a new message back to the box.
          const isNew = previous === list;
          setMessages(isNew ? list.slice(0, -1) : previous);
          setDraft(null);
          setError({ code: "limit", restore: isNew ? list[list.length - 1]?.content || "" : "" });
          return;
        }
        if (text) await finish({ stopped: true });
        else {
          setMessages(previous);
          setDraft(null);
        }
        // Another conversation took the screen while this one was being saved.
        if (conversation !== opened.current) return;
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
    const previous = messagesRef.current;
    const list = retryList(previous);
    if (!list) {
      setError(null);
      return;
    }
    setMessages(list);
    run(list, previous);
  }, [run]);

  const stop = useCallback(() => abortRef.current?.abort(), []);

  // The question goes along, so it can be sent after signing in.
  const signIn = useCallback(() => openSignIn(openQuestion(messagesRef.current)), [openSignIn]);

  return { messages, state, streaming, draft, error, send, retry, stop, signIn };
}
