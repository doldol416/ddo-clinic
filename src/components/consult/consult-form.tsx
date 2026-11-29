"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isIcdCode, searchIcd, type Diagnosis } from "@/lib/consult/consult";
import type { Consult, History } from "@/lib/consult/data";
import { addIcdFavourite, saveConsult, saveHistory, type HistoryInput } from "@/app/(clinic)/visits/[id]/consult-actions";

export const areaClass =
  "w-full rounded-lg border border-input p-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const useReady = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

export function Msg({ m }: { m: { text: string; bad?: boolean } | null }) {
  if (!m) return null;
  return (
    <p role="alert" className={m.bad ? "font-medium text-destructive" : "font-medium text-primary"}>
      {m.text}
    </p>
  );
}

// ---------- History (belongs to the patient, shown in every consult) ----------
const HISTORY_FIELDS: [keyof HistoryInput, string][] = [
  ["past_medical", "Past medical history"],
  ["surgical", "Surgical history"],
  ["family", "Family history"],
  ["social", "Social history"],
  ["ob_gyn", "OB-GYN history"],
  ["immunizations", "Immunizations"],
  ["current_meds", "Current medicines"],
];

export function HistoryForm({ patientId, initial }: { patientId: string; initial: History | null }) {
  const router = useRouter();
  const ready = useReady();
  const [h, setH] = useState<HistoryInput>(() =>
    Object.fromEntries(HISTORY_FIELDS.map(([k]) => [k, initial?.[k] ?? ""])) as HistoryInput,
  );
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      method="post"
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const r = await saveHistory(patientId, h).catch(() => ({ ok: false as const, error: "Check your internet." }));
        setMsg(r.ok ? { text: "History saved." } : { text: r.error, bad: true });
        setBusy(false);
        if (r.ok) router.refresh();
      }}
    >
      <div className="grid gap-3 md:grid-cols-2">
        {HISTORY_FIELDS.map(([k, label]) => (
          <div key={k} className="flex flex-col gap-1">
            <Label htmlFor={`h-${k}`}>{label}</Label>
            <textarea id={`h-${k}`} rows={2} className={areaClass} value={h[k]} onChange={(e) => setH({ ...h, [k]: e.target.value })} />
          </div>
        ))}
      </div>
      <Msg m={msg} />
      <Button type="submit" variant="outline" disabled={busy || !ready}>{busy ? "Saving…" : "Save history"}</Button>
    </form>
  );
}

// ---------- Consult notes ----------
export function ConsultForm({
  visitId,
  initial,
  favourites,
}: {
  visitId: string;
  initial: Consult | null;
  favourites: Diagnosis[];
}) {
  const router = useRouter();
  const ready = useReady();
  const [c, setC] = useState({
    hpi: initial?.hpi ?? "",
    physical_exam: initial?.physical_exam ?? "",
    subjective: initial?.subjective ?? "",
    objective: initial?.objective ?? "",
    assessment: initial?.assessment ?? "",
    plan: initial?.plan ?? "",
    follow_up_date: initial?.follow_up_date ?? "",
  });
  const [dx, setDx] = useState<Diagnosis[]>(initial?.diagnoses ?? []);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const area = (k: keyof typeof c, label: string, rows = 3) => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`c-${k}`} className="text-base font-semibold">{label}</Label>
      <textarea id={`c-${k}`} rows={rows} className={areaClass} value={c[k]} onChange={(e) => setC({ ...c, [k]: e.target.value })} />
    </div>
  );

  return (
    <form
      method="post"
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        const r = await saveConsult(visitId, { ...c, diagnoses: dx }).catch(() => ({ ok: false as const, error: "Check your internet." }));
        setMsg(r.ok ? { text: "Consult saved." } : { text: r.error, bad: true });
        setBusy(false);
        if (r.ok) router.refresh();
      }}
    >
      {area("hpi", "History of present illness", 4)}
      {area("physical_exam", "Physical examination", 4)}
      <div className="grid gap-4 md:grid-cols-2">
        {area("subjective", "S — Subjective")}
        {area("objective", "O — Objective")}
        {area("assessment", "A — Assessment")}
        {area("plan", "P — Plan")}
      </div>
      <DiagnosisPicker value={dx} onChange={setDx} favourites={favourites} />
      <div className="flex flex-col gap-1 sm:w-64">
        <Label htmlFor="c-fu" className="text-base font-semibold">Follow-up date</Label>
        <Input id="c-fu" type="date" value={c.follow_up_date} onChange={(e) => setC({ ...c, follow_up_date: e.target.value })} />
      </div>
      <Msg m={msg} />
      <Button type="submit" size="lg" disabled={busy || !ready}>{busy ? "Saving…" : "Save consult"}</Button>
    </form>
  );
}

function DiagnosisPicker({ value, onChange, favourites }: { value: Diagnosis[]; onChange: (d: Diagnosis[]) => void; favourites: Diagnosis[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [custom, setCustom] = useState({ code: "", name: "" });
  const [err, setErr] = useState<string | null>(null);
  const shown = useMemo(() => searchIcd(favourites, q).slice(0, 12), [favourites, q]);
  const add = (d: Diagnosis) => {
    if (!value.some((x) => x.code === d.code)) onChange([...value, d]);
  };

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
      <span className="text-base font-semibold">Diagnoses (ICD-10)</span>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((d) => (
            <li key={d.code} className="flex items-center gap-2 rounded-full bg-primary py-1 pr-1 pl-3 text-white">
              <span className="font-semibold">{d.code}</span> {d.name}
              <button type="button" aria-label={`Remove ${d.code}`} onClick={() => onChange(value.filter((x) => x.code !== d.code))} className="rounded-full bg-white/20 p-1">
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search favourites by code or words (e.g. J06, hypertension)" aria-label="Search diagnoses" />
      <div className="flex flex-wrap gap-1.5">
        {shown.map((d) => (
          <button key={d.code} type="button" onClick={() => add(d)} className="rounded-full border border-border px-3 py-1 text-sm hover:bg-secondary">
            <b>{d.code}</b> {d.name}
          </button>
        ))}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-semibold text-primary">Another code (saved to favourites)</summary>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <Input value={custom.code} onChange={(e) => setCustom({ ...custom, code: e.target.value.toUpperCase() })} placeholder="Code e.g. K35.8" className="sm:w-36" aria-label="ICD-10 code" />
          <Input value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} placeholder="Diagnosis name" aria-label="Diagnosis name" />
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              setErr(null);
              if (!isIcdCode(custom.code.trim())) return setErr("ICD-10 codes look like J06.9 or A09.");
              if (!custom.name.trim()) return setErr("Type the diagnosis name.");
              const d = { code: custom.code.trim(), name: custom.name.trim() };
              const r = await addIcdFavourite(d).catch(() => ({ ok: false as const, error: "Check your internet." }));
              if (!r.ok) return setErr(r.error);
              add(d);
              setCustom({ code: "", name: "" });
              router.refresh();
            }}
          >
            <Plus aria-hidden /> Add
          </Button>
        </div>
        {err && <p className="mt-1 text-destructive">{err}</p>}
      </details>
    </div>
  );
}
