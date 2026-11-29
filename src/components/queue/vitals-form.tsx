"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bmi } from "@/lib/queue/queue";
import { saveVitals, type VitalsInput } from "@/app/(clinic)/queue/actions";

type Initial = Partial<Record<keyof VitalsInput, number | null>>;

const FIELDS: { key: keyof VitalsInput; label: string; unit: string; step?: string }[] = [
  { key: "heart_rate", label: "Heart rate", unit: "bpm" },
  { key: "resp_rate", label: "Breathing rate", unit: "/min" },
  { key: "temp_c", label: "Temperature", unit: "°C", step: "0.1" },
  { key: "spo2", label: "SpO₂", unit: "%" },
  { key: "weight_kg", label: "Weight", unit: "kg", step: "0.1" },
  { key: "height_cm", label: "Height", unit: "cm", step: "0.1" },
];

export function VitalsForm({ visitId, initial }: { visitId: string; initial: Initial }) {
  const router = useRouter();
  const [v, setV] = useState<VitalsInput>(() => {
    const out = {} as VitalsInput;
    for (const k of ["bp_systolic", "bp_diastolic", ...FIELDS.map((f) => f.key)] as (keyof VitalsInput)[]) {
      out[k] = initial[k] == null ? "" : String(initial[k]);
    }
    return out;
  });
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const set = (k: keyof VitalsInput) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  const b = bmi(Number(v.weight_kg) || null, Number(v.height_cm) || null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const r = await saveVitals(visitId, v);
      setMsg(r.ok ? { text: "Vitals saved. The patient is ready to be called." } : { text: r.error, bad: true });
      if (r.ok) router.refresh();
    } catch {
      setMsg({ text: "Could not save. Check your internet and try again.", bad: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form method="post" onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label className="text-lg">Blood pressure (mmHg)</Label>
        <div className="flex items-center gap-2">
          <Input inputMode="numeric" aria-label="BP upper number" placeholder="120" value={v.bp_systolic} onChange={set("bp_systolic")} className="w-28 text-center" />
          <span className="text-2xl">/</span>
          <Input inputMode="numeric" aria-label="BP lower number" placeholder="80" value={v.bp_diastolic} onChange={set("bp_diastolic")} className="w-28 text-center" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {FIELDS.map((f) => (
          <div key={f.key} className="flex flex-col gap-2">
            <Label htmlFor={f.key} className="text-lg">
              {f.label} <span className="text-sm text-muted-foreground">({f.unit})</span>
            </Label>
            <Input id={f.key} inputMode="decimal" value={v[f.key]} onChange={set(f.key)} />
          </div>
        ))}
        <div className="flex flex-col gap-2">
          <span className="text-lg font-medium">BMI</span>
          <div className="flex h-12 items-center rounded-lg bg-secondary px-4 text-lg font-semibold">{b ?? "—"}</div>
        </div>
      </div>
      {msg && (
        <p role="alert" className={msg.bad ? "text-lg font-medium text-destructive" : "text-lg font-medium text-primary"}>
          {msg.text}
        </p>
      )}
      <Button type="submit" size="lg" disabled={saving || !ready}>
        {!ready ? "Loading…" : saving ? "Saving…" : "Save vitals"}
      </Button>
    </form>
  );
}
