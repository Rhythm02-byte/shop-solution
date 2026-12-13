"use client";

import { useEffect, useRef } from "react";

/** Calls `refetch` when the tab becomes visible again (for example after the Outbox tab). */
export function useRefetchOnVisible(refetch: () => void, enabled = true) {
  const latest = useRef(refetch);
  useEffect(() => {
    latest.current = refetch;
  });
  useEffect(() => {
    if (!enabled) return;
    const onChange = () => {
      if (document.visibilityState === "visible") latest.current();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [enabled]);
}
