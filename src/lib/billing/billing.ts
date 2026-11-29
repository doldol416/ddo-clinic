// Billing and calendar rules (pure, unit-tested).
import type { DayHours } from "@/lib/queue/queue";

export type DiscountType = "none" | "senior" | "pwd" | "other";
export type PayMethod = "cash" | "gcash" | "bank" | "card";
export const METHOD_LABEL: Record<PayMethod, string> = { cash: "Cash", gcash: "GCash", bank: "Bank transfer", card: "Card" };
export const SENIOR_PWD_RATE = 0.2;

const round2 = (n: number) => Math.round(n * 100) / 100;

export function computeBill(b: {
  pf: number;
  clinicFee: number;
  others: { desc: string; amount: number }[];
  discountType: DiscountType;
  otherDiscount: number;
}): { subtotal: number; discount: number; total: number } {
  const subtotal = round2((b.pf || 0) + (b.clinicFee || 0) + b.others.reduce((s, o) => s + (Number(o.amount) || 0), 0));
  let discount = 0;
  if (b.discountType === "senior" || b.discountType === "pwd") discount = round2(subtotal * SENIOR_PWD_RATE);
  else if (b.discountType === "other") discount = round2(Math.min(Math.max(b.otherDiscount || 0, 0), subtotal));
  return { subtotal, discount, total: round2(subtotal - discount) };
}

export function billStatus(
  total: number,
  payments: { amount: number; voided: boolean }[],
): { status: "unpaid" | "partial" | "paid"; paid: number; balance: number } {
  const paid = round2(payments.filter((p) => !p.voided).reduce((s, p) => s + Number(p.amount), 0));
  const balance = round2(Math.max(0, total - paid));
  return { status: balance <= 0 ? "paid" : paid > 0 ? "partial" : "unpaid", paid, balance };
}

export function totalsByMethod(payments: { amount: number; method: PayMethod; voided: boolean }[]) {
  const t = { cash: 0, gcash: 0, bank: 0, card: 0, total: 0 };
  for (const p of payments) {
    if (p.voided) continue;
    t[p.method] = round2(t[p.method] + Number(p.amount));
    t.total = round2(t.total + Number(p.amount));
  }
  return t;
}

export function peso(n: number): string {
  return "₱" + Number(n || 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ---- Calendar ----
export const SLOT_MINUTES = 15;

export function slotTimes(day: DayHours | undefined, minutes = SLOT_MINUTES): string[] {
  if (!day?.open) return [];
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const out: string[] = [];
  for (let m = toMin(day.opens); m + minutes <= toMin(day.closes); m += minutes) {
    out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  }
  return out;
}

// SPEC: a booked patient who arrives within 15 minutes of the slot goes next at that
// slot time; arriving later means waiting as a walk-in. Returns the queue sort key.
export function bookedSortKey(apptDate: string, apptTime: string, arrivedAt: Date): number | null {
  const slot = Date.parse(`${apptDate}T${apptTime.slice(0, 5)}:00+08:00`);
  if (Number.isNaN(slot)) return null;
  return arrivedAt.getTime() <= slot + 15 * 60_000 ? slot / 1000 : null;
}

// "₱1,250.50" -> 1250.5 ; "" -> 0 ; nonsense -> NaN
export function parseMoney(s: string | number): number {
  const t = String(s ?? "").replace(/[₱,\s]/g, "");
  return t === "" ? 0 : Number(t);
}
