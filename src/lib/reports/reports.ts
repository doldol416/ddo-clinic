// Report calculations (pure, unit-tested).
import { totalsByMethod, type PayMethod } from "@/lib/billing/billing";

export type CensusVisit = { patient_id: string; visit_date: string; birthdate: string; sex: string; status: string };

export function ageGroup(birthdate: string, onDate: string): string {
  const [by, bm, bd] = birthdate.split("-").map(Number);
  const [y, m, d] = onDate.split("-").map(Number);
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age -= 1;
  if (age < 18) return "0–17";
  if (age < 40) return "18–39";
  if (age < 60) return "40–59";
  return "60+";
}

const tally = (keys: string[]) => {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return m;
};

export function census(visits: CensusVisit[], seenBefore: Set<string>) {
  const patients = new Set(visits.map((v) => v.patient_id));
  const newPatients = [...patients].filter((p) => !seenBefore.has(p)).length;
  const byDay = [...tally(visits.map((v) => v.visit_date))].sort((a, b) => a[0].localeCompare(b[0]));
  const bySex = [...tally(visits.map((v) => v.sex || "Unknown"))].sort((a, b) => b[1] - a[1]);
  const groups = ["0–17", "18–39", "40–59", "60+"];
  const g = tally(visits.map((v) => ageGroup(v.birthdate, v.visit_date)));
  return {
    visits: visits.length,
    patients: patients.size,
    newPatients,
    returningPatients: patients.size - newPatients,
    byDay,
    bySex,
    byAgeGroup: groups.map((k) => [k, g.get(k) ?? 0] as [string, number]),
  };
}

export function topCounts(values: string[], n = 10): [string, number][] {
  const m = new Map<string, { label: string; count: number }>();
  for (const raw of values) {
    const key = raw.trim().toLowerCase().replace(/\s+/g, " ");
    if (!key) continue;
    const cur = m.get(key);
    if (cur) cur.count += 1;
    else m.set(key, { label: raw.trim().replace(/\s+/g, " ").replace(/^./, (c) => c.toUpperCase()), count: 1 });
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)).slice(0, n).map((x) => [x.label, x.count]);
}

export function revenue(
  bills: { professional_fee: number; clinic_fee: number; discount_amount: number; total: number; other_items: { amount: number }[] }[],
  payments: { amount: number; method: PayMethod; voided: boolean }[],
) {
  const sum = (f: (b: (typeof bills)[number]) => number) => Math.round(bills.reduce((s, b) => s + f(b), 0) * 100) / 100;
  const byMethod = totalsByMethod(payments);
  return {
    professionalFees: sum((b) => Number(b.professional_fee)),
    clinicFees: sum((b) => Number(b.clinic_fee)),
    otherItems: sum((b) => b.other_items.reduce((s, o) => s + Number(o.amount), 0)),
    discounts: sum((b) => Number(b.discount_amount)),
    billed: sum((b) => Number(b.total)),
    collected: byMethod.total,
    byMethod,
  };
}

export function queueStats(visits: { checked_in_at: string; called_at: string | null; status: string }[]) {
  const waits = visits.filter((v) => v.called_at).map((v) => (Date.parse(v.called_at!) - Date.parse(v.checked_in_at)) / 60_000);
  return {
    averageWaitMinutes: waits.length ? Math.round(waits.reduce((s, w) => s + w, 0) / waits.length) : 0,
    noShows: visits.filter((v) => v.status === "no_show").length,
    seen: waits.length,
  };
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    let s = v == null ? "" : String(v);
    // Excel would run text starting with = + - @ as a formula: make it plain text.
    if (typeof v === "string" && /^[=+\-@]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
