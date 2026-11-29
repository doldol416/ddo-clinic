"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// Keeps the screen up to date: refreshes when any visit changes (live), and
// every 30 seconds anyway (so "no-show after 30 minutes" appears on time).
export function LiveRefresh({ table = "visits" }: { table?: string }) {
  const router = useRouter();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        router.refresh();
      }, 400);
    };
    const supabase = createClient();
    const channel = supabase
      .channel(`live-${table}`)
      .on("postgres_changes", { event: "*", schema: "public", table }, refresh)
      .subscribe();
    const every = setInterval(refresh, 30_000);
    return () => {
      clearInterval(every);
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [router, table]);
  return null;
}
