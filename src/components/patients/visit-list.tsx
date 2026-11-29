import Link from "next/link";
import type { Visit } from "@/lib/queue/data";
import { bmi } from "@/lib/queue/queue";

// The patient's visits, newest first (timeline on the chart).
export function VisitList({ visits }: { visits: Visit[] }) {
  if (visits.length === 0) {
    return <div className="rounded-xl border border-border p-8 text-center text-muted-foreground">No visits yet. Use “Add to queue” to start one.</div>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {visits.map((v) => {
        const b = bmi(v.weight_kg, v.height_cm);
        const vit = [
          v.bp_systolic && `BP ${v.bp_systolic}/${v.bp_diastolic}`,
          v.heart_rate && `HR ${v.heart_rate}`,
          v.resp_rate && `RR ${v.resp_rate}`,
          v.temp_c && `T ${v.temp_c}°C`,
          v.spo2 && `SpO₂ ${v.spo2}%`,
          v.weight_kg && `Wt ${v.weight_kg} kg`,
          b && `BMI ${b}`,
        ].filter(Boolean);
        return (
          <li key={v.id}>
            <Link href={`/visits/${v.id}`} className="block rounded-xl border border-border p-4 hover:bg-secondary/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-lg font-semibold">
                  {new Date(v.visit_date + "T00:00:00+08:00").toLocaleDateString("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" })}
                </span>
                <span className="text-sm font-semibold text-muted-foreground uppercase">{v.status.replace("_", " ")}</span>
              </div>
              <div className="text-lg">{v.chief_complaint}</div>
              {vit.length > 0 && <div className="mt-1 text-muted-foreground">{vit.join(" · ")}</div>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
