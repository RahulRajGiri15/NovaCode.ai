"use client";
import { useCallback, useEffect, useMemo, useState } from "react";

const CHOICE_KEY = "coid-models";
const AUTO = "auto";

function readChoice() {
  try {
    const saved = JSON.parse(localStorage.getItem(CHOICE_KEY));
    return { chat: saved?.chat || AUTO, code: saved?.code || AUTO };
  } catch {
    return { chat: AUTO, code: AUTO };
  }
}

/**
 * What the server offers (models per mode, the daily allowance, today's use)
 * and which model the person picked in each mode. `enabled` waits for
 * sign-in, so the use that comes back is theirs.
 */
export function useSiteConfig(enabled = true) {
  const [models, setModels] = useState({ chat: [], code: [] });
  const [limits, setLimits] = useState(null);
  const [usage, setUsage] = useState(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState({ chat: AUTO, code: AUTO });
  const [round, setRound] = useState(0);

  useEffect(() => {
    setChosen(readChoice());
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetch("/api/config", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        if (cancelled || !data) return;
        setFailed(false);
        setModels({ chat: data.models?.chat || [], code: data.models?.code || [] });
        setLimits(data.limits || null);
        if (data.usage) setUsage(data.usage);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, round]);

  // The allowance is full again at midnight UTC: ask the server for the new count.
  const resetAt = usage?.resetAt;
  useEffect(() => {
    if (!enabled || !resetAt) return;
    const check = () => {
      if (!document.hidden && Date.now() >= resetAt) setRound((n) => n + 1);
    };
    const timer = setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [enabled, resetAt]);

  const choose = useCallback((mode, id) => {
    setChosen((previous) => {
      const next = { ...previous, [mode]: id || AUTO };
      try {
        localStorage.setItem(CHOICE_KEY, JSON.stringify(next));
      } catch {
        // The choice then lasts for this visit only.
      }
      return next;
    });
  }, []);

  // A saved choice the server no longer offers falls back to "auto".
  const valid = useMemo(() => {
    const pick = (mode) => (models[mode].some((model) => model.id === chosen[mode]) ? chosen[mode] : AUTO);
    return { chat: pick("chat"), code: pick("code") };
  }, [models, chosen]);

  return { models, limits, usage, setUsage, chosen: valid, choose, configFailed: failed };
}
