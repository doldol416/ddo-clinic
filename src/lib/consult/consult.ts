// Consult helpers (pure, unit-tested) and the shapes of consult documents.

export type Diagnosis = { code: string; name: string };

export type RxItem = { generic: string; brand: string; strength: string; form: string; quantity: string; sig: string };
export type RxContent = { items: RxItem[]; notes: string; follow_up_date: string | null };

export type RequestContent = {
  tests: string[];
  others: string;
  clinical_impression: string;
  fasting: string;
};

export type ReferralContent = {
  to_name: string; // hospital / ER, or Dr. ___
  to_specialty: string;
  reason: string;
  history: string;
  vitals: string;
  pe_findings: string;
  working_dx: string;
  meds_given: string;
  urgency: string; // hospital referral
  question: string; // specialist referral
};

export type CertificateContent = {
  date_seen: string;
  diagnosis: string;
  recommendation: string;
  rest_days: string;
  purpose: string;
};

export type DocKind = "rx" | "request" | "referral_hospital" | "referral_specialist" | "certificate";

export const DOC_TITLE: Record<DocKind, string> = {
  rx: "Prescription",
  request: "Laboratory / imaging request",
  referral_hospital: "Referral for admission",
  referral_specialist: "Referral to a specialist",
  certificate: "Medical certificate",
};

// SPEC: common-test checklist on the request form.
export const COMMON_TESTS = [
  "CBC with platelet count",
  "Urinalysis",
  "Fecalysis",
  "FBS",
  "HbA1c",
  "Lipid profile",
  "Creatinine",
  "BUN",
  "Uric acid",
  "SGPT (ALT)",
  "SGOT (AST)",
  "Sodium / Potassium",
  "TSH",
  "FT4",
  "HBsAg",
  "Dengue NS1 / IgG-IgM",
  "Chest X-ray PA",
  "12-lead ECG",
  "Ultrasound — whole abdomen",
  "2D echo",
];

export function rxLine(i: RxItem): { title: string; quantity: string; sig: string } {
  const brand = i.brand?.trim() ? ` (${i.brand.trim()})` : "";
  const title = [`${i.generic.trim()}${brand}`, i.strength?.trim(), i.form?.trim()].filter(Boolean).join(" ");
  return {
    title,
    quantity: i.quantity?.trim() ? `#${i.quantity.trim().replace(/^#/, "")}` : "",
    sig: i.sig?.trim() ? `Sig: ${i.sig.trim()}` : "",
  };
}

export function doctorLine(fullName: string): string {
  const name = fullName.trim().replace(/,?\s*M\.?D\.?$/i, "");
  return `${name.toUpperCase()}, MD`;
}

export function isIcdCode(code: string): boolean {
  return /^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$/.test(code);
}

export function searchIcd<T extends Diagnosis>(list: T[], q: string): T[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter((d) => {
    const code = d.code.toLowerCase();
    const name = d.name.toLowerCase();
    return words.every((w) => code.startsWith(w) || name.includes(w));
  });
}
