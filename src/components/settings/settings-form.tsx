"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ClinicSettings } from "@/lib/queue/data";
import type { DayHours } from "@/lib/queue/queue";
import { saveSettings } from "@/app/(clinic)/settings/actions";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function SettingsForm({ initial }: { initial: ClinicSettings }) {
  const [s, setS] = useState({
    clinic_name: initial.clinic_name,
    address: initial.address,
    contact_number: initial.contact_number ?? "",
    walkin_cutoff_minutes: String(initial.walkin_cutoff_minutes),
    max_patients_per_day: initial.max_patients_per_day ? String(initial.max_patients_per_day) : "",
    default_clinic_fee: String(initial.default_clinic_fee),
    default_professional_fee: String(initial.default_professional_fee),
  });
  const [hours, setHours] = useState<DayHours[]>(initial.hours);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const field = (k: keyof typeof s) => ({ value: s[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setS({ ...s, [k]: e.target.value }) });
  const setDay = (i: number, patch: Partial<DayHours>) => setHours(hours.map((d, j) => (j === i ? { ...d, ...patch } : d)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const r = await saveSettings({ ...s, hours });
      setMsg(r.ok ? { text: "Saved." } : { text: r.error ?? "Could not save.", bad: true });
    } catch {
      setMsg({ text: "Could not save. Check your internet and try again.", bad: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form method="post" onSubmit={submit} className="flex flex-col gap-6">
      <fieldset className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-2">
        <legend className="px-2 font-heading text-lg font-bold text-primary">Clinic (shown on printouts)</legend>
        <Row label="Clinic name"><Input {...field("clinic_name")} /></Row>
        <Row label="Contact number"><Input {...field("contact_number")} inputMode="tel" /></Row>
        <Row label="Address" wide><Input {...field("address")} /></Row>
      </fieldset>

      <fieldset className="flex flex-col gap-3 rounded-xl border border-border p-4">
        <legend className="px-2 font-heading text-lg font-bold text-primary">Clinic hours</legend>
        {hours.map((d, i) => (
          <div key={DAYS[i]} className="grid grid-cols-[7rem_auto_1fr_1fr] items-center gap-2">
            <span className="font-semibold">{DAYS[i]}</span>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={d.open} onChange={(e) => setDay(i, { open: e.target.checked })} className="size-5 accent-primary" />
              Open
            </label>
            <Input type="time" aria-label={`${DAYS[i]} opens`} value={d.opens} disabled={!d.open} onChange={(e) => setDay(i, { opens: e.target.value })} />
            <Input type="time" aria-label={`${DAYS[i]} closes`} value={d.closes} disabled={!d.open} onChange={(e) => setDay(i, { closes: e.target.value })} />
          </div>
        ))}
      </fieldset>

      <fieldset className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-2">
        <legend className="px-2 font-heading text-lg font-bold text-primary">Queue and fees</legend>
        <Row label="Walk-in cut-off (minutes before closing)"><Input {...field("walkin_cutoff_minutes")} inputMode="numeric" /></Row>
        <Row label="Maximum patients per day (blank = no limit)"><Input {...field("max_patients_per_day")} inputMode="numeric" /></Row>
        <Row label="Usual clinic fee (₱)"><Input {...field("default_clinic_fee")} inputMode="decimal" /></Row>
        <Row label="Usual professional fee (₱)"><Input {...field("default_professional_fee")} inputMode="decimal" /></Row>
      </fieldset>

      {msg && <p role="alert" className={msg.bad ? "text-lg font-medium text-destructive" : "text-lg font-medium text-primary"}>{msg.text}</p>}
      <Button type="submit" size="lg" disabled={saving || !ready}>{saving ? "Saving…" : "Save settings"}</Button>
    </form>
  );
}

function Row({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? "flex flex-col gap-2 sm:col-span-2" : "flex flex-col gap-2"}>
      <Label className="text-lg">{label}</Label>
      {children}
    </div>
  );
}
