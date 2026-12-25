"use client";
import React from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { returnPath } from "@/lib/client/returnPath.mjs";

/** Opens the sign-in dialog, then goes to the app. */
export default function SignInButton({ children, className = "btn btn-lg btn-primary", signedInLabel }) {
  const { status, openSignIn } = useAuth();
  const router = useRouter();
  const open = () => router.push(returnPath());
  return (
    <button type="button" className={className} onClick={() => (status === "in" ? open() : openSignIn(open))}>
      {status === "in" && signedInLabel ? signedInLabel : children}
    </button>
  );
}
