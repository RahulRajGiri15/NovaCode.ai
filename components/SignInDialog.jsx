"use client";
import React, { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import Link from "next/link";
import { X } from "lucide-react";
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

// One dialog for the whole site. The button leaves for Google's own page; when
// Google sends the person back, the dialog shows that the sign-in is finishing.
export default function SignInDialog() {
  const { dialogOpen, setDialogOpen, finishing, goToGoogle } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const working = leaving || finishing;

  // The Back button can bring this page back exactly as it was left.
  useEffect(() => {
    const onPageShow = (event) => {
      if (event.persisted) setLeaving(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  return (
    <Dialog.Root
      open={dialogOpen || finishing}
      onOpenChange={(open) => {
        setDialogOpen(open);
        if (!open) setLeaving(false);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="anim-fade fixed inset-0 z-modal bg-scrim" />
        <Dialog.Content className="anim-rise fixed inset-x-3 top-1/2 z-modal mx-auto max-h-[calc(100dvh-1.5rem)] max-w-md -translate-y-1/2 overflow-y-auto rounded-card border border-rule-2 bg-paper-2 p-6 shadow-card outline-none xs:p-8">
          <Dialog.Title className="greeting text-4xl text-ink">
            {finishing ? "signing you in" : "sign in to coid ai"}
          </Dialog.Title>
          <Dialog.Description className="mt-3 text-base text-ink-2">
            Your chats and the apps you build are saved to your Google account’s email, and only you can open them.
          </Dialog.Description>
          <button
            type="button"
            className="btn btn-lg btn-primary mt-6 w-full"
            aria-busy={working}
            disabled={working}
            onClick={() => {
              setLeaving(true);
              goToGoogle();
            }}
          >
            {working ? <Spinner className="h-5 w-5" /> : <GoogleMark />}
            {finishing ? "One moment…" : "Continue with Google"}
          </button>
          <p className="mt-4 text-sm text-muted">
            Free to use. No card, no trial that runs out.{" "}
            <Link href="/privacy" className="underline hover:text-ink" onClick={() => setDialogOpen(false)}>
              What we do with your data
            </Link>
          </p>
          {!finishing && (
            <Dialog.Close className="icon-btn absolute right-3 top-3" aria-label="Close">
              <X className="h-5 w-5" aria-hidden="true" />
            </Dialog.Close>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
