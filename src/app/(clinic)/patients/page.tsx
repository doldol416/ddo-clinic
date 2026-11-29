import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { PatientSearch } from "@/components/patients/patient-search";
import { patientRows } from "@/lib/patients/data";

export const metadata: Metadata = { title: "Patients · DDO Healthcare Clinic" };

export default function PatientsPage() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-bold">Patients</h1>
        <Link href="/patients/new" className={cn(buttonVariants({ size: "lg" }))}>
          <UserPlus aria-hidden /> Register patient
        </Link>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Loading patients…</p>}>
        <RecentPatients />
      </Suspense>
    </div>
  );
}

async function RecentPatients() {
  let recent;
  try {
    recent = await patientRows("");
  } catch {
    return <p role="alert" className="text-destructive">Could not load patients. Check your internet and refresh.</p>;
  }
  return <PatientSearch recent={recent} />;
}
