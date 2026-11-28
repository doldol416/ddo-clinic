"use client";

import { useEffect } from "react";

// Registers /sw.js so the app can be installed. Production builds only.
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Installing is optional; the app still works without it.
    });
  }, []);
  return null;
}
