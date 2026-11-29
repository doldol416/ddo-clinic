"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { signOut } from "@/app/login/actions";

const IDLE_MS = 10 * 60 * 1000; // SPEC: auto-lock after 10 minutes idle
const KEY = "ddo-last-active";

// Logs out after 10 minutes without use (shared clinic devices), and shows a
// banner while the device is offline.
export function IdleLock() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const touch = () => localStorage.setItem(KEY, String(Date.now()));
    touch();
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const check = () => {
      const last = Number(localStorage.getItem(KEY) || Date.now());
      if (Date.now() - last >= IDLE_MS) {
        localStorage.removeItem(KEY);
        sessionStorage.clear();
        signOut().catch(() => window.location.assign(new URL("/login", window.location.origin)));
      }
    };
    const timer = setInterval(check, 30_000);
    const onVisible = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVisible);

    const net = () => setOffline(!navigator.onLine);
    net();
    window.addEventListener("online", net);
    window.addEventListener("offline", net);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch));
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", net);
      window.removeEventListener("offline", net);
    };
  }, []);

  if (!offline) return null;
  return (
    <div role="status" className="sticky top-0 z-50 flex items-center justify-center gap-2 bg-amber-500 p-2 text-center font-semibold text-black">
      <WifiOff className="size-5" aria-hidden /> Offline — changes can’t be saved until the internet is back. Use the backup phone hotspot if needed.
    </div>
  );
}
