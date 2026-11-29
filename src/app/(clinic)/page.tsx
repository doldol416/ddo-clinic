import { Suspense } from "react";
import Link from "next/link";
import { CalendarDays, ListOrdered, Search, UserPlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { SignOutButton } from "@/components/sign-out-button";
import { LiveRefresh } from "@/components/queue/live-refresh";
import { getCurrentProfile } from "@/lib/auth/profile";
import { roleLabel } from "@/lib/auth/roles";
import { getTodayQueue } from "@/lib/queue/data";
import { orderQueue, queueLabel } from "@/lib/queue/queue";
import { appointmentsBetween } from "@/lib/calendar/data";
import { manilaDate } from "@/lib/patients/patient";
import { METHOD_LABEL, peso, totalsByMethod, type PayMethod } from "@/lib/billing/billing";
import { paymentsOn, unpaidBills } from "@/lib/billing/data";
import { getActingDoctor } from "@/lib/consult/data";
import { createClient } from "@/lib/supabase/server";

export default function Dashboard() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Content />
      </Suspense>
    </div>
  );
}

function Tile({ label, value, strong }: { label: string; value: string | number; strong?: boolean }) {
  return (
    <div className={cn("rounded-xl border border-border p-4", strong && "border-primary bg-primary text-white")}>
      <div className={cn("text-sm font-semibold", strong ? "opacity-80" : "text-muted-foreground")}>{label}</div>
      <div className="text-3xl font-extrabold tabular-nums">{value}</div>
    </div>
  );
}

// The line as of now (kept out of the component body: it reads the clock).
function todaysLine(entries: Awaited<ReturnType<typeof getTodayQueue>>) {
  return orderQueue(entries, Date.now());
}

async function Content() {
  const profile = await getCurrentProfile();
  if (!profile) {
    return (
      <section className="flex flex-col gap-6">
        <p>Your account has no role yet. Please ask Dr. Ocampo to set it up.</p>
        <SignOutButton />
      </section>
    );
  }
  const today = manilaDate();
  const [entries, appts] = await Promise.all([getTodayQueue(), appointmentsBetween(today, today)]);
  const q = todaysLine(entries);
  const seen = entries.filter((v) => v.status === "for_billing" || v.status === "done").length;
  const bookedToday = appts.filter((a) => a.status === "booked" || a.status === "arrived");

  return (
    <>
      <LiveRefresh />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Welcome, {profile.fullName || "friend"}</h1>
          <p className="text-muted-foreground">
            {roleLabel(profile.role)} ·{" "}
            {new Date(`${today}T12:00:00+08:00`).toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric", timeZone: "Asia/Manila" })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/patients/new" className={cn(buttonVariants({ size: "lg" }))}>
            <UserPlus aria-hidden /> Register patient
          </Link>
          <Link href="/patients" className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
            <Search aria-hidden /> Find patient
          </Link>
        </div>
      </div>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Waiting" value={q.waiting.length} />
        <Tile label="In consult" value={q.inConsult.length} />
        <Tile label="Seen today" value={seen} />
        <Tile label="Appointments today" value={bookedToday.length} />
      </section>

      {profile.role === "admin" && <AdminMoney today={today} />}
      {profile.role === "doctor" && <DoctorMoney today={today} />}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="flex flex-col gap-3 rounded-2xl bg-primary p-5 text-white">
          <div className="text-sm font-semibold tracking-widest uppercase opacity-80">Now serving</div>
          {q.inConsult[0] ? (
            <>
              <div className="font-heading text-5xl font-extrabold">{queueLabel(q.inConsult[0].is_priority, q.inConsult[0].queue_no)}</div>
              <div className="text-xl font-semibold">{q.inConsult[0].patientName}</div>
            </>
          ) : (
            <div className="font-heading text-4xl font-extrabold">—</div>
          )}
          <Link href="/queue" className="flex h-12 w-fit items-center gap-2 rounded-lg bg-white px-4 font-semibold text-primary">
            <ListOrdered aria-hidden /> Open queue
          </Link>
        </section>

        <section className="rounded-xl border border-border p-4">
          <h2 className="mb-2 text-xl font-bold">Next in line</h2>
          {q.waiting.length === 0 ? (
            <p className="text-muted-foreground">No one is waiting.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {q.waiting.slice(0, 6).map((v) => (
                <li key={v.id}>
                  <Link href={`/visits/${v.id}`} className="flex gap-3 hover:underline">
                    <b className="w-12 text-primary">{queueLabel(v.is_priority, v.queue_no)}</b>
                    <span className="flex-1">{v.patientName}</span>
                    <span className="text-sm text-muted-foreground">{v.urgent ? "URGENT" : v.status === "ready" ? "Ready" : "Needs vitals"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-border p-4 lg:col-span-2">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xl font-bold">Today’s appointments</h2>
            <Link href="/calendar" className="flex items-center gap-1 font-semibold text-primary">
              <CalendarDays className="size-5" aria-hidden /> Calendar
            </Link>
          </div>
          {bookedToday.length === 0 ? (
            <p className="text-muted-foreground">No appointments today.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {bookedToday.map((a) => (
                <li key={a.id} className="flex gap-3">
                  <b className="w-14 text-primary">{a.appt_time}</b>
                  <span className="flex-1">{a.displayName}</span>
                  <span className="text-sm text-muted-foreground">{a.status === "arrived" ? "Arrived" : a.reason}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="md:hidden">
        <SignOutButton />
      </div>
    </>
  );
}

async function AdminMoney({ today }: { today: string }) {
  const [payments, open] = await Promise.all([paymentsOn(today), unpaidBills()]);
  const t = totalsByMethod(payments);
  const owed = open.reduce((s, b) => s + b.total - b.payments.filter((p) => !p.voided).reduce((x, p) => x + p.amount, 0), 0);
  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-6">
      <Tile label="Collected today" value={peso(t.total)} strong />
      {(Object.keys(METHOD_LABEL) as PayMethod[]).map((m) => (
        <Tile key={m} label={METHOD_LABEL[m]} value={peso(t[m])} />
      ))}
      <Tile label="Unpaid balances" value={peso(owed)} />
    </section>
  );
}

// A doctor sees only their own numbers (SPEC).
async function DoctorMoney({ today }: { today: string }) {
  const acting = await getActingDoctor();
  if (!acting.doctor) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("bills")
    .select("professional_fee, visits!inner(visit_date)")
    .eq("doctor_id", acting.doctor.id)
    .eq("visits.visit_date", today);
  const pf = (data ?? []).reduce((s, b) => s + Number(b.professional_fee), 0);
  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Tile label="My patients billed today" value={(data ?? []).length} />
      <Tile label="My professional fees today" value={peso(pf)} strong />
    </section>
  );
}
