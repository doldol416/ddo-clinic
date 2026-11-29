import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { DayPanel } from "@/components/calendar/day-panel";
import { LiveRefresh } from "@/components/queue/live-refresh";
import { appointmentsBetween, daysOffBetween } from "@/lib/calendar/data";
import { listDoctors } from "@/lib/consult/data";
import { getClinicSettings } from "@/lib/queue/data";
import { manilaDate } from "@/lib/patients/patient";
import { slotTimes } from "@/lib/billing/billing";

export const metadata: Metadata = { title: "Calendar · DDO Healthcare Clinic" };

export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <h1 className="text-3xl font-bold">Calendar</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

async function Content({ searchParams }: Pick<PageProps<"/calendar">, "searchParams">) {
  await connection(); // uses today's date
  const sp = await searchParams;
  const today = manilaDate();
  const day = typeof sp.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) ? sp.day : today;
  const [y, m] = day.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const startPad = first.getUTCDay();
  const from = ymd(y, m, 1);
  const to = ymd(y, m, daysInMonth);
  const prev = m === 1 ? ymd(y - 1, 12, 1) : ymd(y, m - 1, 1);
  const next = m === 12 ? ymd(y + 1, 1, 1) : ymd(y, m + 1, 1);

  const [appts, offs, doctors, settings] = await Promise.all([
    appointmentsBetween(from, to),
    daysOffBetween(from, to),
    listDoctors(),
    getClinicSettings(),
  ]);
  const byDay = new Map<string, number>();
  for (const a of appts) if (a.status === "booked" || a.status === "arrived") byDay.set(a.appt_date, (byDay.get(a.appt_date) ?? 0) + 1);
  const offDays = new Set(offs.filter((o) => !o.doctor_id).map((o) => o.off_date));
  const slots = offDays.has(day) ? [] : slotTimes(settings.hours[new Date(`${day}T12:00:00Z`).getUTCDay()]);

  return (
    <>
      <LiveRefresh table="appointments" />
      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <section className="rounded-xl border border-border p-3">
          <div className="mb-2 flex items-center justify-between">
            <Link href={`/calendar?day=${prev}`} aria-label="Previous month" className="rounded-lg p-2 hover:bg-secondary"><ChevronLeft /></Link>
            <h2 className="text-xl font-bold">
              {first.toLocaleDateString("en-PH", { month: "long", year: "numeric", timeZone: "UTC" })}
            </h2>
            <Link href={`/calendar?day=${next}`} aria-label="Next month" className="rounded-lg p-2 hover:bg-secondary"><ChevronRight /></Link>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="text-xs font-bold text-muted-foreground uppercase">{d}</div>
            ))}
            {Array.from({ length: startPad }, (_, i) => <div key={`p${i}`} />)}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const d = ymd(y, m, i + 1);
              const n = byDay.get(d) ?? 0;
              return (
                <Link
                  key={d}
                  href={`/calendar?day=${d}`}
                  className={cn(
                    "flex aspect-square flex-col items-center justify-center rounded-lg border border-border text-lg hover:bg-secondary sm:aspect-auto sm:h-16",
                    d === today && "border-2 border-primary",
                    d === day && "bg-secondary font-bold",
                    offDays.has(d) && "bg-red-50 text-red-800",
                  )}
                >
                  {i + 1}
                  {n > 0 && <span className="rounded-full bg-primary px-1.5 text-xs font-bold text-white">{n}</span>}
                </Link>
              );
            })}
          </div>
          <Link href="/calendar" className="mt-2 inline-block font-semibold text-primary">Today</Link>
        </section>
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">
            {new Date(`${day}T00:00:00+08:00`).toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric", timeZone: "Asia/Manila" })}
          </h2>
          <DayPanel
            date={day}
            isToday={day === today}
            appointments={appts.filter((a) => a.appt_date === day)}
            daysOff={offs.filter((o) => o.off_date === day)}
            doctors={doctors.filter((d) => d.active).map((d) => ({ id: d.id, full_name: d.full_name }))}
            slots={slots}
          />
        </section>
      </div>
    </>
  );
}
