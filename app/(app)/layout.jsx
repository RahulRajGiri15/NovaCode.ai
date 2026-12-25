"use client";
import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import ConvexData from "@/components/providers/ConvexData";
import AppShell from "@/components/shell/AppShell";
import Spinner from "@/components/shell/Spinner";
import { forgetPath, rememberPath } from "@/lib/client/returnPath.mjs";

// Everything in this folder needs a sign-in. Signed-out visitors go to the
// front page, which asks them to sign in and then brings them back here.
export default function AppLayout({ children }) {
  const { status, dataError } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (status === "in") forgetPath();
    if (status !== "out") return;
    rememberPath(window.location.pathname);
    router.replace("/");
  }, [status, router]);

  if (status !== "in") {
    return (
      <p className="flex h-dvh items-center justify-center gap-2 text-sm text-muted" role="status">
        <Spinner /> {status === "out" ? "Taking you to the front page…" : "Opening COID AI…"}
      </p>
    );
  }
  if (dataError) {
    return (
      <div role="alert" className="flex h-dvh flex-col items-center justify-center gap-4 p-4 text-center">
        <p className="text-ink">Your saved chats and projects could not be reached.</p>
        <button type="button" className="btn btn-quiet" onClick={() => window.location.reload()}>
          Reload the page
        </button>
      </div>
    );
  }
  return (
    <ConvexData>
      <AppShell>{children}</AppShell>
    </ConvexData>
  );
}
