"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SignaturePad, type SignaturePadHandle } from "@/components/patients/signature-pad";
import { createClient } from "@/lib/supabase/client";
import type { Doctor } from "@/lib/consult/data";
import { saveDoctor, setSignature, type DoctorInput } from "@/app/(clinic)/settings/doctors/actions";

export function DoctorForm({
  doctor,
  signatureUrl,
  mode,
}: {
  doctor: Doctor | null;
  signatureUrl: string | null;
  mode: "mine" | "cover" | "admin-edit";
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [d, setD] = useState<DoctorInput>({
    full_name: doctor?.full_name ?? "",
    specialty: doctor?.specialty ?? "",
    prc_no: doctor?.prc_no ?? "",
    ptr_no: doctor?.ptr_no ?? "",
    s2_no: doctor?.s2_no ?? "",
    philhealth_accreditation: doctor?.philhealth_accreditation ?? "",
    professional_fee: doctor?.professional_fee != null ? String(doctor.professional_fee) : "",
    active: doctor?.active ?? true,
  });
  const [signing, setSigning] = useState(false);
  const sigRef = useRef<SignaturePadHandle>(null);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const f = (k: keyof DoctorInput) => ({
    value: d[k] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setD({ ...d, [k]: e.target.value }),
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await saveDoctor(doctor?.id ?? null, d, { mine: mode === "mine", cover: mode === "cover" });
      if (!r.ok) return setMsg({ text: r.error, bad: true });
      const id = r.id!;
      if (signing && sigRef.current && !sigRef.current.isEmpty()) {
        const blob = await sigRef.current.toBlob();
        const path = `signatures/${id}/signature-${Date.now()}.png`;
        const up = await createClient().storage.from("clinic-files").upload(path, blob!, { contentType: "image/png" });
        if (up.error) return setMsg({ text: "Details saved, but the signature could not be uploaded. Try again.", bad: true });
        const s = await setSignature(id, path);
        if (!s.ok) return setMsg({ text: s.error, bad: true });
        setSigning(false);
      }
      setMsg({ text: "Saved." });
      if (mode === "cover" && !doctor) setD({ ...d, full_name: "", specialty: "", prc_no: "", ptr_no: "", s2_no: "", philhealth_accreditation: "", professional_fee: "" });
      router.refresh();
    } catch {
      setMsg({ text: "Could not save. Check your internet and try again.", bad: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form method="post" onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Row label="Full name (printed with “, MD”)"><Input {...f("full_name")} placeholder="e.g. Dale U. Ocampo" /></Row>
        <Row label="Specialty"><Input {...f("specialty")} placeholder="e.g. Internal Medicine" /></Row>
        <Row label="PRC license no."><Input {...f("prc_no")} /></Row>
        <Row label="PTR no."><Input {...f("ptr_no")} /></Row>
        <Row label="S2 no."><Input {...f("s2_no")} /></Row>
        <Row label="PhilHealth accreditation no."><Input {...f("philhealth_accreditation")} /></Row>
        <Row label="Usual professional fee (₱)"><Input {...f("professional_fee")} inputMode="decimal" /></Row>
        {mode !== "mine" && doctor && (
          <label className="flex items-center gap-2 self-end pb-3">
            <input type="checkbox" checked={d.active} onChange={(e) => setD({ ...d, active: e.target.checked })} className="size-5 accent-primary" />
            Active (shown in the cover-doctor list)
          </label>
        )}
      </div>

      {(doctor || mode === "mine") && (
        <div className="flex flex-col gap-2">
          <span className="font-semibold">Signature (printed on prescriptions and certificates)</span>
          {signatureUrl && !signing && (
            // eslint-disable-next-line @next/next/no-img-element -- private, short-lived link
            <img src={signatureUrl} alt="Current signature" className="h-20 w-fit rounded border border-border bg-white object-contain p-1" />
          )}
          {signing ? (
            <SignaturePad ref={sigRef} />
          ) : (
            <Button type="button" variant="outline" className="w-fit" onClick={() => setSigning(true)}>
              {signatureUrl ? "Change signature" : "Add signature"}
            </Button>
          )}
        </div>
      )}

      {msg && <p role="alert" className={msg.bad ? "font-medium text-destructive" : "font-medium text-primary"}>{msg.text}</p>}
      <Button type="submit" size="lg" disabled={busy || !ready}>
        {busy ? "Saving…" : mode === "cover" && !doctor ? "Add cover doctor" : "Save"}
      </Button>
    </form>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
