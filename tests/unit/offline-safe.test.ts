import { expect, test, vi } from "vitest";
import { withOfflineFallback } from "@/lib/auth/offline-safe";

const OFFLINE = "Could not log in. Check your internet and try again.";

test("a failed network call becomes the friendly message, not a crash", async () => {
  const action = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
  const safe = withOfflineFallback(action, OFFLINE);
  await expect(safe({ error: null }, new FormData())).resolves.toEqual({ error: OFFLINE });
});

test("a normal result passes straight through", async () => {
  const safe = withOfflineFallback(async () => ({ error: "Wrong email or password." }), OFFLINE);
  await expect(safe({ error: null }, new FormData())).resolves.toEqual({ error: "Wrong email or password." });
});

test("a Next.js redirect is not swallowed", async () => {
  const redirect = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/;307;" });
  const safe = withOfflineFallback(vi.fn().mockRejectedValue(redirect), OFFLINE);
  await expect(safe({ error: null }, new FormData())).rejects.toBe(redirect);
});
