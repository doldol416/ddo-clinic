"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

type Result = { ok: true; id?: string } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const NET = "Could not save. Check your internet and try again.";

function refresh() {
  revalidatePath("/calendar");
  revalidatePath("/");
}

export async function bookAppointment(input: {
  patientId: string;
  name: string;
  contact: string;
  doctorId: string;
  date: string;
  time: string;
  reason: string;
}): Promise<Result> {
  if (!DATE.test(input.date) || !TIME.test(input.time)) return { ok: false, error: "Choose the date and time." };
  const patientId = UUID.test(input.patientId) ? input.patientId : null;
  if (!patientId && !input.name.trim()) return { ok: false, error: "Choose a patient, or type the name of a new patient." };
  const supabase = await createClient();
  // One booking per slot (per doctor).
  let q = supabase.from("appointments").select("id").eq("appt_date", input.date).eq("appt_time", input.time).eq("status", "booked");
  q = UUID.test(input.doctorId) ? q.eq("doctor_id", input.doctorId) : q.is("doctor_id", null);
  const { data: taken } = await q.limit(1);
  if (taken?.length) return { ok: false, error: "That time is already booked. Choose another slot." };
  const { data, error } = await supabase
    .from("appointments")
    .insert({
      patient_id: patientId,
      name: patientId ? null : input.name.trim().slice(0, 200),
      contact_number: input.contact.trim() || null,
      doctor_id: UUID.test(input.doctorId) ? input.doctorId : null,
      appt_date: input.date,
      appt_time: input.time,
      reason: input.reason.trim() || null,
    })
    .select("id");
  if (error || !data?.length) return { ok: false, error: NET };
  refresh();
  return { ok: true, id: data[0].id };
}

export async function setAppointmentStatus(id: string, status: "cancelled" | "no_show" | "booked"): Promise<Result> {
  if (!UUID.test(id)) return { ok: false, error: "Appointment not found." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("appointments").update({ status }).eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, error: NET };
  refresh();
  return { ok: true };
}

export async function addDayOff(date: string, doctorId: string, note: string): Promise<Result> {
  if (!DATE.test(date)) return { ok: false, error: "Choose the date." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("days_off")
    .insert({ off_date: date, doctor_id: UUID.test(doctorId) ? doctorId : null, note: note.trim() || null });
  if (error) return { ok: false, error: NET };
  refresh();
  return { ok: true };
}

export async function removeDayOff(id: string): Promise<Result> {
  if (!UUID.test(id)) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("days_off").delete().eq("id", id);
  if (error) return { ok: false, error: NET };
  refresh();
  return { ok: true };
}
