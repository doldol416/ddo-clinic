"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FilePlus2, Printer, Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DOC_TITLE, type Diagnosis, type DocKind } from "@/lib/consult/consult";
import type { Consult, ConsultDoc, Doctor, Drug, History } from "@/lib/consult/data";
import { pickCoverDoctor, switchCoverDoctor, voidDoc } from "@/app/(clinic)/visits/[id]/consult-actions";
import { finishConsult } from "@/app/(clinic)/queue/actions";
import { ConsultForm, HistoryForm, Msg } from "./consult-form";
import { DocEditor, type DocDefaults } from "./doc-editor";

type Props = {
  visitId: string;
  patientId: string;
  status: string;
  acting: { doctor: Doctor | null; needsPick: boolean; covers: Doctor[]; isShared: boolean };
  consult: Consult | null;
  history: History | null;
  docs: ConsultDoc[];
  favourites: Diagnosis[];
  drugs: Drug[];
  defaults: DocDefaults;
};

export function ConsultPanel(p: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState<DocKind | null>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, ok?: string) =>
    start(async () => {
      const r = await fn().catch(() => ({ ok: false, error: "Check your internet." }));
      setMsg(r.ok ? (ok ? { text: ok } : null) : { text: r.error ?? "Could not save.", bad: true });
      router.refresh();
    });

  if (p.acting.needsPick) {
    return (
      <section className="flex flex-col gap-3 rounded-xl border-2 border-primary p-4">
        <h2 className="text-xl font-bold">Which doctor are you?</h2>
        <p className="text-muted-foreground">Your name goes on this patient’s consult, prescriptions and certificates.</p>
        {p.acting.covers.length === 0 && <p>No cover doctors are set up yet. Ask Dr. Ocampo to add you in Settings → Doctors.</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          {p.acting.covers.map((d) => (
            <Button key={d.id} size="lg" variant="outline" disabled={pending} onClick={() => act(() => pickCoverDoctor(d.id))}>
              Dr. {d.full_name}
            </Button>
          ))}
        </div>
        <Msg m={msg} />
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-secondary p-3">
        <span className="flex items-center gap-2 text-lg font-semibold">
          <Stethoscope aria-hidden className="text-primary" />
          {p.acting.doctor ? `Dr. ${p.acting.doctor.full_name}` : "Doctor details not set up"}
        </span>
        <div className="flex gap-2">
          {p.acting.isShared && (
            <Button variant="outline" disabled={pending} onClick={() => act(async () => (await switchCoverDoctor(), { ok: true }))}>
              Not you? Switch doctor
            </Button>
          )}
          {!p.acting.doctor && !p.acting.isShared && (
            <Link href="/profile" className="flex h-12 items-center rounded-lg bg-primary px-4 font-semibold text-white">
              Set up my doctor details
            </Link>
          )}
          {p.status === "in_consult" && (
            <Button disabled={pending} onClick={() => act(() => finishConsult(p.visitId), "Done — the patient goes to billing.")}>
              Done with consult
            </Button>
          )}
        </div>
      </div>
      <Msg m={msg} />

      <details className="rounded-xl border border-border p-4" open={!p.history}>
        <summary className="cursor-pointer text-xl font-bold">Medical history</summary>
        <div className="mt-3">
          <HistoryForm patientId={p.patientId} initial={p.history} />
        </div>
      </details>

      <div className="rounded-xl border border-border p-4">
        <h2 className="mb-3 text-xl font-bold">Consult</h2>
        <ConsultForm visitId={p.visitId} initial={p.consult} favourites={p.favourites} />
      </div>

      <div id="documents" className="flex flex-col gap-3 rounded-xl border border-border p-4">
        <h2 className="text-xl font-bold">Prescriptions and documents</h2>
        {p.docs.length > 0 && (
          <ul className="flex flex-col gap-2">
            {p.docs.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-2">
                <span className={d.voided ? "flex-1 text-muted-foreground line-through" : "flex-1 font-semibold"}>
                  {DOC_TITLE[d.kind]} · {new Date(d.created_at).toLocaleTimeString("en-PH", { timeStyle: "short", timeZone: "Asia/Manila" })}
                </span>
                {!d.voided && (
                  <>
                    <Link href={`/print/${d.id}`} className="flex h-10 items-center gap-1 rounded-lg bg-primary px-3 font-semibold text-white">
                      <Printer className="size-4" aria-hidden /> Print
                    </Link>
                    <Button variant="outline" size="sm" className="h-10" disabled={pending} onClick={() => act(() => voidDoc(d.id), "Document cancelled.")}>
                      Cancel it
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        {editing ? (
          <DocEditor visitId={p.visitId} kind={editing} drugs={p.drugs} defaults={p.defaults} onClose={() => setEditing(null)} />
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {(Object.keys(DOC_TITLE) as DocKind[]).map((k) => (
              <Button key={k} variant="outline" size="lg" disabled={!p.acting.doctor} onClick={() => setEditing(k)}>
                <FilePlus2 aria-hidden /> {DOC_TITLE[k]}
              </Button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
