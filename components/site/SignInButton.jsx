"use client";
import React from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { returnPath } from "@/lib/client/returnPath.mjs";

/** Opens the sign-in dialog, or the app for someone already signed in. */
export default function SignInButton({ children, className = "btn btn-lg btn-primary", signedInLabel }) {
  const { status, openSignIn } = useAuth();
  const router = useRouter();
  return (
    <button type="button" className={className} onClick={() => (status === "in" ? router.push(returnPath()) : openSignIn())}>
      {status === "in" && signedInLabel ? signedInLabel : children}
    </button>
  );
}
