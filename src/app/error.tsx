"use client"; // Error screens must run in the browser

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

// Friendly screen shown instead of a crash (for example, no internet).
export default function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 p-6">
      <h1 className="text-3xl font-bold">Something went wrong</h1>
      <p role="alert">Check your internet connection, then try again.</p>
      <Button size="lg" className="w-full" onClick={() => retry()}>
        Try again
      </Button>
    </main>
  );
}
