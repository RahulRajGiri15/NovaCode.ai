"use client";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

// Who is signed in. The proof is a cookie only the server can read, so the
// page asks the server.
const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const PROFILE_KEY = "coid-profile";

export function readStoredProfile() {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_KEY)) || null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  // "loading" until the server has answered, then "in" or "out".
  const [status, setStatus] = useState("loading");
  const [email, setEmail] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  // True when the saved chats and projects cannot be reached.
  const [dataError, setDataError] = useState(false);
  const afterSignIn = useRef(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        if (cancelled) return;
        setEmail(data?.email || null);
        setStatus(data?.email ? "in" : "out");
      })
      .catch(() => {
        if (!cancelled) setStatus("out");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Called by the sign-in dialog once the server has set its cookie.
  const completeSignIn = useCallback((profile) => {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify({ name: profile.name || "", picture: profile.picture || "" }));
    } catch {
      // Private browsing: the profile is simply fetched again next time.
    }
    setEmail(profile.email);
    setStatus("in");
    setDialogOpen(false);
    afterSignIn.current?.();
    afterSignIn.current = null;
  }, []);

  const openSignIn = useCallback((then) => {
    afterSignIn.current = typeof then === "function" ? then : null;
    setDialogOpen(true);
  }, []);

  const signOut = useCallback(async () => {
    await fetch("/api/session", { method: "DELETE" }).catch(() => {});
    try {
      localStorage.removeItem(PROFILE_KEY);
      // The key the earlier version of the site used.
      localStorage.removeItem("user");
    } catch {
      // Nothing stored.
    }
    // A full page load drops everything the signed-in screens kept in memory.
    window.location.assign("/");
  }, []);

  // The server said the cookie is no longer good (it expired or was removed).
  const markSignedOut = useCallback(() => {
    setEmail(null);
    setStatus("out");
  }, []);

  const value = useMemo(
    () => ({ status, email, dialogOpen, setDialogOpen, openSignIn, completeSignIn, signOut, markSignedOut, dataError, setDataError }),
    [status, email, dialogOpen, openSignIn, completeSignIn, signOut, markSignedOut, dataError]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
