import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Download } from "lucide-react";
import { ReportFilters } from "@/components/reports/report-filters";
import { getCurrentProfile } from "@/lib/auth/profile";
import { listDoctors } from "@/lib/consult/data";
import { manilaDate } from "@/lib/patients/patient";
import { loadReport } from "@/lib/reports/data";
import { census, queueStats, revenue, topCounts } from "@/lib/reports/reports";
import { METHOD_LABEL, peso, type PayMethod } from "@/lib/billing/billing";

export const metadata: Metadata = { title: "Reports · DDO Healthcare Clinic" };

export default function ReportsPage({ searchParams }: PageProps<"/reports">) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <h1 className="text-3xl font-bold">Reports</h1>
      <Suspense fallback={<p className="text-muted-foreground">Preparing report…</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function Bars({ rows, money }: { rows: [string, number][]; money?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  if (!rows.length) return <p className="text-muted-foreground">No data in this period.</p>;
  return (
    <ul className="flex flex-col gap-1.5">
      {rows.map(([label, n]) => (
        <li key={label} className="grid grid-cols-[minmax(6rem,40%)_1fr_auto] items-center gap-2">
          <span className="truncate" title={label}>{label}</span>
          <span className="h-3 rounded-full bg-primary" style={{ width: `${Math.max(2, (n / max) * 100)}%` }} />
          <b className="tabular-nums">{money ? peso(n) : n}</b>
        </li>
      ))}
    </ul>
  );
}

function Card({ title, children, wide }: { title: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <section className={wide ? "rounded-xl border border-border p-4 lg:col-span-2" : "rounded-xl border border-border p-4"}>
      <h2 className="mb-3 text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-border p-3">
      <div className="text-sm font-semibold text-muted-foreground">{label}</div>
      <div className="text-2xl font-extrabold tabular-nums">{value}</div>
    </div>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/reports">, "searchParams">) {
  await connection();
  const profile = await getCurrentProfile();
  if (!profile || profile.role === "staff") return <p role="alert">Reports are for doctors and the admin.</p>;
  const sp = await searchParams;
  const today = manilaDate();
  const ok = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const from = ok(sp.from) ? (sp.from as string) : `${today.slice(0, 8)}01`;
  const to = ok(sp.to) ? (sp.to as string) : today;
  const doctorFilter = profile.role === "admin" && typeof sp.doctor === "string" ? sp.doctor : null;
  const [r, doctors] = await Promise.all([loadReport(from, to, doctorFilter), listDoctors()]);
  if (!r) return <p role="alert">Set up your doctor details first (Profile).</p>;

  const c = census(r.visits, r.seenBefore);
  const rev = revenue(r.bills, r.payments);
  const qs = queueStats(r.visits);
  const exportQuery = `from=${from}&to=${to}${r.scope.doctorId && profile.role === "admin" ? `&doctor=${r.scope.doctorId}` : ""}`;

  return (
    <>
      <ReportFilters
        from={from}
        to={to}
        doctor={profile.role === "admin" ? (doctorFilter ?? "") : null}
        doctors={doctors.map((d) => ({ id: d.id, name: d.full_name }))}
      />
      <p className="text-muted-foreground">
        {r.scope.label} · {from} to {to}
      </p>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Consultations" value={c.visits} />
        <Stat label="Patients" value={c.patients} />
        <Stat label="New patients" value={c.newPatients} />
        <Stat label="Returning" value={c.returningPatients} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Patients per day" wide>
          <Bars rows={c.byDay} />
        </Card>
        <Card title="By age group">
          <Bars rows={c.byAgeGroup} />
        </Card>
        <Card title="By sex">
          <Bars rows={c.bySex} />
        </Card>
        <Card title="Top chief complaints">
          <Bars rows={topCounts(r.visits.map((v) => v.chief_complaint), 10)} />
        </Card>
        <Card title="Top diagnoses (ICD-10)">
          <Bars rows={topCounts(r.diagnoses.map((d) => `${d.code} ${d.name}`), 10)} />
        </Card>
        <Card title="Revenue">
          <dl className="grid grid-cols-[1fr_auto] gap-1 text-lg">
            <dt>Professional fees</dt><dd className="text-right font-semibold">{peso(rev.professionalFees)}</dd>
            <dt>Clinic fees</dt><dd className="text-right font-semibold">{peso(rev.clinicFees)}</dd>
            <dt>Other items</dt><dd className="text-right font-semibold">{peso(rev.otherItems)}</dd>
            <dt>Discounts</dt><dd className="text-right font-semibold">− {peso(rev.discounts)}</dd>
            <dt className="border-t border-border pt-1 font-bold">Billed</dt><dd className="border-t border-border pt-1 text-right font-bold">{peso(rev.billed)}</dd>
            <dt className="font-bold">Collected</dt><dd className="text-right font-bold text-primary">{peso(rev.collected)}</dd>
          </dl>
        </Card>
        <Card title="Collections by payment method">
          <Bars money rows={(Object.keys(METHOD_LABEL) as PayMethod[]).map((m) => [METHOD_LABEL[m], rev.byMethod[m]] as [string, number])} />
        </Card>
        <Card title="Queue" wide>
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Average wait" value={`${qs.averageWaitMinutes} min`} />
            <Stat label="Called" value={qs.seen} />
            <Stat label="No-shows" value={qs.noShows} />
          </div>
        </Card>
      </div>

      <section className="flex flex-wrap gap-2">
        <a href={`/api/export/visits?${exportQuery}`} className="flex h-12 items-center gap-2 rounded-lg border border-border px-4 font-semibold">
          <Download className="size-5" aria-hidden /> Download visits (Excel / CSV)
        </a>
        {profile.role === "admin" && (
          <a href={`/api/export/yakap?from=${from}&to=${to}`} className="flex h-12 items-center gap-2 rounded-lg border border-border px-4 font-semibold">
            <Download className="size-5" aria-hidden /> YAKAP data (CSV)
          </a>
        )}
      </section>
      <p className="text-sm text-muted-foreground">For a PDF, use your browser’s Print → Save as PDF on this page.</p>
    </>
  );
}
