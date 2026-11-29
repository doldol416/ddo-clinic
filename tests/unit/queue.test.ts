import { describe, expect, test } from "vitest";
import {
  bmi,
  checkInWindow,
  isNoShow,
  nextToCall,
  orderQueue,
  priorityFor,
  queueLabel,
  type QueueVisit,
} from "@/lib/queue/queue";

const T0 = Date.parse("2026-11-30T09:00:00+08:00");
const v = (over: Partial<QueueVisit>): QueueVisit => ({
  id: Math.random().toString(36).slice(2),
  status: "waiting",
  urgent: false,
  is_priority: false,
  queue_no: 1,
  sort_key: T0 / 1000,
  call_count: 0,
  first_called_at: null,
  ...over,
});

describe("queueLabel", () => {
  test("regular numbers have 3 digits", () => expect(queueLabel(false, 7)).toBe("007"));
  test("priority numbers start with P", () => expect(queueLabel(true, 3)).toBe("P-03"));
});

describe("bmi", () => {
  test("weight / height²", () => expect(bmi(70, 175)).toBe(22.9));
  test("missing values", () => expect(bmi(null, 170)).toBeNull());
});

describe("priorityFor", () => {
  test("60 and over is senior automatically", () => expect(priorityFor(60, { pwd: false, pregnant: false })).toBe("senior"));
  test("PWD", () => expect(priorityFor(30, { pwd: true, pregnant: false })).toBe("pwd"));
  test("pregnant", () => expect(priorityFor(25, { pwd: false, pregnant: true })).toBe("pregnant"));
  test("everyone else is regular", () => expect(priorityFor(59, { pwd: false, pregnant: false })).toBeNull());
});

describe("orderQueue", () => {
  test("urgent first, then priority, then regular by arrival", () => {
    const regEarly = v({ queue_no: 1, sort_key: 100 });
    const regLate = v({ queue_no: 2, sort_key: 200 });
    const prio = v({ is_priority: true, sort_key: 300 });
    const urgent = v({ urgent: true, sort_key: 400 });
    expect(orderQueue([regLate, prio, regEarly, urgent], T0).waiting.map((x) => x.id)).toEqual([
      urgent.id,
      prio.id,
      regEarly.id,
      regLate.id,
    ]);
  });
  test("splits into waiting, in consult and finished", () => {
    const q = orderQueue(
      [v({ status: "ready" }), v({ status: "in_consult" }), v({ status: "for_billing" }), v({ status: "done" })],
      T0,
    );
    expect([q.waiting.length, q.inConsult.length, q.finished.length]).toEqual([1, 1, 2]);
  });
  test("a patient called 30+ minutes ago without answering counts as no-show", () => {
    const gone = v({ status: "ready", call_count: 1, first_called_at: new Date(T0 - 31 * 60_000).toISOString() });
    const q = orderQueue([gone], T0);
    expect(q.waiting).toHaveLength(0);
    expect(q.finished[0].id).toBe(gone.id);
  });
});

describe("isNoShow", () => {
  test("not yet 30 minutes", () =>
    expect(isNoShow(v({ call_count: 2, first_called_at: new Date(T0 - 29 * 60_000).toISOString() }), T0)).toBe(false));
  test("never called", () => expect(isNoShow(v({}), T0)).toBe(false));
});

describe("nextToCall", () => {
  test("skips patients whose vitals are not done yet", () => {
    const notReady = v({ status: "waiting", sort_key: 1 });
    const ready = v({ status: "ready", sort_key: 2 });
    expect(nextToCall(orderQueue([notReady, ready], T0).waiting)?.id).toBe(ready.id);
  });
  test("urgent patients can be called before vitals", () => {
    const urgent = v({ status: "waiting", urgent: true });
    expect(nextToCall(orderQueue([urgent, v({ status: "ready" })], T0).waiting)?.id).toBe(urgent.id);
  });
  test("nobody ready", () => expect(nextToCall([v({ status: "waiting" })])).toBeNull());
});

describe("checkInWindow", () => {
  const hours = Array.from({ length: 7 }, (_, d) => ({ open: d !== 0, opens: "08:00", closes: "17:00" }));
  const at = (iso: string) => new Date(iso);
  test("open during hours", () => expect(checkInWindow(hours, 30, at("2026-11-30T10:00:00+08:00")).state).toBe("open"));
  test("past the walk-in cut-off", () =>
    expect(checkInWindow(hours, 30, at("2026-11-30T16:40:00+08:00")).state).toBe("past_cutoff"));
  test("closed on Sunday", () => expect(checkInWindow(hours, 30, at("2026-11-29T10:00:00+08:00")).state).toBe("closed"));
  test("before opening counts as closed", () =>
    expect(checkInWindow(hours, 30, at("2026-11-30T07:00:00+08:00")).state).toBe("closed"));
});
