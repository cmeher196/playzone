"use client";

import { useEffect } from "react";

/** Registers the service worker (production only, so development never serves stale files). */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      /* installing the app is optional; the site works without it */
    });
  }, []);
  return null;
}
