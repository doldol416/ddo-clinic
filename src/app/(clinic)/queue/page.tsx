import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { LiveRefresh } from "@/components/queue/live-refresh";
import { QueueBoard } from "@/components/queue/queue-board";
import { EarlierVisits } from "@/components/queue/earlier-visits";
import { getCurrentProfile } from "@/lib/auth/profile";
import { getProfileNames, getTodayQueue, getUnfinishedEarlier } from "@/lib/queue/data";
import { isNoShow, orderQueue } from "@/lib/queue/queue";

export const metadata: Metadata = { title: "Queue · DDO Healthcare Clinic" };

export default function QueuePage() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Queue</h1>
          <p className="text-muted-foreground">Urgent first, then priority (senior, PWD, pregnant), then by arrival.</p>
        </div>
        <Link href="/patients" className={cn(buttonVariants({ size: "lg" }))}>
          <UserPlus aria-hidden /> Add patient to queue
        </Link>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Loading the queue…</p>}>
        <Board />
      </Suspense>
    </div>
  );
}

async function Board() {
  const [profile, entries, names, earlier] = await Promise.all([
    getCurrentProfile(),
    getTodayQueue(),
    getProfileNames(),
    getUnfinishedEarlier(),
  ]);
  const q = splitQueue(entries);
  const isDoctor = profile?.role === "admin" || profile?.role === "doctor";
  return (
    <>
      <LiveRefresh />
      <QueueBoard
        waiting={q.waiting}
        inConsult={q.inConsult}
        finished={q.finished}
        isDoctor={isDoctor}
        doctorNames={names}
      />
      {earlier.length > 0 && <EarlierVisits visits={earlier} />}
    </>
  );
}

// Order the line as of right now (urgent → priority → arrival; no-shows move to finished).
function splitQueue(entries: Awaited<ReturnType<typeof getTodayQueue>>) {
  const now = Date.now();
  const q = orderQueue(entries, now);
  const finished = q.finished.filter((v) => v.status !== "cancelled");
  return { ...q, finished: finished.map((v) => ({ ...v, noShow: isNoShow(v, now) })) };
}
