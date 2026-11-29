import Link from "next/link";
import { Printer } from "lucide-react";
import { DOC_TITLE, rxLine, type RxContent } from "@/lib/consult/consult";
import { getDocs, getHistory, getPatientConsults, listDoctors } from "@/lib/consult/data";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" });

// Doctor-only chart tabs (the database refuses these to staff anyway).
export async function clinicalChartTabs(patientId: string) {
  const [consults, docs, history, doctors] = await Promise.all([
    getPatientConsults(patientId),
    getDocs({ patientId }),
    getHistory(patientId),
    listDoctors(),
  ]);
  const drName = (id: string | null) => {
    const d = doctors.find((x) => x.id === id);
    return d ? `Dr. ${d.full_name}` : "";
  };
  const live = docs.filter((d) => !d.voided);

  return [
    {
      key: "consults",
      label: `Consults (${consults.length})`,
      content: consults.length ? (
        <ul className="flex flex-col gap-3">
          {consults.map((c) => (
            <li key={c.id}>
              <Link href={`/visits/${c.visit_id}`} className="block rounded-xl border border-border p-4 hover:bg-secondary/50">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="text-lg font-semibold">{day(c.created_at)}</span>
                  <span className="text-muted-foreground">{drName(c.doctor_id)}</span>
                </div>
                {c.diagnoses.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {c.diagnoses.map((d) => (
                      <span key={d.code} className="rounded-full bg-secondary px-2 py-0.5 text-sm">
                        <b>{d.code}</b> {d.name}
                      </span>
                    ))}
                  </div>
                )}
                {c.assessment && <p className="mt-1"><b>A:</b> {c.assessment}</p>}
                {c.plan && <p><b>P:</b> {c.plan}</p>}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>No consults yet.</Empty>
      ),
    },
    {
      key: "rx",
      label: `Prescriptions & documents (${live.length})`,
      content: live.length ? (
        <ul className="flex flex-col gap-2">
          {live.map((d) => (
            <li key={d.id} className="flex flex-wrap items-start gap-3 rounded-xl border border-border p-3">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">
                  {DOC_TITLE[d.kind]} · {day(d.created_at)} · {drName(d.doctor_id)}
                </div>
                {d.kind === "rx" && (
                  <ul className="text-muted-foreground">
                    {(d.content as unknown as RxContent).items.map((it, i) => (
                      <li key={i}>
                        {rxLine(it).title} {rxLine(it).quantity}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <Link href={`/print/${d.id}`} className="flex h-10 items-center gap-1 rounded-lg bg-primary px-3 font-semibold text-white">
                <Printer className="size-4" aria-hidden /> Print
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>No prescriptions or documents yet.</Empty>
      ),
    },
    {
      key: "history",
      label: "History",
      content: history ? (
        <div className="flex flex-col gap-3">
        <Link href={`/print/chart/${patientId}`} className="flex h-12 w-fit items-center gap-2 rounded-lg border border-border px-4 font-semibold">
          <Printer className="size-5" aria-hidden /> Print full chart (patient copy)
        </Link>
        <dl className="grid gap-2 rounded-xl border border-border p-4 md:grid-cols-2">
          {(
            [
              ["Past medical", history.past_medical],
              ["Surgical", history.surgical],
              ["Family", history.family],
              ["Social", history.social],
              ["OB-GYN", history.ob_gyn],
              ["Immunizations", history.immunizations],
              ["Current medicines", history.current_meds],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="whitespace-pre-wrap">{v || "—"}</dd>
            </div>
          ))}
        </dl>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Link href={`/print/chart/${patientId}`} className="flex h-12 w-fit items-center gap-2 rounded-lg border border-border px-4 font-semibold">
            <Printer className="size-5" aria-hidden /> Print full chart (patient copy)
          </Link>
          <Empty>No history recorded yet. It is filled in during a consult.</Empty>
        </div>
      ),
    },
  ];
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-border p-8 text-center text-muted-foreground">{children}</div>;
}
