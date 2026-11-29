import { Suspense } from "react";
import type { Metadata } from "next";
import { PatientForm } from "@/components/patients/patient-form";
import { getAppointment } from "@/lib/calendar/data";

export const metadata: Metadata = { title: "Register patient · DDO Healthcare Clinic" };

export default function NewPatientPage({ searchParams }: PageProps<"/patients/new">) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <h1 className="text-3xl font-bold">Register patient</h1>
      <p className="text-muted-foreground">Fields marked * are required. Everything else can be added later.</p>
      <Suspense fallback={<PatientForm patient={null} photoUrl={null} />}>
        <WithAppointment searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// Coming from a booking for someone not registered yet: show the booked name.
async function WithAppointment({ searchParams }: Pick<PageProps<"/patients/new">, "searchParams">) {
  const sp = await searchParams;
  const appt = typeof sp.appt === "string" ? await getAppointment(sp.appt) : null;
  return (
    <>
      {appt && (
        <p className="rounded-xl bg-secondary p-3 text-lg">
          Booked as <b>{appt.name}</b>
          {appt.contact_number ? ` (${appt.contact_number})` : ""} at {appt.appt_time}. After saving, you’ll add them to the queue.
        </p>
      )}
      <PatientForm patient={null} photoUrl={null} appointmentId={appt?.id} />
    </>
  );
}
