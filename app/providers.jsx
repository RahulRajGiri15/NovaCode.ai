"use client";
import React, { useCallback, useMemo, useRef } from "react";
import { ConvexProviderWithAuth, ConvexReactClient } from "convex/react";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import SignInDialog from "@/components/SignInDialog";
import { Cookies } from "@/components/site/CookieBar";

const convex = new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL);

// Tells the database client who is signed in, and fetches the short-lived
// token the database accepts whenever it needs a fresh one.
function useDatabaseAuth() {
  const { status, markSignedOut, setDataError } = useAuth();
  const cached = useRef({ token: null, until: 0 });

  const fetchAccessToken = useCallback(
    async ({ forceRefreshToken }) => {
      const now = Date.now();
      if (!forceRefreshToken && cached.current.token && cached.current.until > now) return cached.current.token;
      // A token that is still good covers a short network hiccup.
      const spare = cached.current.token && cached.current.until + 240_000 > now ? cached.current.token : null;
      try {
        // One failed try must not close the whole app: a laptop that just woke
        // up is often offline for a moment.
        let response;
        for (let tries = 0; ; tries += 1) {
          response = await fetch("/api/convex-token", { cache: "no-store" }).catch(() => null);
          if ((response && response.status < 500) || tries >= 2) break;
          await new Promise((resolve) => setTimeout(resolve, 1200));
        }
        if (!response) throw new Error("offline");
        if (response.status === 401) {
          cached.current = { token: null, until: 0 };
          markSignedOut();
          return null;
        }
        const data = await response.json();
        if (!data?.token) {
          if (!spare) setDataError(true);
          return spare;
        }
        setDataError(false);
        // Refresh a few minutes before it runs out.
        cached.current = { token: data.token, until: now + Math.max(60, (data.expiresIn || 3600) - 300) * 1000 };
        return data.token;
      } catch {
        if (!spare) setDataError(true);
        return spare;
      }
    },
    [markSignedOut, setDataError]
  );

  return useMemo(
    () => ({ isLoading: status === "loading", isAuthenticated: status === "in", fetchAccessToken }),
    [status, fetchAccessToken]
  );
}

export default function Providers({ children }) {
  return (
    <GoogleOAuthProvider clientId={process.env.NEXT_PUBLIC_GOOGLE_AUTH_CLIENT_ID_KEY}>
      <AuthProvider>
        <ConvexProviderWithAuth client={convex} useAuth={useDatabaseAuth}>
          {children}
          <Cookies />
          <SignInDialog />
          <Toaster
            theme="dark"
            position="top-center"
            toastOptions={{
              unstyled: true,
              classNames: {
                toast: "well flex items-center gap-3 px-4 py-3 text-sm text-ink shadow-card w-full",
                actionButton: "btn btn-quiet",
              },
            }}
          />
        </ConvexProviderWithAuth>
      </AuthProvider>
    </GoogleOAuthProvider>
  );
}
