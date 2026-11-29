"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Siren } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { checkIn } from "@/app/(clinic)/queue/actions";

const boxClass =
  "w-full rounded-lg border border-input p-3 text-lg outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function CheckInForm({
  patientId,
  isFemale,
  isSenior,
  appointmentId,
  initialReason = "",
}: {
  patientId: string;
  isFemale: boolean;
  isSenior: boolean;
  appointmentId?: string;
  initialReason?: string;
}) {
  const router = useRouter();
  const [cc, setCc] = useState(initialReason);
  const [pwd, setPwd] = useState(false);
  const [pregnant, setPregnant] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const [override, setOverride] = useState("");
  const [needsReason, setNeedsReason] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const r = await checkIn({ patientId, chiefComplaint: cc, pwd, pregnant, urgent, overrideReason: override, appointmentId });
      if (!r.ok) {
        setError(r.error);
        if (r.error.includes("type a reason")) setNeedsReason(true);
        return;
      }
      router.push(`/visits/${r.id}?new=1`);
    } catch {
      setError("Could not save. Check your internet and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form method="post" onSubmit={submit} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor="cc" className="text-lg">Reason for consult (chief complaint) *</Label>
        <textarea id="cc" rows={3} value={cc} onChange={(e) => setCc(e.target.value)} className={boxClass} placeholder="e.g. Fever and cough for 3 days" />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-lg font-medium">Priority</legend>
        {isSenior && <p className="font-semibold text-primary">Senior citizen (60+) — priority automatically.</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          <Toggle checked={pwd} onChange={setPwd}>PWD</Toggle>
          {isFemale && <Toggle checked={pregnant} onChange={setPregnant}>Pregnant</Toggle>}
        </div>
      </fieldset>

      <button
        type="button"
        onClick={() => setUrgent(!urgent)}
        aria-pressed={urgent}
        className={cn(
          "flex h-14 items-center justify-center gap-2 rounded-lg border-2 text-xl font-bold",
          urgent ? "border-red-600 bg-red-600 text-white" : "border-red-300 text-red-700",
        )}
      >
        <Siren aria-hidden /> {urgent ? "URGENT — goes to the top" : "Mark as urgent (e.g. very high BP, hard breathing)"}
      </button>

      {needsReason && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="override" className="text-lg">Reason to add the patient anyway</Label>
          <input id="override" value={override} onChange={(e) => setOverride(e.target.value)} className={boxClass} />
        </div>
      )}

      {error && <p role="alert" className="text-lg font-medium text-destructive">{error}</p>}

      <div className="flex gap-3">
        <Link href={`/patients/${patientId}`} className="flex h-14 flex-1 items-center justify-center rounded-lg border border-border text-xl font-semibold">
          Cancel
        </Link>
        <Button type="submit" size="lg" className="flex-[2]" disabled={saving || !ready || !cc.trim()}>
          {!ready ? "Loading…" : saving ? "Adding…" : "Add to queue"}
        </Button>
      </div>
    </form>
  );
}

function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-input text-lg has-checked:border-primary has-checked:bg-secondary has-checked:font-semibold">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-primary" />
      {children}
    </label>
  );
}
