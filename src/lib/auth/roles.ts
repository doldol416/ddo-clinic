// The three roles. The database (profiles table + RLS) is the real lock;
// these helpers only decide what to show on screen.
export type Role = "admin" | "doctor" | "staff";

const LABELS: Record<Role, string> = {
  admin: "Admin (Doctor)",
  doctor: "Doctor",
  staff: "Staff",
};

export function roleLabel(role: Role | null): string {
  return role ? LABELS[role] : "No role yet";
}

export function canOpenAdminPage(role: Role | null): boolean {
  return role === "admin";
}
