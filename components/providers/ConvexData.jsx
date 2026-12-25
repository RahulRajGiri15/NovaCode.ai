"use client";
import React, { useEffect, useMemo, useRef } from "react";
import { useConvex, useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { DataContext } from "@/context/DataContext";
import { readStoredProfile, useAuth } from "@/context/AuthContext";
import { useSiteConfig } from "@/lib/client/useSiteConfig";

// An id that cannot be one of ours (a mistyped address) is "not found". Any
// other failure is shown as one, so nobody is told their work is gone.
const looksLikeId = (id) => /^[a-z0-9]{20,40}$/.test(String(id));

// The signed-in screens' data, kept in the database.
export default function ConvexData({ children }) {
  const { email, setDataError } = useAuth();
  const convex = useConvex();
  const { isAuthenticated, isLoading } = useConvexAuth();

  // The database turned the sign-in down, or never answered: say so instead
  // of showing "Opening…" for ever.
  useEffect(() => {
    if (isAuthenticated) return;
    const timer = setTimeout(() => setDataError(true), isLoading ? 25000 : 12000);
    return () => clearTimeout(timer);
  }, [isAuthenticated, isLoading, setDataError]);
  const skip = isAuthenticated ? {} : "skip";
  const profile = useQuery(api.users.current, skip);
  const conversations = useQuery(api.conversations.list, skip);
  const workspaces = useQuery(api.workspace.list, skip);
  const ensure = useMutation(api.users.ensure);
  const config = useSiteConfig(Boolean(email));

  // Make sure the account exists, once per visit.
  const ensured = useRef(false);
  useEffect(() => {
    if (!isAuthenticated || ensured.current) return;
    ensured.current = true;
    const stored = readStoredProfile();
    ensure({ ...(stored?.name ? { name: stored.name } : {}), ...(stored?.picture ? { picture: stored.picture } : {}) }).catch(
      (error) => {
        ensured.current = false;
        console.error("Could not set up the account", error);
      }
    );
  }, [isAuthenticated, ensure]);

  const user = useMemo(() => {
    if (profile) return profile;
    if (!email) return null;
    const stored = typeof window === "undefined" ? null : readStoredProfile();
    return { email, name: stored?.name || email.split("@")[0], picture: stored?.picture || "" };
  }, [profile, email]);

  const actions = useMemo(
    () => ({
      loadConversation: async (id) => (looksLikeId(id) ? convex.query(api.conversations.get, { id }) : null),
      saveConversation: ({ id, messages, model }) =>
        convex.mutation(api.conversations.save, { ...(id ? { id } : {}), messages, ...(model ? { model } : {}) }),
      removeConversation: (id) => convex.mutation(api.conversations.remove, { id }),
      createWorkspace: (messages) => convex.mutation(api.workspace.create, { messages }),
      loadWorkspace: async (id) => (looksLikeId(id) ? convex.query(api.workspace.get, { id }) : null),
      saveWorkspace: (id, { messages, files }) => convex.mutation(api.workspace.save, { id, messages, files }),
      removeWorkspace: (id) => convex.mutation(api.workspace.remove, { id }),
    }),
    [convex]
  );

  const value = useMemo(
    () => ({ base: "", ready: isAuthenticated, user, conversations, workspaces, ...config, ...actions }),
    [isAuthenticated, user, conversations, workspaces, config, actions]
  );
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
