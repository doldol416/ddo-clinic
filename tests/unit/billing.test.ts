import { describe, expect, test } from "vitest";
import { billStatus, bookedSortKey, computeBill, parseMoney, slotTimes, totalsByMethod, peso } from "@/lib/billing/billing";

describe("computeBill", () => {
  test("PF + clinic fee + other items", () =>
    expect(computeBill({ pf: 400, clinicFee: 150, others: [{ desc: "Med cert", amount: 100 }], discountType: "none", otherDiscount: 0 })).toEqual({
      subtotal: 650,
      discount: 0,
      total: 650,
    }));
  test("Senior / PWD get 20% off", () =>
    expect(computeBill({ pf: 400, clinicFee: 150, others: [], discountType: "senior", otherDiscount: 0 })).toEqual({
      subtotal: 550,
      discount: 110,
      total: 440,
    }));
  test("another discount is a peso amount, never more than the bill", () =>
    expect(computeBill({ pf: 100, clinicFee: 0, others: [], discountType: "other", otherDiscount: 500 }).total).toBe(0));
  test("rounds to centavos", () =>
    expect(computeBill({ pf: 333.33, clinicFee: 0, others: [], discountType: "pwd", otherDiscount: 0 }).discount).toBe(66.67));
});

describe("billStatus", () => {
  test("unpaid", () => expect(billStatus(500, [])).toEqual({ status: "unpaid", paid: 0, balance: 500 }));
  test("partial", () => expect(billStatus(500, [{ amount: 200, voided: false }])).toEqual({ status: "partial", paid: 200, balance: 300 }));
  test("paid (cancelled payments don't count)", () =>
    expect(billStatus(500, [{ amount: 500, voided: false }, { amount: 500, voided: true }])).toEqual({ status: "paid", paid: 500, balance: 0 }));
  test("a free consult is paid", () => expect(billStatus(0, []).status).toBe("paid"));
});

describe("totalsByMethod", () => {
  test("end-of-day count by payment method", () =>
    expect(
      totalsByMethod([
        { amount: 500, method: "cash", voided: false },
        { amount: 300, method: "gcash", voided: false },
        { amount: 200, method: "cash", voided: false },
        { amount: 999, method: "cash", voided: true },
      ]),
    ).toEqual({ cash: 700, gcash: 300, bank: 0, card: 0, total: 1000 }));
});

test("peso format", () => expect(peso(1234.5)).toBe("₱1,234.50"));

describe("slotTimes", () => {
  test("15-minute slots from opening to closing", () => {
    const s = slotTimes({ open: true, opens: "08:00", closes: "09:00" }, 15);
    expect(s).toEqual(["08:00", "08:15", "08:30", "08:45"]);
  });
  test("closed day has no slots", () => expect(slotTimes({ open: false, opens: "08:00", closes: "17:00" }, 15)).toEqual([]));
});

describe("bookedSortKey (booked patients keep their slot if on time)", () => {
  const slot = Date.parse("2026-11-30T10:00:00+08:00") / 1000;
  test("arrived early or within 15 minutes: placed at the slot time", () => {
    expect(bookedSortKey("2026-11-30", "10:00", new Date("2026-11-30T09:40:00+08:00"))).toBe(slot);
    expect(bookedSortKey("2026-11-30", "10:00", new Date("2026-11-30T10:14:00+08:00"))).toBe(slot);
  });
  test("more than 15 minutes late: waits as a walk-in", () =>
    expect(bookedSortKey("2026-11-30", "10:00", new Date("2026-11-30T10:16:00+08:00"))).toBeNull());
});

test("parseMoney accepts commas and the peso sign", () => {
  expect(parseMoney("1,000")).toBe(1000);
  expect(parseMoney("₱ 1,250.50")).toBe(1250.5);
  expect(parseMoney("")).toBe(0);
  expect(parseMoney("abc")).toBeNaN();
});
