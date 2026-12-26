"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { StaffView } from "@/lib/views";

const EVERY = 5000;

/**
 * Asks for fresh data every 5 seconds while the page is visible, and at once
 * when someone comes back to it. `connected` turns false when a request fails,
 * so old times are never shown as if they were current.
 */
export function useLive<T extends { now: number }>(url: string, initial: T | null) {
  const [view, setView] = useState(initial);
  const [connected, setConnected] = useState(initial !== null);
  // Bumped by every change, so a slow older answer cannot replace a newer one.
  const latest = useRef(0);

  const replace = useCallback((next: T) => {
    latest.current++;
    setView(next);
    setConnected(true);
  }, []);

  const refresh = useCallback(async () => {
    const ticket = ++latest.current;
    try {
      const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new Error(String(response.status));
      const next = (await response.json()) as T;
      if (ticket === latest.current) {
        setView(next);
        setConnected(true);
      }
    } catch {
      if (ticket === latest.current) setConnected(false);
    }
  }, [url]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const loop = async () => {
      if (!document.hidden) await refresh();
      if (!stopped) timer = setTimeout(loop, EVERY);
    };
    timer = setTimeout(loop, initial ? EVERY : 0);
    const onVisible = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
    // `initial` only decides the first delay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh]);

  return { view, connected, replace, refresh };
}

export type Result = { ok: true } | { ok: false; error: string; field?: string };

/** Sends a staff action. The answer carries the fresh queue either way. */
export async function send(url: string, body: unknown, onView: (view: StaffView) => void): Promise<Result> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const data = await response.json();
    if (data.view) onView(data.view);
    return response.ok ? { ok: true } : { ok: false, error: data.error, field: data.field };
  } catch {
    return { ok: false, error: "No connection. Check the queue before trying again." };
  }
}
