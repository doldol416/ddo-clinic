"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Plus, Printer, Repeat, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  COMMON_TESTS,
  DOC_TITLE,
  type CertificateContent,
  type DocKind,
  type ReferralContent,
  type RequestContent,
  type RxItem,
} from "@/lib/consult/consult";
import type { Drug } from "@/lib/consult/data";
import { addDrug, saveDoc } from "@/app/(clinic)/visits/[id]/consult-actions";
import { areaClass, Msg } from "./consult-form";

export type DocDefaults = {
  dxText: string; // "J06.9 Acute URI; I10 Hypertension"
  vitalsText: string;
  history: string;
  pe: string;
  visitDate: string;
  followUp: string;
  lastRx: RxItem[] | null;
};

const blankItem = (): RxItem => ({ generic: "", brand: "", strength: "", form: "", quantity: "", sig: "" });

export function DocEditor({
  visitId,
  kind,
  drugs,
  defaults,
  onClose,
}: {
  visitId: string;
  kind: DocKind;
  drugs: Drug[];
  defaults: DocDefaults;
  onClose: () => void;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  // Rx
  const [items, setItems] = useState<RxItem[]>([blankItem()]);
  const [rxNotes, setRxNotes] = useState("");
  const [saveToList, setSaveToList] = useState(true);
  // Request
  const [req, setReq] = useState<RequestContent>({ tests: [], others: "", clinical_impression: defaults.dxText, fasting: "" });
  // Referral
  const [ref, setRef] = useState<ReferralContent>({
    to_name: "",
    to_specialty: "",
    reason: "",
    history: defaults.history,
    vitals: defaults.vitalsText,
    pe_findings: defaults.pe,
    working_dx: defaults.dxText,
    meds_given: "",
    urgency: "Routine",
    question: "",
  });
  // Certificate
  const [cert, setCert] = useState<CertificateContent>({
    date_seen: defaults.visitDate,
    diagnosis: defaults.dxText,
    recommendation: "",
    rest_days: "",
    purpose: "",
  });

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      let content: Record<string, unknown>;
      if (kind === "rx") {
        const filled = items.filter((i) => i.generic.trim());
        content = { items: filled, notes: rxNotes, follow_up_date: defaults.followUp || null };
        if (saveToList) {
          for (const i of filled) {
            const known = drugs.some((d) => d.generic_name === i.generic.trim() && (d.strength ?? "") === i.strength.trim() && (d.form ?? "") === i.form.trim());
            if (!known) await addDrug({ generic: i.generic, brand: i.brand, strength: i.strength, form: i.form, sig: i.sig, quantity: i.quantity });
          }
        }
      } else if (kind === "request") content = req;
      else if (kind === "certificate") content = cert;
      else content = ref;
      const r = await saveDoc(visitId, kind, content);
      if (!r.ok) {
        setMsg({ text: r.error, bad: true });
        return;
      }
      router.push(`/print/${r.id}`);
    } catch {
      setMsg({ text: "Could not save. Check your internet and try again.", bad: true });
    } finally {
      setBusy(false);
    }
  }

  const setItem = (i: number, patch: Partial<RxItem>) => setItems(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <div className="flex flex-col gap-4 rounded-2xl border-2 border-primary p-4">
      <h3 className="text-xl font-bold">{DOC_TITLE[kind]}</h3>

      {kind === "rx" && (
        <>
          {defaults.lastRx && (
            <Button type="button" variant="outline" onClick={() => setItems(defaults.lastRx!.map((x) => ({ ...x })))}>
              <Repeat aria-hidden /> Repeat last prescription
            </Button>
          )}
          <datalist id="drug-list">
            {drugs.map((d) => (
              <option key={d.id} value={d.generic_name}>
                {[d.brand_name, d.strength, d.form].filter(Boolean).join(" · ")}
              </option>
            ))}
          </datalist>
          {items.map((it, i) => (
            <div key={i} className="grid gap-2 rounded-xl bg-secondary/50 p-3 md:grid-cols-6">
              <Input
                className="md:col-span-2"
                list="drug-list"
                placeholder="Generic name *"
                aria-label="Generic name"
                value={it.generic}
                onChange={(e) => {
                  const g = e.target.value;
                  const known = drugs.find((d) => d.generic_name === g);
                  setItem(
                    i,
                    known && !it.strength
                      ? {
                          generic: g,
                          brand: known.brand_name ?? "",
                          strength: known.strength ?? "",
                          form: known.form ?? "",
                          sig: known.default_sig ?? "",
                          quantity: known.default_quantity ?? "",
                        }
                      : { generic: g },
                  );
                }}
              />
              <Input placeholder="Brand (optional)" aria-label="Brand" value={it.brand} onChange={(e) => setItem(i, { brand: e.target.value })} />
              <Input placeholder="Strength e.g. 500 mg" aria-label="Strength" value={it.strength} onChange={(e) => setItem(i, { strength: e.target.value })} />
              <Input placeholder="Form e.g. tablet" aria-label="Form" value={it.form} onChange={(e) => setItem(i, { form: e.target.value })} />
              <Input placeholder="Qty" aria-label="Quantity" value={it.quantity} onChange={(e) => setItem(i, { quantity: e.target.value })} />
              <Input className="md:col-span-5" placeholder="Sig e.g. 1 tab every 8 hours for 7 days" aria-label="Sig" value={it.sig} onChange={(e) => setItem(i, { sig: e.target.value })} />
              <Button type="button" variant="outline" aria-label="Remove medicine" onClick={() => setItems(items.length > 1 ? items.filter((_, j) => j !== i) : [blankItem()])}>
                <Trash2 aria-hidden />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" onClick={() => setItems([...items, blankItem()])}>
            <Plus aria-hidden /> Add medicine
          </Button>
          <textarea rows={2} className={areaClass} placeholder="Notes (optional)" value={rxNotes} onChange={(e) => setRxNotes(e.target.value)} />
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={saveToList} onChange={(e) => setSaveToList(e.target.checked)} className="size-5 accent-primary" />
            Save new medicines to the clinic drug list
          </label>
          {defaults.followUp && <p className="text-muted-foreground">Follow-up date from the consult: {defaults.followUp}</p>}
        </>
      )}

      {kind === "request" && (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            {COMMON_TESTS.map((t) => (
              <label key={t} className="flex items-center gap-2 rounded-lg border border-border p-2">
                <input
                  type="checkbox"
                  className="size-5 accent-primary"
                  checked={req.tests.includes(t)}
                  onChange={(e) => setReq({ ...req, tests: e.target.checked ? [...req.tests, t] : req.tests.filter((x) => x !== t) })}
                />
                {t}
              </label>
            ))}
          </div>
          <Field label="Others" value={req.others} onChange={(v) => setReq({ ...req, others: v })} />
          <Field label="Clinical impression" value={req.clinical_impression} onChange={(v) => setReq({ ...req, clinical_impression: v })} />
          <Field label="Fasting instructions" value={req.fasting} onChange={(v) => setReq({ ...req, fasting: v })} placeholder="e.g. 8–10 hours fasting, water allowed" />
        </>
      )}

      {(kind === "referral_hospital" || kind === "referral_specialist") && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label={kind === "referral_hospital" ? "To (hospital / ER doctor)" : "To Dr."}
              value={ref.to_name}
              onChange={(v) => setRef({ ...ref, to_name: v })}
            />
            {kind === "referral_specialist" ? (
              <Field label="Specialty" value={ref.to_specialty} onChange={(v) => setRef({ ...ref, to_specialty: v })} />
            ) : (
              <div className="flex flex-col gap-1">
                <Label>Urgency</Label>
                <select className={areaClass} value={ref.urgency} onChange={(e) => setRef({ ...ref, urgency: e.target.value })}>
                  {["Routine", "Urgent", "Emergency"].map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <Field area label="Reason for referral" value={ref.reason} onChange={(v) => setRef({ ...ref, reason: v })} />
          <Field area label="Brief history" value={ref.history} onChange={(v) => setRef({ ...ref, history: v })} />
          <Field label="Vitals" value={ref.vitals} onChange={(v) => setRef({ ...ref, vitals: v })} />
          <Field area label="PE findings" value={ref.pe_findings} onChange={(v) => setRef({ ...ref, pe_findings: v })} />
          <Field label="Working diagnosis" value={ref.working_dx} onChange={(v) => setRef({ ...ref, working_dx: v })} />
          <Field area label="Medicines given" value={ref.meds_given} onChange={(v) => setRef({ ...ref, meds_given: v })} />
          {kind === "referral_specialist" && (
            <Field area label="Question to the specialist" value={ref.question} onChange={(v) => setRef({ ...ref, question: v })} />
          )}
        </>
      )}

      {kind === "certificate" && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Date seen" type="date" value={cert.date_seen} onChange={(v) => setCert({ ...cert, date_seen: v })} />
            <Field label="Rest days (optional)" value={cert.rest_days} onChange={(v) => setCert({ ...cert, rest_days: v })} placeholder="e.g. 3" />
          </div>
          <Field label="Diagnosis" value={cert.diagnosis} onChange={(v) => setCert({ ...cert, diagnosis: v })} />
          <Field
            area
            label="Recommendation"
            value={cert.recommendation}
            onChange={(v) => setCert({ ...cert, recommendation: v })}
            placeholder="e.g. Advised rest for 3 days. Fit to return to work/school on …"
          />
          <Field label="Purpose" value={cert.purpose} onChange={(v) => setCert({ ...cert, purpose: v })} placeholder="e.g. for school / work excuse" />
        </>
      )}

      <Msg m={msg} />
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" className="flex-[2]" disabled={busy || !ready} onClick={save}>
          <Printer aria-hidden /> {busy ? "Saving…" : "Save and print"}
        </Button>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  area,
  type,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  area?: boolean;
  type?: string;
  placeholder?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label>{label}</Label>
      {area ? (
        <textarea rows={3} className={areaClass} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}
