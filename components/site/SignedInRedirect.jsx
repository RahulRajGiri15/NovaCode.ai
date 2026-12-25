"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { returnPath, shouldAskToSignIn } from "@/lib/client/returnPath.mjs";

/**
 * Someone who is already signed in goes straight to the app. Someone who was
 * sent here from a signed-in screen is asked to sign in.
 */
export default function SignedInRedirect() {
  const { status, openSignIn } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (status === "in") router.replace(returnPath());
    else if (status === "out" && shouldAskToSignIn()) openSignIn();
  }, [status, router, openSignIn]);
  return null;
}
