import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/session";

// The "doorman": runs before every page (see src/lib/supabase/session.ts).
export function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
