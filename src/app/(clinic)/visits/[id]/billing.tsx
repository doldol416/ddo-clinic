import type { QueueEntry } from "@/lib/queue/data";

// Billing (Phase 4) goes here.
export async function BillingSection({ visit }: { visit: QueueEntry }) {
  void visit;
  return null;
}
