import type { QueueEntry } from "@/lib/queue/data";

// Doctor-only consult (Phase 3) and billing (Phase 4) attach here.
export function VisitClinicalSections({ visit, isClinician }: { visit: QueueEntry; isClinician: boolean }) {
  void visit;
  if (!isClinician) return null;
  return null;
}
