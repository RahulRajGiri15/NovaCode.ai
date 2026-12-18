"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { DataContext } from "@/context/DataContext";
import { useSiteConfig } from "@/lib/client/useSiteConfig";
import { titleFrom } from "@/lib/data/shape.mjs";

const STORAGE_KEY = "coid-lab";
const SAMPLE_USER = { email: "sample@example.com", name: "Sample User", picture: "" };

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return { conversations: saved?.conversations || {}, workspaces: saved?.workspaces || {} };
  } catch {
    return { conversations: {}, workspaces: {} };
  }
}

const listOf = (items) =>
  Object.values(items)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map(({ id, title, updatedAt }) => ({ id, title, updatedAt }));

// The same screens as the real site, with no account: everything is kept in
// this browser only. For trying the site on your own machine. Adding
// ?limit=chat or ?limit=build to the address shows the "limit reached" state.
export default function LabData({ children }) {
  const [store, setStore] = useState(null);
  const config = useSiteConfig(true);
  const { setUsage, limits } = config;

  useEffect(() => {
    setStore(read());
  }, []);

  useEffect(() => {
    if (!limits) return;
    const demo = new URLSearchParams(window.location.search).get("limit");
    if (!demo) return;
    const next = new Date();
    next.setUTCHours(24, 0, 0, 0);
    setUsage({
      chat: { used: demo === "chat" ? limits.chat : 4, limit: limits.chat },
      build: { used: demo === "build" ? limits.build : 1, limit: limits.build },
      resetAt: next.getTime(),
    });
  }, [limits, setUsage]);

  const update = useCallback((change) => {
    setStore((previous) => {
      const next = change(previous || read());
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Storage is full or off: the work then lasts until the tab closes.
      }
      return next;
    });
  }, []);

  const actions = useMemo(() => {
    const newId = () => `lab${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    return {
      loadConversation: async (id) => read().conversations[id] || null,
      saveConversation: async ({ id, messages, model }) => {
        const key = id || newId();
        update((s) => ({
          ...s,
          conversations: {
            ...s.conversations,
            [key]: {
              id: key,
              title: s.conversations[key]?.title || titleFrom(messages, "New chat"),
              messages,
              model: model || null,
              updatedAt: Date.now(),
            },
          },
        }));
        return key;
      },
      removeConversation: async (id) =>
        update((s) => {
          const { [id]: _gone, ...rest } = s.conversations;
          return { ...s, conversations: rest };
        }),
      createWorkspace: async (messages) => {
        const key = newId();
        update((s) => ({
          ...s,
          workspaces: {
            ...s.workspaces,
            [key]: { id: key, title: titleFrom(messages, "Untitled project"), messages, files: {}, updatedAt: Date.now() },
          },
        }));
        return key;
      },
      loadWorkspace: async (id) => read().workspaces[id] || null,
      saveWorkspace: async (id, { messages, files }) =>
        update((s) => {
          const current = s.workspaces[id];
          if (!current) return s;
          return {
            ...s,
            workspaces: {
              ...s.workspaces,
              [id]: { ...current, messages: messages ?? current.messages, files: files ?? current.files, updatedAt: Date.now() },
            },
          };
        }),
      removeWorkspace: async (id) =>
        update((s) => {
          const { [id]: _gone, ...rest } = s.workspaces;
          return { ...s, workspaces: rest };
        }),
    };
  }, [update]);

  const value = useMemo(
    () => ({
      base: "/lab",
      ready: store !== null,
      isLab: true,
      user: SAMPLE_USER,
      conversations: store ? listOf(store.conversations) : undefined,
      workspaces: store ? listOf(store.workspaces) : undefined,
      ...config,
      ...actions,
    }),
    [store, config, actions]
  );
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
