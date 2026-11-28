// Small helpers for the login screen.

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

// Turns technical login errors into plain English for staff.
export function friendlyAuthError(message: string): string {
  if (message === "Invalid login credentials") return "Wrong email or password.";
  if (message === "missing") return "Please type your email and password.";
  return "Could not log in. Check your internet and try again.";
}
