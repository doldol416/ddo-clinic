// Reading patient records on the server. Every call runs per request and
// goes through the database security rules (RLS) of the signed-in user.
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ageLabel, fullName, searchWords } from "./patient";

export type Patient = {
  id: string;
  patient_no: string;
  last_name: string;
  first_name: string;
  middle_name: string | null;
  suffix: string | null;
  sex: "Male" | "Female";
  birthdate: string;
  civil_status: string | null;
  occupation: string | null;
  address: string | null;
  contact_number: string | null;
  emergency_name: string | null;
  emergency_relationship: string | null;
  emergency_contact: string | null;
  philhealth_no: string | null;
  philhealth_type: string | null;
  allergies: string | null;
  photo_path: string | null;
  consent_status: "missing" | "signed" | "declined";
  consent_signer_name: string | null;
  consent_signer_relationship: string | null;
  consent_signature_path: string | null;
  consent_notice_version: string | null;
  consent_at: string | null;
  created_at: string;
  updated_at: string;
};

export const BUCKET = "patient-files";
const LINK_SECONDS = 5 * 60; // photo links work for 5 minutes only

export async function listPatients(query: string, limit = 50): Promise<Patient[]> {
  await connection();
  const supabase = await createClient();
  let q = supabase.from("patients").select("*").order("updated_at", { ascending: false }).limit(limit);
  for (const word of searchWords(query)) q = q.ilike("search_text", `%${word}%`);
  const { data, error } = await q;
  if (error) throw new Error("Could not load patients.");
  return (data ?? []) as Patient[];
}

export async function getPatient(id: string): Promise<Patient | null> {
  await connection();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("patients").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load this patient.");
  return data as Patient | null;
}

// Short-lived links for private files; missing paths map to null.
export async function signedUrls(paths: (string | null)[]): Promise<Record<string, string>> {
  const wanted = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (wanted.length === 0) return {};
  const supabase = await createClient();
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(wanted, LINK_SECONDS);
  const out: Record<string, string> = {};
  for (const row of data ?? []) if (row.path && row.signedUrl) out[row.path] = row.signedUrl;
  return out;
}

// What the patient list shows for each patient (names and ages worked out on the server).
export type PatientRow = {
  id: string;
  patient_no: string;
  name: string;
  ageSex: string;
  contact: string | null;
  address: string | null;
  consent_status: Patient["consent_status"];
  photoUrl: string | null;
};

export async function patientRows(query: string): Promise<PatientRow[]> {
  const patients = await listPatients(query);
  const photos = await signedUrls(patients.map((p) => p.photo_path));
  return patients.map((p) => ({
    id: p.id,
    patient_no: p.patient_no,
    name: fullName(p),
    ageSex: [ageLabel(p.birthdate), p.sex].filter(Boolean).join(" · "),
    contact: p.contact_number,
    address: p.address,
    consent_status: p.consent_status,
    photoUrl: p.photo_path ? (photos[p.photo_path] ?? null) : null,
  }));
}
