// Records views, prints and exports of patient records (changes are recorded by
// the database itself). Never blocks the page if logging fails.
import { createClient } from "@/lib/supabase/server";

export async function logAudit(
  action: "view" | "print" | "export",
  entity: string,
  entityId: string | null,
  patientId: string | null,
  details?: string,
): Promise<void> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const userId = data?.claims?.sub;
    if (!userId) return;
    await supabase
      .from("audit_log")
      .insert({ action, entity, entity_id: entityId, patient_id: patientId, details: details ?? null, user_id: userId });
  } catch {
    // logging must never stop the clinic from working
  }
}
