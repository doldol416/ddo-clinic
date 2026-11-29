"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { ageYears, manilaDate } from "@/lib/patients/patient";
import { getClinicSettings } from "@/lib/queue/data";
import { getCurrentProfile } from "@/lib/auth/profile";
import { bookedSortKey } from "@/lib/billing/billing";
import {
  CALLS_BEFORE_END_OF_LINE,
  checkInWindow,
  nextToCall,
  orderQueue,
  priorityFor,
  type QueueVisit,
} from "@/lib/queue/queue";

export type ActionResult = { ok: true; id?: string; message?: string } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NET = "Could not save. Check your internet and try again.";

function done(paths: string[] = []): void {
  revalidatePath("/queue");
  revalidatePath("/");
  for (const p of paths) revalidatePath(p);
}

async function log(visitId: string, action: string, reason?: string) {
  const supabase = await createClient();
  await supabase.from("queue_log").insert({ visit_id: visitId, action, reason: reason ?? null });
}

// ---------- Check-in ----------
export async function checkIn(input: {
  patientId: string;
  chiefComplaint: string;
  pwd: boolean;
  pregnant: boolean;
  urgent: boolean;
  overrideReason?: string;
  appointmentId?: string;
}): Promise<ActionResult> {
  if (!UUID.test(input.patientId)) return { ok: false, error: "Patient not found." };
  const cc = input.chiefComplaint.trim();
  if (!cc) return { ok: false, error: "Type the reason for consult (chief complaint)." };

  const supabase = await createClient();
  const { data: patient } = await supabase.from("patients").select("birthdate").eq("id", input.patientId).maybeSingle();
  if (!patient) return { ok: false, error: "Patient not found." };

  // Already in today's line?
  const { data: open } = await supabase
    .from("visits")
    .select("id")
    .eq("patient_id", input.patientId)
    .eq("visit_date", manilaDate())
    .in("status", ["waiting", "ready", "in_consult"])
    .limit(1);
  if (open?.length) return { ok: false, error: "This patient is already in today's queue." };

  // Clinic hours and walk-in cut-off (staff may override with a reason).
  const settings = await getClinicSettings();
  const win = checkInWindow(settings.hours, settings.walkin_cutoff_minutes);
  const override = input.overrideReason?.trim();
  if (win.state !== "open" && !input.urgent && !override) {
    return {
      ok: false,
      error:
        win.state === "closed"
          ? "The clinic is closed now. To add the patient anyway, type a reason."
          : `Walk-ins close ${settings.walkin_cutoff_minutes} minutes before closing (${win.closes}). To add the patient anyway, type a reason.`,
    };
  }
  if (settings.max_patients_per_day) {
    const { count } = await supabase
      .from("visits")
      .select("id", { count: "exact", head: true })
      .eq("visit_date", manilaDate())
      .neq("status", "cancelled");
    if ((count ?? 0) >= settings.max_patients_per_day && !override && !input.urgent) {
      return { ok: false, error: `Today's limit of ${settings.max_patients_per_day} patients is reached. To add anyway, type a reason.` };
    }
  }

  const reason = priorityFor(ageYears(patient.birthdate), { pwd: input.pwd, pregnant: input.pregnant });
  const { data, error } = await supabase
    .from("visits")
    .insert({ patient_id: input.patientId, chief_complaint: cc, priority_reason: reason, urgent: input.urgent })
    .select("id")
    .single();
  if (error?.code === "23505") return { ok: false, error: "This patient is already in today's queue." };
  if (error || !data) return { ok: false, error: NET };
  if (override) await log(data.id, "check_in_override", override);

  // Arrived for an appointment: on time (≤15 min late) keeps the slot time in the line.
  if (input.appointmentId && UUID.test(input.appointmentId)) {
    const { data: appt } = await supabase
      .from("appointments")
      .select("appt_date, appt_time, patient_id, visit_id")
      .eq("id", input.appointmentId)
      .maybeSingle();
    if (appt && !appt.visit_id) {
      if (appt.appt_date === manilaDate()) {
        const key = bookedSortKey(appt.appt_date, String(appt.appt_time), new Date());
        if (key !== null) await supabase.from("visits").update({ sort_key: key, appointment_id: input.appointmentId }).eq("id", data.id);
        else await supabase.from("visits").update({ appointment_id: input.appointmentId }).eq("id", data.id);
      }
      await supabase
        .from("appointments")
        .update({ status: "arrived", visit_id: data.id, patient_id: appt.patient_id ?? input.patientId })
        .eq("id", input.appointmentId);
      await log(data.id, "booked_arrival");
      revalidatePath("/calendar");
    }
  }
  if (input.urgent) await log(data.id, "urgent");
  done([`/patients/${input.patientId}`]);
  return { ok: true, id: data.id };
}

// ---------- Vitals ----------
export type VitalsInput = {
  bp_systolic: string;
  bp_diastolic: string;
  heart_rate: string;
  resp_rate: string;
  temp_c: string;
  spo2: string;
  weight_kg: string;
  height_cm: string;
};

const RANGES: Record<keyof VitalsInput, [number, number, string]> = {
  bp_systolic: [40, 300, "BP (upper)"],
  bp_diastolic: [20, 200, "BP (lower)"],
  heart_rate: [20, 300, "Heart rate"],
  resp_rate: [4, 80, "Breathing rate"],
  temp_c: [30, 45, "Temperature"],
  spo2: [40, 100, "SpO2"],
  weight_kg: [0.3, 400, "Weight"],
  height_cm: [20, 260, "Height"],
};

export async function saveVitals(visitId: string, input: VitalsInput): Promise<ActionResult> {
  if (!UUID.test(visitId)) return { ok: false, error: "Visit not found." };
  const row: Record<string, number | null | string> = {};
  for (const key of Object.keys(RANGES) as (keyof VitalsInput)[]) {
    const raw = String(input[key] ?? "").trim();
    if (!raw) {
      row[key] = null;
      continue;
    }
    const n = Number(raw);
    const [min, max, label] = RANGES[key];
    if (!Number.isFinite(n) || n < min || n > max) return { ok: false, error: `${label} looks wrong (${raw}). Please check it.` };
    row[key] = ["temp_c", "weight_kg", "height_cm"].includes(key) ? Math.round(n * 10) / 10 : Math.round(n);
  }
  if ((row.bp_systolic === null) !== (row.bp_diastolic === null)) {
    return { ok: false, error: "Type both BP numbers (e.g. 120 / 80)." };
  }
  const supabase = await createClient();
  const { data: visit } = await supabase.from("visits").select("status").eq("id", visitId).maybeSingle();
  if (!visit) return { ok: false, error: "Visit not found." };
  row.vitals_at = new Date().toISOString();
  if (visit.status === "waiting") row.status = "ready";
  const { data, error } = await supabase.from("visits").update(row).eq("id", visitId).select("id, patient_id");
  if (error || !data?.length) return { ok: false, error: NET };
  done([`/visits/${visitId}`, `/patients/${data[0].patient_id}`]);
  return { ok: true };
}

// ---------- Calling patients ----------
async function todayVisits() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("visits")
    .select("id, status, urgent, is_priority, queue_no, sort_key, call_count, first_called_at")
    .eq("visit_date", manilaDate());
  return ((data ?? []) as QueueVisit[]).map((v) => ({ ...v, sort_key: Number(v.sort_key) }));
}

export async function callNext(): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const q = orderQueue(await todayVisits(), Date.now());
  if (q.inConsult.length) return { ok: false, error: "Finish the patient in consult first (tap “Done with consult”)." };
  const next = nextToCall(q.waiting);
  if (!next) return { ok: false, error: "No patient is ready yet. Vitals must be taken first (except urgent patients)." };
  return callPatient(next.id, await callerIfDoctor(auth?.claims?.sub));
}

export async function callThis(visitId: string): Promise<ActionResult> {
  if (!UUID.test(visitId)) return { ok: false, error: "Visit not found." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const q = orderQueue(await todayVisits(), Date.now());
  if (q.inConsult.length) return { ok: false, error: "Finish the patient in consult first (tap “Done with consult”)." };
  return callPatient(visitId, await callerIfDoctor(auth?.claims?.sub));
}

// Staff may call a patient in for the doctor; only doctors are recorded as "called by".
async function callerIfDoctor(userId: string | undefined): Promise<string | null> {
  const profile = await getCurrentProfile();
  return userId && (profile?.role === "admin" || profile?.role === "doctor") ? userId : null;
}

async function callPatient(visitId: string, doctorId: string | null): Promise<ActionResult> {
  const supabase = await createClient();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("visits")
    .update({ status: "in_consult", called_at: now, doctor_id: doctorId })
    .eq("id", visitId)
    .in("status", ["waiting", "ready"])
    .select("id");
  if (error || !data?.length) return { ok: false, error: "That patient could not be called. The queue may have changed — try again." };
  await log(visitId, "called");
  done([`/visits/${visitId}`]);
  return { ok: true, id: visitId };
}

// The called patient didn't come in: count the call, put them back in line.
export async function noAnswer(visitId: string): Promise<ActionResult> {
  if (!UUID.test(visitId)) return { ok: false, error: "Visit not found." };
  const supabase = await createClient();
  const { data: v } = await supabase
    .from("visits")
    .select("status, call_count, first_called_at, vitals_at")
    .eq("id", visitId)
    .maybeSingle();
  if (!v) return { ok: false, error: "Visit not found." };
  if (v.status !== "in_consult") return { ok: false, error: "This patient is no longer being called. The screen will refresh." };
  const calls = v.call_count + 1;
  const row: Record<string, unknown> = {
    status: v.vitals_at ? "ready" : "waiting",
    call_count: calls,
    first_called_at: v.first_called_at ?? new Date().toISOString(),
    called_at: null,
    doctor_id: null,
  };
  if (calls >= CALLS_BEFORE_END_OF_LINE) row.sort_key = Date.now() / 1000; // end of their group
  // Only if nobody changed it meanwhile (two taps or two devices count once).
  const { data: changed, error } = await supabase
    .from("visits")
    .update(row)
    .eq("id", visitId)
    .eq("status", "in_consult")
    .eq("call_count", v.call_count)
    .select("id");
  if (!error && !changed?.length) return { ok: false, error: "This patient was already updated. The screen will refresh." };
  if (error) return { ok: false, error: NET };
  await log(visitId, "no_answer", `call ${calls}`);
  done();
  return {
    ok: true,
    message: calls >= CALLS_BEFORE_END_OF_LINE ? "Called 3 times — moved to the end of the line." : `No answer (call ${calls} of 3).`,
  };
}

async function setStatus(visitId: string, status: string, from: string[], action: string, reason?: string): Promise<ActionResult> {
  if (!UUID.test(visitId)) return { ok: false, error: "Visit not found." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("visits")
    .update({ status })
    .eq("id", visitId)
    .in("status", from)
    .select("id, patient_id");
  if (error) return { ok: false, error: NET };
  if (!data?.length) return { ok: false, error: "This visit was already changed by someone else. The screen will refresh." };
  await log(visitId, action, reason);
  done([`/visits/${visitId}`, `/patients/${data[0].patient_id}`]);
  return { ok: true };
}

export async function finishConsult(visitId: string) {
  return setStatus(visitId, "for_billing", ["in_consult"], "consult_done");
}
export async function markPaidDone(visitId: string) {
  return setStatus(visitId, "done", ["for_billing"], "done");
}
export async function backToLine(visitId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("visits").select("vitals_at").eq("id", visitId).maybeSingle();
  return setStatus(visitId, data?.vitals_at ? "ready" : "waiting", ["in_consult"], "back_to_line");
}
export async function cancelVisit(visitId: string, reason: string) {
  if (!reason.trim()) return { ok: false, error: "Type why the visit is cancelled." } as ActionResult;
  return setStatus(visitId, "cancelled", ["waiting", "ready", "in_consult"], "cancelled", reason.trim());
}
export async function markNoShow(visitId: string) {
  return setStatus(visitId, "no_show", ["waiting", "ready"], "no_show");
}
export async function closeEarlier(visitId: string, status: "done" | "no_show" | "cancelled") {
  return setStatus(visitId, status, ["waiting", "ready", "in_consult", "for_billing"], "closed_later");
}

// A no-show patient came back: put them back in line (keeps their number).
export async function bringBack(visitId: string): Promise<ActionResult> {
  if (!UUID.test(visitId)) return { ok: false, error: "Visit not found." };
  const supabase = await createClient();
  const { data: v } = await supabase.from("visits").select("vitals_at").eq("id", visitId).maybeSingle();
  const { error } = await supabase
    .from("visits")
    .update({
      status: v?.vitals_at ? "ready" : "waiting",
      call_count: 0,
      first_called_at: null,
      sort_key: Date.now() / 1000,
    })
    .eq("id", visitId)
    .in("status", ["waiting", "ready", "no_show"]);
  if (error) return { ok: false, error: NET };
  await log(visitId, "brought_back");
  done();
  return { ok: true };
}

export async function setUrgent(visitId: string, urgent: boolean): Promise<ActionResult> {
  if (!UUID.test(visitId)) return { ok: false, error: "Visit not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("visits").update({ urgent }).eq("id", visitId);
  if (error) return { ok: false, error: NET };
  await log(visitId, urgent ? "urgent" : "not_urgent");
  done();
  return { ok: true };
}

// Staff move a patient one place up or down inside their own group, with a reason.
export async function movePatient(visitId: string, direction: "up" | "down", reason: string): Promise<ActionResult> {
  if (!UUID.test(visitId)) return { ok: false, error: "Visit not found." };
  if (!reason.trim()) return { ok: false, error: "Type a reason for moving this patient." };
  const q = orderQueue(await todayVisits(), Date.now()).waiting;
  const i = q.findIndex((v) => v.id === visitId);
  if (i < 0) return { ok: false, error: "This patient is no longer waiting." };
  const group = (v: QueueVisit) => (v.urgent ? 0 : v.is_priority ? 1 : 2);
  const j = direction === "up" ? i - 1 : i + 1;
  const other = q[j];
  if (!other || group(other) !== group(q[i])) {
    return { ok: false, error: direction === "up" ? "Already first in their group." : "Already last in their group." };
  }
  const supabase = await createClient();
  // Swap places (sort keys); nudge if equal.
  const a = q[i].sort_key;
  const b = other.sort_key === a ? a + (direction === "up" ? -0.001 : 0.001) : other.sort_key;
  const r1 = await supabase.from("visits").update({ sort_key: b }).eq("id", q[i].id);
  const r2 = await supabase.from("visits").update({ sort_key: a }).eq("id", other.id);
  if (r1.error || r2.error) return { ok: false, error: NET };
  await log(visitId, `moved_${direction}`, reason.trim());
  done();
  return { ok: true };
}

// ---------- Result uploads (record only; the file is uploaded from the browser) ----------
export async function addVisitFile(visitId: string, path: string, label: string, contentType: string): Promise<ActionResult> {
  if (!UUID.test(visitId)) return { ok: false, error: "Visit not found." };
  const supabase = await createClient();
  const { data: v } = await supabase.from("visits").select("patient_id").eq("id", visitId).maybeSingle();
  if (!v) return { ok: false, error: "Visit not found." };
  if (!new RegExp(`^patients/${v.patient_id}/result-[0-9]+\\.(jpg|png|webp|pdf)$`).test(path)) {
    return { ok: false, error: "Something went wrong with the file. Please try again." };
  }
  const { error } = await supabase
    .from("visit_files")
    .insert({ visit_id: visitId, patient_id: v.patient_id, path, label: label.trim() || null, content_type: contentType });
  if (error) return { ok: false, error: NET };
  done([`/visits/${visitId}`, `/patients/${v.patient_id}`]);
  return { ok: true };
}
