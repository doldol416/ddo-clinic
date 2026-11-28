import { expect, test } from "vitest";
import { canOpenAdminPage, roleLabel } from "@/lib/auth/roles";

test("role labels", () => {
  expect(roleLabel("admin")).toBe("Admin (Doctor)");
  expect(roleLabel("doctor")).toBe("Doctor");
  expect(roleLabel("staff")).toBe("Staff");
  expect(roleLabel(null)).toBe("No role yet");
});

test("only admin opens the admin page", () => {
  expect(canOpenAdminPage("admin")).toBe(true);
  expect(canOpenAdminPage("doctor")).toBe(false);
  expect(canOpenAdminPage("staff")).toBe(false);
  expect(canOpenAdminPage(null)).toBe(false);
});
