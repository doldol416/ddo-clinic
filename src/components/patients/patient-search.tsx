"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PatientRow } from "@/lib/patients/data";
import { searchPatients } from "@/app/(clinic)/patients/actions";
import { PatientAvatar } from "./patient-avatar";
import { ConsentTag } from "./consent-tag";

// Search box + results. The search words stay on this screen (never in the
// page address), so patient names don't end up in browser history.
export function PatientSearch({ recent }: { recent: PatientRow[] }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ q: string; rows: PatientRow[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  async function run(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) {
      setFound(null);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const rows = await searchPatients(q);
      if (rows === null) setError("Could not search. Check your internet and try again.");
      else setFound({ q, rows });
    } catch {
      setError("Could not search. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  const rows = found ? found.rows : recent;

  return (
    <div className="flex flex-col gap-4">
      <form role="search" method="post" onSubmit={run} className="flex gap-2">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Name, patient no. or phone"
          aria-label="Search patients"
          autoComplete="off"
          className="flex-1"
        />
        <Button type="submit" variant="outline" disabled={busy || !ready}>
          <Search aria-hidden /> {busy ? "Searching…" : "Search"}
        </Button>
      </form>

      {error && <p role="alert" className="text-destructive">{error}</p>}

      <div className="flex items-center justify-between gap-2 text-muted-foreground">
        <p>
          {found
            ? `${found.rows.length} found for “${found.q}”`
            : `Showing the ${recent.length} most recently updated — search to find others`}
        </p>
        {found && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setFound(null);
              setQuery("");
            }}
          >
            <X aria-hidden /> Clear
          </Button>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-border p-8 text-center text-muted-foreground">
          {found ? "No patient matches that search." : "No patients yet. Register your first patient to begin."}
        </div>
      ) : (
        <PatientResults rows={rows} />
      )}
    </div>
  );
}

function PatientResults({ rows }: { rows: PatientRow[] }) {
  return (
    <>
      {/* Phones: cards */}
      <ul className="flex flex-col gap-2 md:hidden">
        {rows.map((p) => (
          <li key={p.id}>
            <Link href={`/patients/${p.id}`} className="flex items-center gap-3 rounded-xl border border-border p-3 active:bg-secondary">
              <PatientAvatar url={p.photoUrl} size={56} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-lg font-semibold">{p.name}</div>
                <div className="text-muted-foreground">
                  {p.ageSex} · {p.patient_no}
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
            {rows.map((p) => (
              <tr key={p.id} className="relative border-t border-border hover:bg-secondary/50">
                <td className="p-3 whitespace-nowrap">{p.patient_no}</td>
                <td className="p-3 whitespace-nowrap">
                  <Link href={`/patients/${p.id}`} className="flex items-center gap-3 font-semibold after:absolute after:inset-0">
                    <PatientAvatar url={p.photoUrl} size={40} />
                    {p.name}
                  </Link>
                </td>
                <td className="p-3 whitespace-nowrap">{p.ageSex}</td>
                <td className="p-3 whitespace-nowrap">{p.contact || "—"}</td>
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
