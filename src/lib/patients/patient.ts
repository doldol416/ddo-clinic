// Small, pure helpers for patient records (no database, easy to test).

export type PatientName = {
  last_name: string;
  first_name: string;
  middle_name?: string | null;
  suffix?: string | null;
};

export const SEXES = ["Male", "Female"] as const;
export const CIVIL_STATUSES = ["Single", "Married", "Widowed", "Separated", "Annulled"] as const;
export const PHILHEALTH_TYPES = [
  "Member — Employed",
  "Member — Self-earning",
  "Member — Indigent",
  "Member — Senior citizen",
  "Member — Sponsored",
  "Member — Lifetime",
  "Dependent",
  "Non-member",
] as const;

// Today's date in the clinic's time zone, as YYYY-MM-DD.
export function manilaDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(now);
}

function parts(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return { y, m, d };
}

// "36 y/o" for adults, "8 mo" under one year, "" if no birthday.
export function ageLabel(birthdate: string | null | undefined, now: Date = new Date()): string {
  if (!birthdate) return "";
  const b = parts(birthdate);
  const t = parts(manilaDate(now));
  let months = (t.y - b.y) * 12 + (t.m - b.m);
  if (t.d < b.d) months -= 1;
  if (months < 0) return "";
  return months < 12 ? `${months} mo` : `${Math.floor(months / 12)} y/o`;
}

// Whole years (for priority rules later), or null.
export function ageYears(birthdate: string | null | undefined, now: Date = new Date()): number | null {
  const label = ageLabel(birthdate, now);
  if (!label) return null;
  return label.endsWith("mo") ? 0 : parseInt(label, 10);
}

// "Dela Cruz, Juan S. Jr."
export function fullName(p: PatientName): string {
  const middle = p.middle_name?.trim() ? ` ${p.middle_name.trim()[0].toUpperCase()}.` : "";
  const suffix = p.suffix?.trim() ? ` ${p.suffix.trim()}` : "";
  return `${p.last_name.trim()}, ${p.first_name.trim()}${middle}${suffix}`;
}

// Words to search for. Only letters, numbers, dashes, dots and apostrophes
// survive, so a search can never break the database filter.
export function searchWords(q: string): string[] {
  return q
    .toLowerCase()
    .split(/[\s,]+/)
    .map((w) => w.replace(/[^\p{L}\p{N}.'-]/gu, ""))
    .filter(Boolean)
    .slice(0, 5);
}

export type PatientRequired = { last_name: string; first_name: string; sex: string; birthdate: string };

export function validatePatient(p: PatientRequired, now: Date = new Date()): Partial<Record<keyof PatientRequired, string>> {
  const errors: Partial<Record<keyof PatientRequired, string>> = {};
  if (!p.last_name?.trim()) errors.last_name = "Type the last name.";
  if (!p.first_name?.trim()) errors.first_name = "Type the first name.";
  if (!SEXES.includes(p.sex as (typeof SEXES)[number])) errors.sex = "Choose male or female.";
  if (!p.birthdate || !/^\d{4}-\d{2}-\d{2}$/.test(p.birthdate)) {
    errors.birthdate = "Enter the birthday.";
  } else {
    const today = manilaDate(now);
    if (p.birthdate > today) errors.birthdate = "The birthday can't be in the future.";
    else if (parts(today).y - parts(p.birthdate).y > 120) errors.birthdate = "Check the birth year.";
  }
  return errors;
}

// Size to shrink a photo to, keeping its shape, so the longest side is at most `max`.
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

// Is this the app's own file name for this patient? (Same rule as the database.)
const FILE_EXT = { photo: "jpg", consent: "png" } as const;
export function isPatientFilePath(path: string, patientId: string, kind: keyof typeof FILE_EXT): boolean {
  return new RegExp(`^patients/${patientId.replace(/[^0-9a-f-]/gi, "")}/${kind}-[0-9]+\\.${FILE_EXT[kind]}$`).test(path);
}
