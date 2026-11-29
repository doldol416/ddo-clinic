import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ListPlus, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { PatientAvatar } from "@/components/patients/patient-avatar";
import { ConsentTag } from "@/components/patients/consent-tag";
import { ChartTabs } from "@/components/patients/chart-tabs";
import { getPatient, signedUrls, type Patient } from "@/lib/patients/data";
import { ageLabel, fullName } from "@/lib/patients/patient";
import { PRIVACY_NOTICE_VERSION } from "@/lib/patients/privacy-notice";
import { getPatientVisits } from "@/lib/queue/data";
import { VisitList } from "@/components/patients/visit-list";
import { getCurrentProfile } from "@/lib/auth/profile";
import { clinicalChartTabs } from "./clinical-tabs";
import { logAudit } from "@/lib/audit";

export const metadata: Metadata = { title: "Patient chart · DDO Healthcare Clinic" };

export default function PatientChartPage({ params }: PageProps<"/patients/[id]">) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <Link href="/patients" className="flex w-fit items-center gap-2 font-semibold text-primary">
        <ArrowLeft aria-hidden className="size-5" /> All patients
      </Link>
      <Suspense fallback={<p className="text-muted-foreground">Loading chart…</p>}>
        <Chart params={params} />
      </Suspense>
    </div>
  );
}

async function Chart({ params }: Pick<PageProps<"/patients/[id]">, "params">) {
  const { id } = await params;
  const p = await getPatient(id);
  if (!p) notFound();
  await logAudit("view", "patient", p.id, p.id);
  const [files, visits, profile] = await Promise.all([signedUrls([p.photo_path]), getPatientVisits(p.id), getCurrentProfile()]);
  const isClinician = profile?.role === "admin" || profile?.role === "doctor";
  const clinicalTabs = isClinician ? await clinicalChartTabs(p.id) : [];
  const consentOutdated = p.consent_status === "signed" && p.consent_notice_version !== PRIVACY_NOTICE_VERSION;

  return (
    <>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <PatientAvatar url={p.photo_path ? (files[p.photo_path] ?? null) : null} size={96} />
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-bold">{fullName(p)}</h1>
          <p className="text-lg text-muted-foreground">
            {p.patient_no} · {ageLabel(p.birthdate)} · {p.sex}
          </p>
          {p.allergies && <p className="text-lg font-bold text-destructive">Allergies: {p.allergies}</p>}
          <div className="mt-1 flex flex-wrap gap-2">
            <ConsentTag status={consentOutdated ? "missing" : p.consent_status} />
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link href={`/patients/${p.id}/edit`} className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
            <Pencil aria-hidden /> Edit details
          </Link>
          <Link href={`/patients/${p.id}/check-in`} className={cn(buttonVariants({ size: "lg" }))}>
            <ListPlus aria-hidden /> Add to queue
          </Link>
        </div>
      </header>

      {(p.consent_status === "missing" || consentOutdated) && (
        <Link href={`/patients/${p.id}/edit`} className="rounded-xl border-2 border-red-300 bg-red-50 p-4 text-lg font-semibold text-red-800">
          Privacy consent not signed yet — tap here to have the patient sign.
        </Link>
      )}

      <ChartTabs
        tabs={[
          { key: "summary", label: "Summary", content: <Summary p={p} /> },
          { key: "visits", label: `Visits (${visits.length})`, content: <VisitList visits={visits} /> },
          ...clinicalTabs,
        ]}
      />
    </>
  );
}

function Summary({ p }: { p: Patient }) {
  const row = (label: string, value: string | null | undefined) => (
    <div className="grid grid-cols-[9rem_1fr] gap-2 border-b border-border py-2 last:border-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value || "—"}</dd>
    </div>
  );
  const date = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" }) : null);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-xl border border-border p-4">
        <h2 className="mb-2 text-xl font-bold">Details</h2>
        <dl>
          {row("Birthday", date(p.birthdate))}
          {row("Civil status", p.civil_status)}
          {row("Occupation", p.occupation)}
          {row("Contact no.", p.contact_number)}
          {row("Address", p.address)}
          {row(
            "Emergency",
            [p.emergency_name, p.emergency_relationship && `(${p.emergency_relationship})`, p.emergency_contact]
              .filter(Boolean)
              .join(" "),
          )}
        </dl>
      </section>
      <section className="rounded-xl border border-border p-4">
        <h2 className="mb-2 text-xl font-bold">PhilHealth and consent</h2>
        <dl>
          {row("PhilHealth no.", p.philhealth_no)}
          {row("Membership", p.philhealth_type)}
          {row("Allergies", p.allergies || "None recorded")}
          {row(
            "Consent",
            p.consent_status === "signed"
              ? `Signed ${date(p.consent_at)} by ${p.consent_signer_name ?? "patient"} (${p.consent_signer_relationship ?? "Self"}), notice ${p.consent_notice_version}`
              : p.consent_status === "declined"
                ? `Declined ${date(p.consent_at)}`
                : "Not signed yet",
          )}
          {row("Registered", date(p.created_at))}
        </dl>
      </section>
    </div>
  );
}
