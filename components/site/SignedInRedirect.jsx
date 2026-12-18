"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

/** Someone who is already signed in goes straight to their chats. */
export default function SignedInRedirect({ to = "/chat" }) {
  const { status } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (status === "in") router.replace(to);
  }, [status, router, to]);
  return null;
}
