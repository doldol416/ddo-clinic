// Queue rules (pure functions, unit-tested). SPEC: urgent first, then priority
// (senior 60+, PWD, pregnant), then everyone else by arrival. Only patients with
// vitals done ("ready") can be called — except urgent ones.

export type VisitStatus = "waiting" | "ready" | "in_consult" | "for_billing" | "done" | "no_show" | "cancelled";

export type QueueVisit = {
  id: string;
  status: VisitStatus;
  urgent: boolean;
  is_priority: boolean;
  queue_no: number;
  sort_key: number;
  call_count: number;
  first_called_at: string | null;
};

export const NO_SHOW_MINUTES = 30;
export const CALLS_BEFORE_END_OF_LINE = 3;

export function queueLabel(isPriority: boolean, no: number): string {
  return isPriority ? `P-${String(no).padStart(2, "0")}` : String(no).padStart(3, "0");
}

export function bmi(weightKg: number | null | undefined, heightCm: number | null | undefined): number | null {
  if (!weightKg || !heightCm) return null;
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

export type PriorityReason = "senior" | "pwd" | "pregnant";
export const PRIORITY_LABEL: Record<PriorityReason, string> = { senior: "Senior", pwd: "PWD", pregnant: "Pregnant" };

export function priorityFor(age: number | null, flags: { pwd: boolean; pregnant: boolean }): PriorityReason | null {
  if (age !== null && age >= 60) return "senior";
  if (flags.pwd) return "pwd";
  if (flags.pregnant) return "pregnant";
  return null;
}

export function isNoShow(v: QueueVisit, now: number): boolean {
  if (v.status === "no_show") return true;
  if (!(v.status === "waiting" || v.status === "ready")) return false;
  if (!v.call_count || !v.first_called_at) return false;
  return now - Date.parse(v.first_called_at) >= NO_SHOW_MINUTES * 60_000;
}

const groupRank = (v: QueueVisit) => (v.urgent ? 0 : v.is_priority ? 1 : 2);

export function orderQueue<T extends QueueVisit>(visits: T[], now: number) {
  const waiting = visits
    .filter((v) => (v.status === "waiting" || v.status === "ready") && !isNoShow(v, now))
    .sort((a, b) => groupRank(a) - groupRank(b) || a.sort_key - b.sort_key || a.queue_no - b.queue_no);
  const inConsult = visits.filter((v) => v.status === "in_consult");
  const finished = visits.filter(
    (v) => ["for_billing", "done", "no_show", "cancelled"].includes(v.status) || isNoShow(v, now),
  );
  return { waiting, inConsult, finished };
}

export function canBeCalled(v: QueueVisit): boolean {
  return v.status === "ready" || (v.urgent && v.status === "waiting");
}

export function nextToCall<T extends QueueVisit>(orderedWaiting: T[]): T | null {
  return orderedWaiting.find(canBeCalled) ?? null;
}

// ---- Clinic hours ----
export type DayHours = { open: boolean; opens: string; closes: string };

function manilaParts(now: Date) {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => f.find((p) => p.type === t)!.value;
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { day, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}
const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

// Is the clinic taking walk-ins right now? (Staff may still override with a reason.)
export function checkInWindow(
  hours: DayHours[],
  cutoffMinutes: number,
  now: Date = new Date(),
): { state: "open" | "past_cutoff" | "closed"; closes?: string } {
  const { day, minutes } = manilaParts(now);
  const today = hours[day];
  if (!today?.open) return { state: "closed" };
  const opens = toMinutes(today.opens);
  const closes = toMinutes(today.closes);
  if (minutes < opens || minutes >= closes) return { state: "closed", closes: today.closes };
  if (minutes >= closes - cutoffMinutes) return { state: "past_cutoff", closes: today.closes };
  return { state: "open", closes: today.closes };
}
