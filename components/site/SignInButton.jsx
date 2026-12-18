"use client";
import React from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

/** Opens the sign-in dialog, then goes to the app. */
export default function SignInButton({ children, className = "btn btn-lg btn-primary", to = "/chat" }) {
  const { status, openSignIn } = useAuth();
  const router = useRouter();
  return (
    <button
      type="button"
      className={className}
      onClick={() => (status === "in" ? router.push(to) : openSignIn(() => router.push(to)))}
    >
      {children}
    </button>
  );
}
