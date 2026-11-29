import type { Metadata } from "next";
import { PatientForm } from "@/components/patients/patient-form";

export const metadata: Metadata = { title: "Register patient · DDO Healthcare Clinic" };

export default function NewPatientPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <h1 className="text-3xl font-bold">Register patient</h1>
      <p className="text-muted-foreground">Fields marked * are required. Everything else can be added later.</p>
      <PatientForm patient={null} photoUrl={null} />
    </div>
  );
}
