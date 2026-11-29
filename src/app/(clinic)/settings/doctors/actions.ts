"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/profile";

type Result = { ok: true; id?: string } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NET = "Could not save. Check your internet and try again.";
const t = (s: string | undefined, max = 200) => (s?.trim() ? s.trim().slice(0, max) : null);

export type DoctorInput = {
  full_name: string;
  specialty: string;
  prc_no: string;
  ptr_no: string;
  s2_no: string;
  philhealth_accreditation: string;
  professional_fee: string;
  active: boolean;
};

function row(input: DoctorInput) {
  const fee = input.professional_fee?.trim() ? Number(input.professional_fee) : null;
  return {
    full_name: input.full_name.trim().replace(/^dr\.?\s+/i, ""),
    specialty: t(input.specialty),
    prc_no: t(input.prc_no, 50),
    ptr_no: t(input.ptr_no, 50),
    s2_no: t(input.s2_no, 50),
    philhealth_accreditation: t(input.philhealth_accreditation, 50),
    professional_fee: fee,
    active: input.active !== false,
  };
}

function revalidate() {
  revalidatePath("/settings/doctors");
  revalidatePath("/profile");
}

// Save a doctor's details. A doctor may save their own; admin may save anyone's.
export async function saveDoctor(doctorId: string | null, input: DoctorInput, opts: { cover?: boolean; mine?: boolean } = {}): Promise<Result> {
  if (!input.full_name?.trim()) return { ok: false, error: "Type the doctor's name." };
  const r = row(input);
  if (r.professional_fee !== null && !(r.professional_fee >= 0)) return { ok: false, error: "Check the professional fee." };
  const supabase = await createClient();
  if (doctorId) {
    if (!UUID.test(doctorId)) return { ok: false, error: "Doctor not found." };
    const { data, error } = await supabase.from("doctors").update(r).eq("id", doctorId).select("id");
    if (error || !data?.length) return { ok: false, error: error ? NET : "You can only change your own details." };
    revalidate();
    return { ok: true, id: doctorId };
  }
  const profile = await getCurrentProfile();
  const insert = opts.mine ? { ...r, user_id: profile?.id, is_cover: false } : { ...r, is_cover: Boolean(opts.cover) };
  const { data, error } = await supabase.from("doctors").insert(insert).select("id");
  if (error || !data?.length) return { ok: false, error: error?.code === "23505" ? "Your doctor details already exist." : NET };
  revalidate();
  return { ok: true, id: data[0].id };
}

export async function setSignature(doctorId: string, path: string): Promise<Result> {
  if (!UUID.test(doctorId) || !new RegExp(`^signatures/${doctorId}/signature-[0-9]+\\.png$`).test(path)) {
    return { ok: false, error: "Something went wrong with the signature." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("doctors").update({ signature_path: path }).eq("id", doctorId).select("id");
  if (error || !data?.length) return { ok: false, error: NET };
  revalidate();
  return { ok: true };
}

// ---------- User accounts (admin) ----------
export async function updateUser(
  userId: string,
  input: { full_name: string; role: "admin" | "doctor" | "staff"; active: boolean; is_shared: boolean },
): Promise<Result> {
  if (!UUID.test(userId)) return { ok: false, error: "Account not found." };
  if (!["admin", "doctor", "staff"].includes(input.role)) return { ok: false, error: "Choose a role." };
  const me = await getCurrentProfile();
  if (me?.role !== "admin") return { ok: false, error: "Only the admin can change accounts." };
  if (me.id === userId && (input.role !== "admin" || !input.active)) {
    return { ok: false, error: "You can't remove your own admin access." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ full_name: input.full_name.trim(), role: input.role, active: input.active, is_shared: input.is_shared })
    .eq("id", userId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: NET };
  revalidatePath("/settings/users");
  return { ok: true };
}
