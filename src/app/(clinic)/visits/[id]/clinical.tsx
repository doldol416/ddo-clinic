import { ConsultPanel } from "@/components/consult/consult-panel";
import { getCurrentProfile } from "@/lib/auth/profile";
import type { QueueEntry } from "@/lib/queue/data";
import { bmi } from "@/lib/queue/queue";
import type { RxItem } from "@/lib/consult/consult";
import { getActingDoctor, getConsult, getDocs, getDrugs, getHistory, getIcdFavourites } from "@/lib/consult/data";
import { BillingSection } from "./billing";

// Doctor-only consult; billing below it (billing is for everyone).
export async function VisitClinicalSections({ visit, isClinician }: { visit: QueueEntry; isClinician: boolean }) {
  return (
    <>
      {isClinician && <Consult visit={visit} />}
      <BillingSection visit={visit} />
    </>
  );
}

async function Consult({ visit }: { visit: QueueEntry }) {
  const [profile, acting, consult, history, visitDocs, patientDocs, favourites, drugs] = await Promise.all([
    getCurrentProfile(),
    getActingDoctor(),
    getConsult(visit.id),
    getHistory(visit.patient_id),
    getDocs({ visitId: visit.id }),
    getDocs({ patientId: visit.patient_id }),
    getIcdFavourites(),
    getDrugs(),
  ]);
  const lastRx = patientDocs.find((d) => d.kind === "rx" && !d.voided);
  const b = bmi(visit.weight_kg, visit.height_cm);
  const vitalsText = [
    visit.bp_systolic && `BP ${visit.bp_systolic}/${visit.bp_diastolic} mmHg`,
    visit.heart_rate && `HR ${visit.heart_rate}/min`,
    visit.resp_rate && `RR ${visit.resp_rate}/min`,
    visit.temp_c && `Temp ${visit.temp_c}°C`,
    visit.spo2 && `SpO2 ${visit.spo2}%`,
    visit.weight_kg && `Wt ${visit.weight_kg} kg`,
    visit.height_cm && `Ht ${visit.height_cm} cm`,
    b && `BMI ${b}`,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <ConsultPanel
      visitId={visit.id}
      patientId={visit.patient_id}
      status={visit.status}
      acting={{ ...acting, isShared: Boolean(profile?.isShared) }}
      consult={consult}
      history={history}
      docs={visitDocs}
      favourites={favourites}
      drugs={drugs}
      defaults={{
        dxText: (consult?.diagnoses ?? []).map((d) => `${d.code} ${d.name}`).join("; ") || (consult?.assessment ?? ""),
        vitalsText,
        history: [visit.chief_complaint, consult?.hpi].filter(Boolean).join(". "),
        pe: consult?.physical_exam ?? "",
        visitDate: visit.visit_date,
        followUp: consult?.follow_up_date ?? "",
        lastRx: lastRx ? ((lastRx.content as { items?: RxItem[] }).items ?? null) : null,
      }}
    />
  );
}
