"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { ageLabel, fullName, isPatientFilePath, validatePatient } from "@/lib/patients/patient";
import { PRIVACY_NOTICE_VERSION } from "@/lib/patients/privacy-notice";
import { patientRows, type PatientRow } from "@/lib/patients/data";

export type PatientInput = {
  id: string;
  last_name: string;
  first_name: string;
  middle_name: string;
  suffix: string;
  sex: string;
  birthdate: string;
  civil_status: string;
  occupation: string;
  address: string;
  contact_number: string;
  emergency_name: string;
  emergency_relationship: string;
  emergency_contact: string;
  philhealth_no: string;
  philhealth_type: string;
  allergies: string;
  photo_path: string | null;
  // Consent is only sent when it changed on this screen.
  consent?: {
    status: "missing" | "signed" | "declined";
    signer_name: string;
    signer_relationship: string;
    signature_path: string | null;
  };
};

export type SaveResult = { ok: true; id: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

export type SamePerson = { id: string; patient_no: string; name: string; age: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const blank = (s: string | null | undefined) => (s?.trim() ? s.trim() : null);

// Patients with the same last name, first name and birthday (possible duplicate chart).
export async function findSamePerson(input: {
  last_name: string;
  first_name: string;
  birthdate: string;
  excludeId?: string;
}): Promise<SamePerson[]> {
  if (!input.last_name.trim() || !input.first_name.trim() || !input.birthdate) return [];
  const supabase = await createClient();
  let q = supabase
    .from("patients")
    .select("id, patient_no, last_name, first_name, middle_name, suffix, birthdate")
    .ilike("last_name", input.last_name.trim().replace(/[%_]/g, ""))
    .ilike("first_name", input.first_name.trim().replace(/[%_]/g, ""))
    .eq("birthdate", input.birthdate)
    .limit(5);
  if (input.excludeId && UUID.test(input.excludeId)) q = q.neq("id", input.excludeId);
  const { data } = await q;
  return (data ?? []).map((p) => ({
    id: p.id,
    patient_no: p.patient_no,
    name: fullName(p),
    age: ageLabel(p.birthdate),
  }));
}

export async function savePatient(input: PatientInput, isNew: boolean): Promise<SaveResult> {
  if (!UUID.test(input.id)) return { ok: false, error: "Something went wrong. Please reload the page." };
  const fieldErrors = validatePatient(input);
  if (Object.keys(fieldErrors).length) {
    return { ok: false, error: "Please check the highlighted fields.", fieldErrors };
  }
  // Files must be this patient's own, named the way the app names them.
  const badPath =
    (input.photo_path && !isPatientFilePath(input.photo_path, input.id, "photo")) ||
    (input.consent?.signature_path && !isPatientFilePath(input.consent.signature_path, input.id, "consent"));
  if (badPath) return { ok: false, error: "Something went wrong with the photo. Please try again." };

  const row: Record<string, unknown> = {
    last_name: input.last_name.trim(),
    first_name: input.first_name.trim(),
    middle_name: blank(input.middle_name),
    suffix: blank(input.suffix),
    sex: input.sex,
    birthdate: input.birthdate,
    civil_status: blank(input.civil_status),
    occupation: blank(input.occupation),
    address: blank(input.address),
    contact_number: blank(input.contact_number),
    emergency_name: blank(input.emergency_name),
    emergency_relationship: blank(input.emergency_relationship),
    emergency_contact: blank(input.emergency_contact),
    philhealth_no: blank(input.philhealth_no),
    philhealth_type: blank(input.philhealth_type),
    allergies: blank(input.allergies),
    photo_path: input.photo_path,
  };

  if (input.consent) {
    const c = input.consent;
    if (c.status === "signed" && !c.signature_path) {
      return { ok: false, error: "Please have the patient sign in the box, or choose “Sign later”." };
    }
    const self = c.signer_relationship === "Self";
    row.consent_status = c.status;
    row.consent_signature_path = c.status === "signed" ? c.signature_path : null;
    row.consent_signer_relationship = c.status === "signed" ? c.signer_relationship : null;
    row.consent_signer_name =
      c.status === "signed" ? (self ? fullName(input) : blank(c.signer_name)) : null;
    row.consent_notice_version = c.status === "missing" ? null : PRIVACY_NOTICE_VERSION;
    if (c.status === "signed" && !self && !row.consent_signer_name) {
      return { ok: false, error: "Type the name of the person signing for the patient." };
    }
  }

  const supabase = await createClient();
  const { data, error } = isNew
    ? await supabase.from("patients").insert({ id: input.id, ...row }).select("id")
    : await supabase.from("patients").update(row).eq("id", input.id).select("id");

  if (error) {
    // Pressed Register again after the first save went through but the reply was lost:
    // the patient already exists, so this is a success, not a failure.
    if (isNew && error.code === "23505" && error.message.includes("patients_pkey")) {
      return { ok: true, id: input.id };
    }
    // A rule in the database said no (e.g. birthday in the future): show its message.
    if (error.code === "23514" || error.code === "P0001") {
      return { ok: false, error: error.message.endsWith(".") ? error.message : "Please check the details and try again." };
    }
    console.error("savePatient failed:", error.code, error.message);
    return { ok: false, error: "Could not save. Check your internet and try again." };
  }
  if (!data || data.length === 0) {
    return { ok: false, error: "This patient could not be found. Please go back to the patient list." };
  }
  revalidatePath("/patients");
  return { ok: true, id: input.id };
}

// Search runs here (not in the page address), so patient names never end up in
// browser history or server address logs.
export async function searchPatients(query: string): Promise<PatientRow[] | null> {
  try {
    return await patientRows(String(query ?? "").slice(0, 100));
  } catch {
    return null;
  }
}
