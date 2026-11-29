"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { DayHours } from "@/lib/queue/queue";

export type SettingsInput = {
  clinic_name: string;
  address: string;
  contact_number: string;
  hours: DayHours[];
  walkin_cutoff_minutes: string;
  max_patients_per_day: string;
  default_clinic_fee: string;
  default_professional_fee: string;
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function saveSettings(input: SettingsInput): Promise<{ ok: boolean; error?: string }> {
  if (!input.clinic_name.trim()) return { ok: false, error: "Type the clinic name." };
  if (!Array.isArray(input.hours) || input.hours.length !== 7) return { ok: false, error: "Hours are incomplete." };
  for (const d of input.hours) {
    if (!TIME.test(d.opens) || !TIME.test(d.closes)) return { ok: false, error: "Check the opening and closing times." };
    if (d.open && d.opens >= d.closes) return { ok: false, error: "Closing time must be after opening time." };
  }
  const cutoff = Number(input.walkin_cutoff_minutes);
  if (!Number.isInteger(cutoff) || cutoff < 0 || cutoff > 240) return { ok: false, error: "Walk-in cut-off must be 0 to 240 minutes." };
  const max = input.max_patients_per_day.trim() ? Number(input.max_patients_per_day) : null;
  if (max !== null && (!Number.isInteger(max) || max < 1)) return { ok: false, error: "Maximum patients must be a whole number, or blank." };
  const fee = Number(input.default_clinic_fee || 0);
  const pf = Number(input.default_professional_fee || 0);
  if (!(fee >= 0) || !(pf >= 0)) return { ok: false, error: "Fees must be zero or more." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clinic_settings")
    .update({
      clinic_name: input.clinic_name.trim(),
      address: input.address.trim(),
      contact_number: input.contact_number.trim() || null,
      hours: input.hours.map((d) => ({ open: Boolean(d.open), opens: d.opens, closes: d.closes })),
      walkin_cutoff_minutes: cutoff,
      max_patients_per_day: max,
      default_clinic_fee: fee,
      default_professional_fee: pf,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1)
    .select("id");
  if (error) return { ok: false, error: "Could not save. Check your internet and try again." };
  if (!data?.length) return { ok: false, error: "Only the admin can change clinic settings." };
  revalidatePath("/settings");
  return { ok: true };
}
