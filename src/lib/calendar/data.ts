import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fullName } from "@/lib/patients/patient";

export type Appointment = {
  id: string;
  patient_id: string | null;
  name: string | null;
  contact_number: string | null;
  doctor_id: string | null;
  appt_date: string;
  appt_time: string;
  reason: string | null;
  status: "booked" | "arrived" | "done" | "cancelled" | "no_show";
  visit_id: string | null;
  displayName: string;
};

export type DayOff = { id: string; off_date: string; doctor_id: string | null; note: string | null };

export async function appointmentsBetween(from: string, to: string): Promise<Appointment[]> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase
    .from("appointments")
    .select("*, patients(last_name, first_name, middle_name, suffix)")
    .gte("appt_date", from)
    .lte("appt_date", to)
    .order("appt_date")
    .order("appt_time");
  return (data ?? []).map(({ patients: p, ...a }) => ({
    ...a,
    appt_time: String(a.appt_time).slice(0, 5),
    displayName: p ? fullName(p as Parameters<typeof fullName>[0]) : (a.name ?? "—"),
  })) as Appointment[];
}

export async function getAppointment(id: string): Promise<Appointment | null> {
  await connection();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("appointments").select("*").eq("id", id).maybeSingle();
  return data ? ({ ...data, appt_time: String(data.appt_time).slice(0, 5), displayName: data.name ?? "" } as Appointment) : null;
}

export async function daysOffBetween(from: string, to: string): Promise<DayOff[]> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.from("days_off").select("*").gte("off_date", from).lte("off_date", to);
  return (data ?? []) as DayOff[];
}
