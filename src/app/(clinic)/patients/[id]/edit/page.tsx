import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PatientForm } from "@/components/patients/patient-form";
import { getPatient, signedUrls } from "@/lib/patients/data";
import { fullName } from "@/lib/patients/patient";

export const metadata: Metadata = { title: "Edit patient · DDO Healthcare Clinic" };

export default function EditPatientPage({ params }: PageProps<"/patients/[id]/edit">) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <EditForm params={params} />
      </Suspense>
    </div>
  );
}

async function EditForm({ params }: Pick<PageProps<"/patients/[id]/edit">, "params">) {
  const { id } = await params;
  const patient = await getPatient(id);
  if (!patient) notFound();
  const photos = await signedUrls([patient.photo_path]);
  return (
    <>
      <h1 className="text-3xl font-bold">Edit {fullName(patient)}</h1>
      <PatientForm patient={patient} photoUrl={patient.photo_path ? (photos[patient.photo_path] ?? null) : null} />
    </>
  );
}
