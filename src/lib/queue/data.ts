// Reading visits, today's queue and clinic settings on the server (RLS applies).
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ageLabel, fullName, manilaDate } from "@/lib/patients/patient";
import { signedUrls } from "@/lib/patients/data";
import type { DayHours, QueueVisit, VisitStatus } from "./queue";

export type ClinicSettings = {
  clinic_name: string;
  address: string;
  contact_number: string | null;
  hours: DayHours[];
  walkin_cutoff_minutes: number;
  max_patients_per_day: number | null;
  default_clinic_fee: number;
  default_professional_fee: number;
};

export type Visit = QueueVisit & {
  patient_id: string;
  visit_date: string;
  priority_reason: "senior" | "pwd" | "pregnant" | null;
  status: VisitStatus;
  chief_complaint: string;
  bp_systolic: number | null;
  bp_diastolic: number | null;
  heart_rate: number | null;
  resp_rate: number | null;
  temp_c: number | null;
  spo2: number | null;
  weight_kg: number | null;
  height_cm: number | null;
  vitals_at: string | null;
  checked_in_at: string;
  called_at: string | null;
  doctor_id: string | null;
  finished_at: string | null;
};

export type QueueEntry = Visit & {
  patientName: string;
  ageSex: string;
  allergies: string | null;
  photoUrl: string | null;
};

export async function getClinicSettings(): Promise<ClinicSettings> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.from("clinic_settings").select("*").eq("id", 1).single();
  if (error || !data) throw new Error("Could not load clinic settings.");
  return { ...data, default_clinic_fee: Number(data.default_clinic_fee), default_professional_fee: Number(data.default_professional_fee) } as ClinicSettings;
}

const PATIENT_FIELDS = "id, last_name, first_name, middle_name, suffix, birthdate, sex, photo_path, allergies";

type Joined = Visit & {
  patients: {
    last_name: string;
    first_name: string;
    middle_name: string | null;
    suffix: string | null;
    birthdate: string;
    sex: string;
    photo_path: string | null;
    allergies: string | null;
  };
};

async function toEntries(rows: Joined[]): Promise<QueueEntry[]> {
  const photos = await signedUrls(rows.map((r) => r.patients.photo_path));
  return rows.map(({ patients: p, ...v }) => ({
    ...v,
    sort_key: Number(v.sort_key),
    patientName: fullName(p),
    ageSex: [ageLabel(p.birthdate), p.sex].filter(Boolean).join(" · "),
    allergies: p.allergies,
    photoUrl: p.photo_path ? (photos[p.photo_path] ?? null) : null,
  }));
}

export async function getTodayQueue(): Promise<QueueEntry[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("visits")
    .select(`*, patients(${PATIENT_FIELDS})`)
    .eq("visit_date", manilaDate())
    .order("checked_in_at");
  if (error) throw new Error("Could not load the queue.");
  return toEntries((data ?? []) as Joined[]);
}

// Visits from earlier days that were never closed (staff close them).
export async function getUnfinishedEarlier(): Promise<QueueEntry[]> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase
    .from("visits")
    .select(`*, patients(${PATIENT_FIELDS})`)
    .lt("visit_date", manilaDate())
    .in("status", ["waiting", "ready", "in_consult"])
    .order("visit_date")
    .limit(50);
  return toEntries((data ?? []) as Joined[]);
}

export async function getVisit(id: string): Promise<QueueEntry | null> {
  await connection();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("visits").select(`*, patients(${PATIENT_FIELDS})`).eq("id", id).maybeSingle();
  if (!data) return null;
  return (await toEntries([data as Joined]))[0];
}

export async function getPatientVisits(patientId: string): Promise<Visit[]> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase
    .from("visits")
    .select("*")
    .eq("patient_id", patientId)
    .neq("status", "cancelled")
    .order("checked_in_at", { ascending: false })
    .limit(100);
  return (data ?? []).map((v) => ({ ...v, sort_key: Number(v.sort_key) })) as Visit[];
}

export type VisitFile = { id: string; path: string; label: string | null; content_type: string; created_at: string; url: string | null };

export async function getVisitFiles(visitId: string): Promise<VisitFile[]> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.from("visit_files").select("*").eq("visit_id", visitId).order("created_at");
  const rows = data ?? [];
  const urls = await signedUrls(rows.map((r) => r.path));
  return rows.map((r) => ({ ...r, url: urls[r.path] ?? null }));
}

// Names of doctors (for "called by").
export async function getProfileNames(): Promise<Record<string, string>> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name");
  return Object.fromEntries((data ?? []).map((p) => [p.id, p.full_name]));
}
