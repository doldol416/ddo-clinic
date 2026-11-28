import { expect, test } from "vitest";
import { friendlyAuthError, normalizeEmail } from "@/lib/auth/login-helpers";

test("email is trimmed and lower-cased", () =>
  expect(normalizeEmail("  Staff@DDOClinic.Test ")).toBe("staff@ddoclinic.test"));

test("wrong password message", () =>
  expect(friendlyAuthError("Invalid login credentials")).toBe("Wrong email or password."));

test("no internet message", () =>
  expect(friendlyAuthError("fetch failed")).toBe("Could not log in. Check your internet and try again."));

test("any other error gets the internet/try-again message", () =>
  expect(friendlyAuthError("something odd")).toBe("Could not log in. Check your internet and try again."));

test("empty fields message", () =>
  expect(friendlyAuthError("missing")).toBe("Please type your email and password."));
