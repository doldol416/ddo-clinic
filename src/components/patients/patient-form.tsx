"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { CIVIL_STATUSES, PHILHEALTH_TYPES, ageYears, validatePatient } from "@/lib/patients/patient";
import { PRIVACY_NOTICE, PRIVACY_NOTICE_VERSION } from "@/lib/patients/privacy-notice";
import type { Patient } from "@/lib/patients/data";
import { findSamePerson, savePatient, type PatientInput, type SamePerson } from "@/app/(clinic)/patients/actions";
import { PhotoCapture } from "./photo-capture";
import { SignaturePad, type SignaturePadHandle } from "./signature-pad";

const BUCKET = "patient-files";
const selectClass =
  "h-12 w-full rounded-lg border border-input bg-transparent px-4 text-lg outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
const RELATIONSHIPS = ["Self", "Parent", "Guardian", "Spouse", "Child", "Sibling", "Other"];
// "keep" = leave the consent on file exactly as it is (edit screen only).
type ConsentChoice = "keep" | "signed" | "missing" | "declined";

const TEXT_FIELDS = [
  "last_name", "first_name", "middle_name", "suffix", "sex", "birthdate", "civil_status", "occupation",
  "address", "contact_number", "emergency_name", "emergency_relationship", "emergency_contact",
  "philhealth_no", "philhealth_type", "allergies",
] as const;

export function PatientForm({
  patient,
  photoUrl,
  appointmentId,
}: {
  patient: Patient | null;
  photoUrl: string | null;
  appointmentId?: string;
}) {
  const isNew = !patient;
  const router = useRouter();
  // A new patient gets its id when Register is first pressed (kept for retries).
  const idRef = useRef<string | null>(patient?.id ?? null);
  const getId = () => (idRef.current ??= crypto.randomUUID());
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [same, setSame] = useState<SamePerson[] | null>(null);
  const [birthdate, setBirthdate] = useState(patient?.birthdate ?? "");
  const formRef = useRef<HTMLFormElement>(null);
  // True once the page's scripts are running. Before that, Save stays off so the
  // browser can never send the form by itself (which would put details in the URL).
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const signatureRef = useRef<SignaturePadHandle>(null);

  // A consent signed under today's notice needs nothing more. Otherwise (missing,
  // declined, or signed under an older notice) offer signing; on edit the default is
  // to leave the record as it is, so editing a phone number never erases anything.
  const consentCurrent = patient?.consent_status === "signed" && patient.consent_notice_version === PRIVACY_NOTICE_VERSION;
  const [consent, setConsent] = useState<ConsentChoice>(isNew ? "signed" : "keep");
  const uploaded = useRef(new Map<Blob, string>());
  // Only check the clock once a birthday is typed (the page is pre-built empty).
  const isMinor = birthdate ? (ageYears(birthdate) ?? 99) < 18 : false;
  const [relationship, setRelationship] = useState<string>("Self");
  const signerIsSelf = relationship === "Self";

  function readForm(): Omit<PatientInput, "photo_path" | "consent"> {
    const fd = new FormData(formRef.current!);
    const out = { id: getId() } as Record<string, string>;
    for (const k of TEXT_FIELDS) out[k] = String(fd.get(k) ?? "");
    return out as unknown as Omit<PatientInput, "photo_path" | "consent">;
  }

  // Each photo/signature is uploaded once, even if Register is pressed again.
  async function upload(name: string, blob: Blob, type: string): Promise<string> {
    const done = uploaded.current.get(blob);
    if (done) return done;
    const path = `patients/${getId()}/${name}-${Date.now()}.${type === "image/png" ? "png" : "jpg"}`;
    const { error } = await createClient().storage.from(BUCKET).upload(path, blob, { contentType: type });
    if (error) throw new Error("upload");
    uploaded.current.set(blob, path);
    return path;
  }

  async function submit(confirmedNotDuplicate: boolean) {
    setMessage(null);
    const values = readForm();
    const fieldErrors = validatePatient(values);
    setErrors(fieldErrors as Record<string, string>);
    if (Object.keys(fieldErrors).length) {
      setMessage("Please check the highlighted fields.");
      return;
    }
    if (consent === "signed" && signatureRef.current?.isEmpty()) {
      setMessage("Please have the patient sign in the box, or choose “Sign later”.");
      return;
    }

    setSaving(true);
    try {
      const nameChanged =
        isNew ||
        values.last_name !== patient!.last_name ||
        values.first_name !== patient!.first_name ||
        values.birthdate !== patient!.birthdate;
      if (nameChanged && !confirmedNotDuplicate) {
        const found = await findSamePerson({ ...values, excludeId: getId() });
        if (found.length) {
          setSame(found);
          return;
        }
      }

      const photo_path = photo ? await upload("photo", photo, "image/jpeg") : (patient?.photo_path ?? null);
      let consentInput: PatientInput["consent"];
      if (!consentCurrent && consent !== "keep") {
        const sig = consent === "signed" ? await signatureRef.current!.toBlob() : null;
        const fd = new FormData(formRef.current!);
        consentInput = {
          status: consent,
          signer_relationship: relationship,
          signer_name: String(fd.get("signer_name") ?? ""),
          signature_path: sig ? await upload("consent", sig, "image/png") : null,
        };
      }

      const result = await savePatient({ ...values, photo_path, consent: consentInput }, isNew);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setMessage(result.error);
        return;
      }
      router.push(appointmentId ? `/patients/${result.id}/check-in?appt=${appointmentId}` : `/patients/${result.id}`);
      router.refresh();
    } catch {
      setMessage("Could not save. Check your internet and try again.");
    } finally {
      setSaving(false);
    }
  }

  const v = (k: keyof Patient) => (patient?.[k] as string | null) ?? "";

  return (
    <form
      ref={formRef}
      method="post"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
      className="flex flex-col gap-6"
    >
      <Section title="Photo">
        <PhotoCapture existingUrl={photoUrl} onChange={setPhoto} />
      </Section>

      <Section title="Name">
        <Field label="Last name *" name="last_name" defaultValue={v("last_name")} error={errors.last_name} autoComplete="off" />
        <Field label="First name *" name="first_name" defaultValue={v("first_name")} error={errors.first_name} autoComplete="off" />
        <Field label="Middle name" name="middle_name" defaultValue={v("middle_name")} autoComplete="off" />
        <Field label="Suffix (Jr., III)" name="suffix" defaultValue={v("suffix")} autoComplete="off" />
      </Section>

      <Section title="Personal">
        <div className="flex flex-col gap-2">
          <span className="text-lg font-medium">Sex *</span>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Sex">
            {["Male", "Female"].map((s) => (
              <label key={s} className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-input text-lg has-checked:border-primary has-checked:bg-secondary has-checked:font-semibold">
                <input type="radio" name="sex" value={s} defaultChecked={patient?.sex === s} className="size-5 accent-primary" />
                {s}
              </label>
            ))}
          </div>
          {errors.sex && <p className="text-destructive">{errors.sex}</p>}
        </div>
        <Field
          label="Birthday *"
          name="birthdate"
          type="date"
          defaultValue={v("birthdate")}
          error={errors.birthdate}
          onChange={(e) => setBirthdate(e.currentTarget.value)}
        />
        <SelectField label="Civil status" name="civil_status" defaultValue={v("civil_status")} options={CIVIL_STATUSES} />
        <Field label="Occupation" name="occupation" defaultValue={v("occupation")} />
      </Section>

      <Section title="Contact">
        <Field label="Contact number" name="contact_number" type="tel" inputMode="tel" defaultValue={v("contact_number")} />
        <Field label="Address" name="address" defaultValue={v("address")} className="sm:col-span-2" />
      </Section>

      <Section title="Emergency contact">
        <Field label="Name" name="emergency_name" defaultValue={v("emergency_name")} />
        <Field label="Relationship" name="emergency_relationship" defaultValue={v("emergency_relationship")} />
        <Field label="Contact number" name="emergency_contact" type="tel" inputMode="tel" defaultValue={v("emergency_contact")} />
      </Section>

      <Section title="PhilHealth">
        <Field label="PhilHealth number" name="philhealth_no" inputMode="numeric" defaultValue={v("philhealth_no")} />
        <SelectField label="Membership type" name="philhealth_type" defaultValue={v("philhealth_type")} options={PHILHEALTH_TYPES} />
      </Section>

      <Section title="Allergies">
        <div className="flex flex-col gap-2 sm:col-span-2">
          <Label htmlFor="allergies" className="text-lg">Allergies (leave blank if none known)</Label>
          <textarea id="allergies" name="allergies" rows={2} defaultValue={v("allergies")} className={cn(selectClass, "h-auto py-2")} />
        </div>
      </Section>

      <Section title="Data privacy consent">
        {consentCurrent ? (
          <p className="sm:col-span-2">
            Signed by {patient!.consent_signer_name ?? "the patient"} ({patient!.consent_signer_relationship ?? "Self"}).
          </p>
        ) : (
          <div className="flex flex-col gap-4 sm:col-span-2">
            <div className="max-h-48 overflow-y-auto rounded-xl bg-secondary p-4 text-base">
              <p className="mb-2 font-semibold">Privacy notice ({PRIVACY_NOTICE_VERSION})</p>
              {PRIVACY_NOTICE.map((p) => (
                <p key={p.slice(0, 20)} className="mb-2">{p}</p>
              ))}
            </div>
            {!isNew && (
              <p className="font-medium">
                On file now:{" "}
                {patient!.consent_status === "declined"
                  ? "the patient declined."
                  : patient!.consent_status === "signed"
                    ? `signed under an older notice (${patient!.consent_notice_version}) — please sign the new one.`
                    : "not signed yet."}
              </p>
            )}
            <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Consent">
              {(isNew
                ? ([
                    ["signed", "Sign now"],
                    ["missing", "Sign later"],
                    ["declined", "Patient declined"],
                  ] as const)
                : ([
                    ["keep", "Leave as is"],
                    ["signed", "Sign now"],
                    ...(patient!.consent_status === "declined" ? [] : ([["declined", "Patient declined"]] as const)),
                  ] as const)
              ).map(([value, label]) => (
                <label key={value} className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-input text-lg has-checked:border-primary has-checked:bg-secondary has-checked:font-semibold">
                  <input type="radio" name="consent" value={value} checked={consent === value} onChange={() => setConsent(value)} className="size-5 accent-primary" />
                  {label}
                </label>
              ))}
            </div>
            {consent === "signed" && (
              <>
                {isMinor && signerIsSelf && (
                  <p className="font-medium text-amber-700">This patient is under 18 — a parent or guardian should sign.</p>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="signer_relationship" className="text-lg">Who is signing?</Label>
                    <select id="signer_relationship" value={relationship} onChange={(e) => setRelationship(e.target.value)} className={selectClass}>
                      {RELATIONSHIPS.map((r) => (
                        <option key={r} value={r}>{r === "Self" ? "The patient" : r}</option>
                      ))}
                    </select>
                  </div>
                  {!signerIsSelf && <Field label="Name of person signing" name="signer_name" />}
                </div>
                <SignaturePad ref={signatureRef} />
              </>
            )}
          </div>
        )}
      </Section>

      {same && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border-2 border-amber-500 bg-amber-50 p-4">
          <p className="text-lg font-semibold">Is this the same person? A patient with this name and birthday is already registered:</p>
          <ul className="flex flex-col gap-2">
            {same.map((p) => (
              <li key={p.id}>
                <Link href={`/patients/${p.id}`} className="font-semibold text-primary underline">
                  {p.name} · {p.age} · {p.patient_no}
                </Link>
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="button" variant="outline" onClick={() => setSame(null)}>Go back and check</Button>
            <Button type="button" onClick={() => { setSame(null); submit(true); }}>No, a different person — save</Button>
          </div>
        </div>
      )}

      {message && <p role="alert" className="text-lg font-medium text-destructive">{message}</p>}

      <div className="sticky bottom-20 flex gap-3 bg-background/95 py-3 md:bottom-0">
        <Link href={isNew ? "/patients" : `/patients/${patient!.id}`} className="flex h-14 flex-1 items-center justify-center rounded-lg border border-border text-xl font-semibold">
          Cancel
        </Link>
        <Button type="submit" size="lg" className="flex-[2]" disabled={saving || !ready}>
          {!ready ? "Loading…" : saving ? "Saving…" : isNew ? "Register patient" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-2">
      <legend className="px-2 font-heading text-lg font-bold text-primary">{title}</legend>
      {children}
    </fieldset>
  );
}

function Field({
  label,
  name,
  error,
  className,
  ...props
}: { label: string; name: string; error?: string } & React.ComponentProps<"input">) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={name} className="text-lg">{label}</Label>
      <Input id={name} name={name} aria-invalid={Boolean(error)} {...props} />
      {error && <p className="text-destructive">{error}</p>}
    </div>
  );
}

function SelectField({ label, name, defaultValue, options }: { label: string; name: string; defaultValue: string; options: readonly string[] }) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={name} className="text-lg">{label}</Label>
      <select id={name} name={name} defaultValue={defaultValue} className={selectClass}>
        <option value="">—</option>
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </div>
  );
}
