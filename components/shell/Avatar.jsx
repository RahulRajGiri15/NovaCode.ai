"use client";
import React, { useState } from "react";

// The person's Google picture, or their initial when there is none.
export default function Avatar({ user, size = 32 }) {
  const [broken, setBroken] = useState(false);
  const initial = (user?.name || user?.email || "?").trim().charAt(0).toUpperCase();
  const style = { width: size, height: size };
  if (user?.picture && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.picture}
        alt=""
        width={size}
        height={size}
        style={style}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className="shrink-0 rounded-pill object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      style={style}
      className="inline-flex shrink-0 items-center justify-center rounded-pill bg-rule-2 text-sm font-medium text-ink"
    >
      {initial}
    </span>
  );
}
