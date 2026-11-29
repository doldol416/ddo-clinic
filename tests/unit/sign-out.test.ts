// Log out must clear this device's login even when the internet is down,
// so the next person at a shared clinic device is not logged in as you.
import { expect, test, vi } from "vitest";

const signOutMock = vi.fn().mockResolvedValue({ error: null });
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signOut: signOutMock } }),
}));
const cookieDelete = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => ({ delete: cookieDelete }) }));
const redirectMock = vi.fn();
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirectMock(to) }));

test("log out clears the login on this device first (local scope) and goes to /login", async () => {
  const { signOut } = await import("@/app/login/actions");
  await signOut();
  expect(signOutMock).toHaveBeenCalledWith({ scope: "local" });
  expect(redirectMock).toHaveBeenCalledWith("/login");
});

test("log out forgets the cover doctor picked on this device", async () => {
  const { signOut } = await import("@/app/login/actions");
  await signOut();
  expect(cookieDelete).toHaveBeenCalledWith("ddo_cover_doctor");
});
