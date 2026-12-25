"use client";
import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useGoogleLogin } from "@react-oauth/google";
import Link from "next/link";
import { X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import Spinner from "@/components/shell/Spinner";

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path
        fill="currentColor"
        d="M21.6 12.23c0-.68-.06-1.36-.19-2.02H12v3.83h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.23c1.9-1.74 2.99-4.31 2.99-7.33ZM12 22c2.7 0 4.97-.89 6.62-2.42l-3.23-2.5c-.9.6-2.05.96-3.39.96-2.6 0-4.8-1.76-5.6-4.12H3.07v2.58A10 10 0 0 0 12 22ZM6.4 13.92a6 6 0 0 1 0-3.84V7.5H3.07a10 10 0 0 0 0 9l3.33-2.58ZM12 5.96c1.47 0 2.79.5 3.83 1.5l2.86-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.93 5.5l3.33 2.58C7.2 7.72 9.4 5.96 12 5.96Z"
      />
    </svg>
  );
}

// One dialog for the whole site. Google confirms who you are; our server
// then sets its own sign-in cookie.
export default function SignInDialog() {
  const { dialogOpen, setDialogOpen, completeSignIn } = useAuth();
  const [working, setWorking] = useState(false);

  const googleLogin = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      setWorking(true);
      try {
        const accessToken = tokenResponse?.access_token;
        const session = await fetch("/api/session", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ accessToken }),
        });
        const confirmed = session.ok ? await session.json() : null;
        if (!confirmed?.email) {
          toast("Sign-in could not be finished. Please try again.");
          return;
        }
        // Name and picture, for the account button. Sign-in works without them.
        const profile = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
          .then((response) => (response.ok ? response.json() : null))
          .catch(() => null);
        completeSignIn({ email: confirmed.email, name: profile?.name, picture: profile?.picture });
      } catch (error) {
        console.error("Sign-in did not finish", error);
        toast("Sign-in could not be finished. Please try again.");
      } finally {
        setWorking(false);
      }
    },
    onError: (errorResponse) => {
      console.error("Sign-in did not work", errorResponse);
      toast("Google sign-in did not work. Please try again.");
    },
  });

  return (
    <Dialog.Root open={dialogOpen} onOpenChange={setDialogOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="anim-fade fixed inset-0 z-modal bg-scrim" />
        <Dialog.Content className="anim-rise fixed inset-x-3 top-1/2 z-modal mx-auto max-h-[calc(100dvh-1.5rem)] max-w-md -translate-y-1/2 overflow-y-auto rounded-card border border-rule-2 bg-paper-2 p-6 shadow-card outline-none xs:p-8">
          <Dialog.Title className="greeting text-4xl text-ink">sign in to coid ai</Dialog.Title>
          <Dialog.Description className="mt-3 text-base text-ink-2">
            Your chats and the apps you build are saved to your Google account’s email, and only you can open them.
          </Dialog.Description>
          <button
            type="button"
            className="btn btn-lg btn-primary mt-6 w-full"
            aria-busy={working}
            disabled={working}
            onClick={() => googleLogin()}
          >
            {working ? <Spinner className="h-5 w-5" /> : <GoogleMark />}
            Continue with Google
          </button>
          <p className="mt-4 text-sm text-muted">
            Free to use. No card, no trial that runs out.{" "}
            <Link href="/privacy" className="underline hover:text-ink" onClick={() => setDialogOpen(false)}>
              What we do with your data
            </Link>
          </p>
          <Dialog.Close className="icon-btn absolute right-3 top-3" aria-label="Close">
            <X className="h-5 w-5" aria-hidden="true" />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
