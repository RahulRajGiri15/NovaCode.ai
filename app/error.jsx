"use client";
import React, { useEffect } from "react";

/** Shown in place of a screen that crashed. */
export default function ErrorScreen({ error }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main role="alert" className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-paper p-4 text-center">
      <h1 className="greeting text-4xl text-ink">something went wrong</h1>
      <p className="max-w-sm text-ink-2">This screen could not be shown. Everything you saved is still there.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          Reload the page
        </button>
        <a href="/" className="btn btn-quiet">
          Go to the front page
        </a>
      </div>
    </main>
  );
}
