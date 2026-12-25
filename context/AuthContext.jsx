"use client";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { readGoogleReturn, signInProblem } from "@/lib/client/googleReturn.mjs";
import { forgetLeaving, forgetOthers, rememberLeaving, rememberPath } from "@/lib/client/returnPath.mjs";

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

function storeProfile({ name, picture }) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ name: name || "", picture: picture || "" }));
  } catch {
    // Private browsing: the account's saved name is used instead.
  }
}

const askServer = (options) =>
  fetch("/api/session", { cache: "no-store", ...options })
    .then((response) => (response.ok ? response.json() : null))
    .catch(() => null);

/** Who is signed in when a page opens, finishing a sign-in that comes back from Google. */
async function openSession(answer) {
  let problem = answer?.error ? signInProblem(answer.error) : null;
  if (answer?.idToken) {
    const person = await askServer({
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ idToken: answer.idToken }),
    });
    if (person?.email) {
      storeProfile(person);
      forgetOthers(person.email);
      return { email: person.email, problem: null };
    }
    problem = signInProblem();
  }
  const session = await askServer();
  if (session?.email) forgetOthers(session.email);
  // Reloading the page that Google answered lands here, already signed in.
  return { email: session?.email || null, problem: session?.email ? null : problem };
}

export function AuthProvider({ children }) {
  // "loading" until the server has answered, then "in" or "out".
  const [status, setStatus] = useState("loading");
  const [email, setEmail] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  // True when the saved chats and projects cannot be reached.
  const [dataError, setDataError] = useState(false);
  // The person this page shows as signed in. Unlike `lastEmail` below, empty once their sign-in ended.
  const shownEmail = useRef(null);
  // True while Google's answer is being checked.
  const [finishing, setFinishing] = useState(false);
  const unsent = useRef("");
  const opening = useRef(null);
  // The last person signed in on this page, also after their sign-in ended.
  const lastEmail = useRef(null);

  useEffect(() => {
    let cancelled = false;
    if (!opening.current) {
      const answer = readGoogleReturn(window.location.hash);
      if (answer) {
        // Google's answer does not stay in the address bar. After this turn,
        // so that the router already follows the address.
        setTimeout(() => window.history.replaceState(null, "", window.location.pathname + window.location.search));
      }
      setFinishing(Boolean(answer?.idToken));
      opening.current = openSession(answer);
    }
    opening.current.then(({ email: found, problem }) => {
      if (cancelled) return;
      lastEmail.current = found;
      shownEmail.current = found;
      setEmail(found);
      setStatus(found ? "in" : "out");
      setFinishing(false);
      if (problem) {
        toast(problem);
        setDialogOpen(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // The Back button can bring this page back exactly as it was left, while
  // somebody signed in or out in between. A fresh load then shows what is true.
  useEffect(() => {
    const onPageShow = async (event) => {
      if (!event.persisted) return;
      const session = await askServer();
      if (session && (session.email || null) !== shownEmail.current) window.location.reload();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  /** Opens the sign-in box. `text` is a message to keep until the person is back. */
  const openSignIn = useCallback((text) => {
    // Opened a second time without a message: the first one is still waiting.
    if (typeof text === "string") unsent.current = text;
    setDialogOpen(true);
  }, []);

  /** Leaves for Google's page. Google sends the person back to the front page. */
  const goToGoogle = useCallback(() => {
    rememberPath(window.location.pathname);
    rememberLeaving({ email: lastEmail.current, unsent: unsent.current });
    window.location.assign("/api/session/google");
  }, []);

  const signOut = useCallback(async () => {
    await fetch("/api/session", { method: "DELETE" }).catch(() => {});
    forgetLeaving();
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
    shownEmail.current = null;
    setEmail(null);
    setStatus("out");
  }, []);

  const value = useMemo(
    () => ({ status, email, dialogOpen, setDialogOpen, finishing, openSignIn, goToGoogle, signOut, markSignedOut, dataError, setDataError }),
    [status, email, dialogOpen, finishing, openSignIn, goToGoogle, signOut, markSignedOut, dataError]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
