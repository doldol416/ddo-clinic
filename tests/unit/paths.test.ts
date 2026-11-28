import { expect, test } from "vitest";
import { isPublicPath } from "@/lib/auth/paths";

test.each(["/login", "/manifest.webmanifest", "/sw.js", "/icons/icon-192.png", "/logo.png"])(
  "%s is public",
  (p) => expect(isPublicPath(p)).toBe(true),
);

test.each(["/", "/admin", "/login-something", "/admin/users", "/icons", "/logo.png.bak"])(
  "%s needs login",
  (p) => expect(isPublicPath(p)).toBe(false),
);
