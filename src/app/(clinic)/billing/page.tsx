import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { Printer } from "lucide-react";
import { DatePicker } from "@/components/billing/date-picker";
import { METHOD_LABEL, billStatus, peso, totalsByMethod, type PayMethod } from "@/lib/billing/billing";
import { paymentsOn, unpaidBills } from "@/lib/billing/data";
import { manilaDate } from "@/lib/patients/patient";
import { getCurrentProfile } from "@/lib/auth/profile";

export const metadata: Metadata = { title: "Billing · DDO Healthcare Clinic" };

export default function BillingPage({ searchParams }: PageProps<"/billing">) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <h1 className="text-3xl font-bold">Billing</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/billing">, "searchParams">) {
  await connection(); // uses today's date
  const sp = await searchParams;
  const today = manilaDate();
  const raw = typeof sp.date === "string" ? sp.date : today;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : today;
  const [payments, open, profile] = await Promise.all([paymentsOn(date), unpaidBills(), getCurrentProfile()]);
  const t = totalsByMethod(payments);
  const live = payments.filter((p) => !p.voided);

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <DatePicker value={date} />
        <Link href={`/print/day/${date}`} className="flex h-12 items-center gap-2 rounded-lg border border-border px-4 font-semibold">
          <Printer className="size-5" aria-hidden /> Print end-of-day count
        </Link>
      </div>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {(Object.keys(METHOD_LABEL) as PayMethod[]).map((m) => (
          <div key={m} className="rounded-xl border border-border p-3">
            <div className="text-sm font-semibold text-muted-foreground">{METHOD_LABEL[m]}</div>
            <div className="text-2xl font-bold">{peso(t[m])}</div>
          </div>
        ))}
        <div className="rounded-xl bg-primary p-3 text-white">
          <div className="text-sm font-semibold opacity-80">Total collected</div>
          <div className="text-2xl font-bold">{peso(t.total)}</div>
        </div>
      </section>

      <section className="rounded-xl border border-border p-4">
        <h2 className="mb-2 text-xl font-bold">Payments on {date} ({live.length})</h2>
        {payments.length === 0 ? (
          <p className="text-muted-foreground">No payments recorded.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {payments.map((p) => (
              <li key={p.id} className={p.voided ? "text-muted-foreground line-through" : ""}>
                <Link href={`/visits/${p.visit_id}#billing`} className="hover:underline">
                  {new Date(p.paid_at).toLocaleTimeString("en-PH", { timeStyle: "short", timeZone: "Asia/Manila" })} · {p.patientName} · {peso(p.amount)} ·{" "}
                  {METHOD_LABEL[p.method]}
                  {p.reference ? ` · Ref ${p.reference}` : ""} · slip {String(p.slip_no).padStart(6, "0")}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-border p-4">
        <h2 className="mb-2 text-xl font-bold">Unpaid / partly paid ({open.length})</h2>
        {open.length === 0 ? (
          <p className="text-muted-foreground">Everything is paid.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {open.map((b) => (
              <li key={b.id}>
                <Link href={`/visits/${b.visit_id}#billing`} className="font-semibold text-primary hover:underline">
                  {b.visit_date} · {b.patientName} · balance {peso(billStatus(b.total, b.payments).balance)}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      {profile?.role === "staff" && <p className="text-sm text-muted-foreground">Reports with doctor shares are on the Reports page (doctors).</p>}
    </>
  );
}
