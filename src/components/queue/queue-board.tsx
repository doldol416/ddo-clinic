"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, BellRing, Megaphone, Siren, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReasonDialog } from "@/components/ui/reason-dialog";
import { PatientAvatar } from "@/components/patients/patient-avatar";
import { cn } from "@/lib/utils";
import type { QueueEntry } from "@/lib/queue/data";
import { PRIORITY_LABEL, bmi, canBeCalled, queueLabel } from "@/lib/queue/queue";
import {
  backToLine,
  bringBack,
  callNext,
  callThis,
  cancelVisit,
  finishConsult,
  markNoShow,
  markPaidDone,
  movePatient,
  noAnswer,
  setUrgent,
  type ActionResult,
} from "@/app/(clinic)/queue/actions";

type Props = {
  waiting: QueueEntry[];
  inConsult: QueueEntry[];
  finished: (QueueEntry & { noShow: boolean })[];
  isDoctor: boolean;
  doctorNames: Record<string, string>;
};

export function QueueBoard({ waiting, inConsult, finished, isDoctor, doctorNames }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [ask, setAsk] = useState<{ title: string; label: string; run: (r: string) => Promise<ActionResult> } | null>(null);

  function run(action: () => Promise<ActionResult>, after?: (r: ActionResult) => void) {
    setNote(null);
    start(async () => {
      try {
        const r = await action();
        if (!r.ok) setNote({ text: r.error, bad: true });
        else if (r.message) setNote({ text: r.message });
        after?.(r);
        router.refresh();
      } catch {
        setNote({ text: "Could not save. Check your internet and try again.", bad: true });
      }
    });
  }

  const now = inConsult[0];

  return (
    <div className="flex flex-col gap-5">
      {/* Now serving */}
      <section className="flex flex-col gap-4 rounded-2xl bg-primary p-5 text-white md:flex-row md:items-center">
        <div className="flex-1">
          <div className="text-sm font-semibold tracking-widest uppercase opacity-80">Now serving</div>
          {now ? (
            <>
              <div className="font-heading text-5xl font-extrabold">{queueLabel(now.is_priority, now.queue_no)}</div>
              <div className="text-xl font-semibold">{now.patientName}</div>
              <div className="opacity-90">
                {now.chief_complaint}
                {now.doctor_id && doctorNames[now.doctor_id] ? ` · ${doctorNames[now.doctor_id]}` : ""}
              </div>
            </>
          ) : (
            <div className="font-heading text-4xl font-extrabold">—</div>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row md:flex-col">
          {now ? (
            <>
              <Link href={`/visits/${now.id}`} className="flex h-14 items-center justify-center rounded-lg bg-white px-6 text-xl font-semibold text-primary">
                Open consult
              </Link>
              {isDoctor && (
                <Button size="lg" variant="outline" className="text-foreground" disabled={pending} onClick={() => run(() => finishConsult(now.id))}>
                  Done with consult
                </Button>
              )}
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1 text-foreground" disabled={pending} onClick={() => run(() => noAnswer(now.id))}>
                  No answer
                </Button>
                <Button variant="outline" className="flex-1 text-foreground" disabled={pending} onClick={() => run(() => backToLine(now.id))}>
                  Back to line
                </Button>
              </div>
            </>
          ) : (
            <Button
              size="lg"
              className="h-16 bg-white px-8 text-2xl text-primary hover:bg-white/90"
              disabled={pending}
              onClick={() => run(callNext)}
            >
              <Megaphone aria-hidden /> Call next
            </Button>
          )}
        </div>
      </section>

      {note && (
        <p role="alert" className={cn("rounded-xl p-3 text-lg font-medium", note.bad ? "bg-red-50 text-destructive" : "bg-secondary text-primary")}>
          {note.text}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Column title="Waiting" count={waiting.length}>
          {waiting.length === 0 && <Empty>No one is waiting</Empty>}
          {waiting.map((v, i) => (
            <Card key={v.id} v={v}>
              <div className="flex flex-wrap gap-1.5">
                {canBeCalled(v) && !now && (
                  <Button size="sm" className="h-10 px-3 text-base" disabled={pending} onClick={() => run(() => callThis(v.id))}>
                    <BellRing aria-hidden /> Call
                  </Button>
                )}
                {!v.vitals_at && (
                  <Link href={`/visits/${v.id}#vitals`} className="flex h-10 items-center rounded-lg bg-secondary px-3 font-semibold text-primary">
                    Take vitals
                  </Link>
                )}
                <SmallButton disabled={pending} onClick={() => run(() => setUrgent(v.id, !v.urgent))}>
                  <Siren aria-hidden /> {v.urgent ? "Not urgent" : "Urgent"}
                </SmallButton>
                <SmallButton
                  disabled={pending || i === 0}
                  label="Move up"
                  onClick={() => setAsk({ title: "Why move this patient up?", label: "Move up", run: (r) => movePatient(v.id, "up", r) })}
                >
                  <ArrowUp aria-hidden />
                </SmallButton>
                <SmallButton
                  disabled={pending || i === waiting.length - 1}
                  label="Move down"
                  onClick={() => setAsk({ title: "Why move this patient down?", label: "Move down", run: (r) => movePatient(v.id, "down", r) })}
                >
                  <ArrowDown aria-hidden />
                </SmallButton>
                {v.call_count > 0 && (
                  <SmallButton disabled={pending} onClick={() => run(() => markNoShow(v.id))}>
                    No-show
                  </SmallButton>
                )}
                <SmallButton
                  disabled={pending}
                  label="Cancel visit"
                  onClick={() => setAsk({ title: "Why is this visit cancelled?", label: "Cancel visit", run: (r) => cancelVisit(v.id, r) })}
                >
                  <X aria-hidden />
                </SmallButton>
              </div>
            </Card>
          ))}
        </Column>

        <Column title="In consult" count={inConsult.length}>
          {inConsult.length === 0 && <Empty>No patient in consult</Empty>}
          {inConsult.map((v) => (
            <Card key={v.id} v={v} />
          ))}
        </Column>

        <Column title="For billing / done" count={finished.length}>
          {finished.length === 0 && <Empty>None yet today</Empty>}
          {finished.map((v) => (
            <Card key={v.id} v={v} muted>
              <div className="flex flex-wrap gap-1.5">
                {v.status === "for_billing" && (
                  <Link href={`/visits/${v.id}#billing`} className="flex h-10 items-center rounded-lg bg-primary px-3 font-semibold text-white">
                    Bill / pay
                  </Link>
                )}
                {v.status === "for_billing" && (
                  <SmallButton disabled={pending} onClick={() => run(() => markPaidDone(v.id))}>
                    Mark done
                  </SmallButton>
                )}
                {v.noShow && (
                  <SmallButton disabled={pending} onClick={() => run(() => bringBack(v.id))}>
                    Came back — put in line
                  </SmallButton>
                )}
              </div>
            </Card>
          ))}
        </Column>
      </div>

      {ask && (
        <ReasonDialog
          title={ask.title}
          confirmLabel={ask.label}
          onClose={() => setAsk(null)}
          onConfirm={(reason) => {
            const a = ask;
            setAsk(null);
            run(() => a.run(reason));
          }}
        />
      )}
    </div>
  );
}

const STATUS_TAG: Record<string, [string, string]> = {
  waiting: ["Needs vitals", "bg-amber-100 text-amber-800"],
  ready: ["Ready", "bg-secondary text-primary"],
  in_consult: ["In consult", "bg-primary text-white"],
  for_billing: ["For billing", "bg-blue-100 text-blue-800"],
  done: ["Done", "bg-secondary text-primary"],
  no_show: ["No-show", "bg-red-100 text-red-800"],
  cancelled: ["Cancelled", "bg-gray-200 text-gray-700"],
};

function Card({ v, muted, children }: { v: QueueEntry & { noShow?: boolean }; muted?: boolean; children?: React.ReactNode }) {
  const [label, look] = v.noShow ? STATUS_TAG.no_show : STATUS_TAG[v.status];
  const b = bmi(v.weight_kg, v.height_cm);
  return (
    <div className={cn("flex flex-col gap-2 rounded-xl border border-border bg-white p-3", v.urgent && "border-2 border-red-500", muted && "opacity-90")}>
      <div className="flex items-start gap-3">
        <div className="min-w-14 font-heading text-3xl font-extrabold text-primary tabular-nums">{queueLabel(v.is_priority, v.queue_no)}</div>
        <PatientAvatar url={v.photoUrl} size={44} />
        <div className="min-w-0 flex-1">
          <Link href={`/visits/${v.id}`} className="block truncate text-lg font-semibold hover:underline">
            {v.patientName}
          </Link>
          <div className="text-sm text-muted-foreground">{v.ageSex}</div>
          <div className="text-base">{v.chief_complaint}</div>
          {v.allergies && <div className="text-sm font-bold text-destructive">Allergies: {v.allergies}</div>}
          <div className="mt-1 flex flex-wrap gap-1">
            {v.urgent && <Tag look="bg-red-600 text-white">URGENT</Tag>}
            {v.priority_reason && <Tag look="bg-amber-100 text-amber-800">{PRIORITY_LABEL[v.priority_reason]}</Tag>}
            <Tag look={look}>{label}</Tag>
            {v.call_count > 0 && !v.noShow && v.status !== "in_consult" && <Tag look="bg-gray-100 text-gray-700">Called {v.call_count}×</Tag>}
          </div>
          {v.vitals_at && (
            <div className="mt-1 text-sm text-muted-foreground">
              {[
                v.bp_systolic && `BP ${v.bp_systolic}/${v.bp_diastolic}`,
                v.heart_rate && `HR ${v.heart_rate}`,
                v.temp_c && `T ${v.temp_c}°C`,
                v.spo2 && `SpO₂ ${v.spo2}%`,
                b && `BMI ${b}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
          )}
        </div>
      </div>
      {children}
    </div>
  );
}

function Tag({ look, children }: { look: string; children: React.ReactNode }) {
  return <span className={cn("rounded-full px-2 py-0.5 text-xs font-bold", look)}>{children}</span>;
}

function SmallButton({ children, label, ...props }: React.ComponentProps<"button"> & { label?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="flex h-10 items-center gap-1 rounded-lg border border-border px-3 font-semibold disabled:opacity-40 [&_svg]:size-4"
      {...props}
    >
      {children}
    </button>
  );
}

function Column({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-secondary/60 p-3">
      <h2 className="flex justify-between px-1 text-sm font-bold tracking-wide text-muted-foreground uppercase">
        <span>{title}</span>
        <span>{count}</span>
      </h2>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="p-4 text-center text-muted-foreground">{children}</p>;
}
