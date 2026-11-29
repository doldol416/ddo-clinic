import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Search, UserPlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PatientAvatar } from "@/components/patients/patient-avatar";
import { ConsentTag } from "@/components/patients/consent-tag";
import { listPatients, signedUrls } from "@/lib/patients/data";
import { ageLabel, fullName } from "@/lib/patients/patient";

export const metadata: Metadata = { title: "Patients · DDO Healthcare Clinic" };

export default function PatientsPage({ searchParams }: PageProps<"/patients">) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-bold">Patients</h1>
        <Link href="/patients/new" className={cn(buttonVariants({ size: "lg" }))}>
          <UserPlus aria-hidden /> Register patient
        </Link>
      </div>
      <Suspense fallback={<SearchBox q="" />}>
        <SearchFromUrl searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<p className="text-muted-foreground">Loading patients…</p>}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function queryOf(sp: Record<string, string | string[] | undefined>) {
  const q = sp.q;
  return (Array.isArray(q) ? q[0] : q ?? "").slice(0, 100);
}

async function SearchFromUrl({ searchParams }: Pick<PageProps<"/patients">, "searchParams">) {
  return <SearchBox q={queryOf(await searchParams)} />;
}

function SearchBox({ q }: { q: string }) {
  return (
    <form role="search" action="/patients" className="flex gap-2">
      <Input
        name="q"
        type="search"
        defaultValue={q}
        placeholder="Name, patient no. or phone"
        aria-label="Search patients"
        autoComplete="off"
        className="flex-1"
      />
      <button type="submit" className={cn(buttonVariants({ variant: "outline" }))}>
        <Search aria-hidden /> Search
      </button>
    </form>
  );
}

async function Results({ searchParams }: Pick<PageProps<"/patients">, "searchParams">) {
  const q = queryOf(await searchParams);
  let patients;
  try {
    patients = await listPatients(q);
  } catch {
    return <p role="alert" className="text-destructive">Could not load patients. Check your internet and refresh.</p>;
  }
  if (patients.length === 0) {
    return (
      <div className="rounded-xl border border-border p-8 text-center text-muted-foreground">
        {q ? "No patient matches that search." : "No patients yet. Register your first patient to begin."}
      </div>
    );
  }
  const photos = await signedUrls(patients.map((p) => p.photo_path));

  return (
    <>
      <p className="text-muted-foreground">
        {q ? `${patients.length} found` : `Showing the ${patients.length} most recently updated — search to find others`}
      </p>
      {/* Phones: cards */}
      <ul className="flex flex-col gap-2 md:hidden">
        {patients.map((p) => (
          <li key={p.id}>
            <Link href={`/patients/${p.id}`} className="flex items-center gap-3 rounded-xl border border-border p-3 active:bg-secondary">
              <PatientAvatar url={p.photo_path ? photos[p.photo_path] : null} size={56} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-lg font-semibold">{fullName(p)}</div>
                <div className="text-muted-foreground">
                  {ageLabel(p.birthdate)} · {p.sex} · {p.patient_no}
                </div>
                {p.consent_status === "missing" && <ConsentTag status="missing" />}
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {/* Laptops: table */}
      <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
        <table className="w-full text-left">
          <thead className="bg-secondary text-sm uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="p-3">Patient no.</th>
              <th className="p-3">Name</th>
              <th className="p-3">Age / sex</th>
              <th className="p-3">Phone</th>
              <th className="hidden p-3 xl:table-cell">Address</th>
              <th className="p-3">Consent</th>
            </tr>
          </thead>
          <tbody>
            {patients.map((p) => (
              <tr key={p.id} className="relative border-t border-border hover:bg-secondary/50">
                <td className="p-3 whitespace-nowrap">{p.patient_no}</td>
                <td className="p-3 whitespace-nowrap">
                  <Link href={`/patients/${p.id}`} className="flex items-center gap-3 font-semibold after:absolute after:inset-0">
                    <PatientAvatar url={p.photo_path ? photos[p.photo_path] : null} size={40} />
                    {fullName(p)}
                  </Link>
                </td>
                <td className="p-3 whitespace-nowrap">{ageLabel(p.birthdate)} · {p.sex}</td>
                <td className="p-3 whitespace-nowrap">{p.contact_number || "—"}</td>
                <td className="hidden max-w-xs truncate p-3 xl:table-cell">{p.address || "—"}</td>
                <td className="p-3"><ConsentTag status={p.consent_status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
