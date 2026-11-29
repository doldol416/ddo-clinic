import { describe, expect, test } from "vitest";
import { ageGroup, census, queueStats, revenue, toCsv, topCounts } from "@/lib/reports/reports";

const V = (o: Partial<Parameters<typeof census>[0][number]>) => ({
  patient_id: "p1",
  visit_date: "2026-11-30",
  birthdate: "1990-01-01",
  sex: "Female",
  status: "done",
  ...o,
});

describe("census", () => {
  test("counts visits, new vs returning, by day, age group and sex", () => {
    const c = census(
      [V({ patient_id: "a" }), V({ patient_id: "b", sex: "Male", birthdate: "1950-01-01" }), V({ patient_id: "a", visit_date: "2026-12-01" })],
      new Set(["b"]), // b was seen before the period
    );
    expect(c.visits).toBe(3);
    expect(c.patients).toBe(2);
    expect(c.newPatients).toBe(1);
    expect(c.returningPatients).toBe(1);
    expect(c.byDay).toEqual([["2026-11-30", 2], ["2026-12-01", 1]]);
    expect(c.bySex).toEqual([["Female", 2], ["Male", 1]]);
    expect(c.byAgeGroup.find(([g]) => g === "60+")?.[1]).toBe(1);
  });
});

test("ageGroup", () => {
  expect(ageGroup("2010-06-01", "2026-11-30")).toBe("0–17");
  expect(ageGroup("1966-11-30", "2026-11-30")).toBe("60+");
  expect(ageGroup("1966-12-01", "2026-11-30")).toBe("40–59");
});

test("topCounts groups the same words regardless of capitals and spaces", () =>
  expect(topCounts(["Fever", "fever ", "Cough", "FEVER"], 5)).toEqual([["Fever", 3], ["Cough", 1]]));

test("revenue splits professional and clinic fees and counts collections by method", () => {
  const r = revenue(
    [
      { professional_fee: 400, clinic_fee: 150, discount_amount: 0, total: 550, other_items: [] },
      { professional_fee: 400, clinic_fee: 150, discount_amount: 110, total: 440, other_items: [{ amount: 0 }] },
    ],
    [
      { amount: 550, method: "cash", voided: false },
      { amount: 440, method: "gcash", voided: false },
      { amount: 100, method: "cash", voided: true },
    ],
  );
  expect(r).toMatchObject({ professionalFees: 800, clinicFees: 300, discounts: 110, billed: 990, collected: 990 });
  expect(r.byMethod.cash).toBe(550);
});

test("queueStats: average wait from check-in to being called, and no-shows", () =>
  expect(
    queueStats([
      { checked_in_at: "2026-11-30T09:00:00Z", called_at: "2026-11-30T09:20:00Z", status: "done" },
      { checked_in_at: "2026-11-30T09:00:00Z", called_at: "2026-11-30T09:40:00Z", status: "done" },
      { checked_in_at: "2026-11-30T09:00:00Z", called_at: null, status: "no_show" },
    ]),
  ).toEqual({ averageWaitMinutes: 30, noShows: 1, seen: 2 }));

test("toCsv quotes commas, quotes and new lines", () =>
  expect(toCsv([["Name", "Note"], ["Dela Cruz, Juan", 'said "hi"\nok']])).toBe('Name,Note\r\n"Dela Cruz, Juan","said ""hi""\nok"\r\n'));

test("toCsv stops cells from running as spreadsheet formulas", () =>
  expect(toCsv([["=HYPERLINK(\"x\")", "+1", "-2", "@x", "ok"]])).toBe('"\'=HYPERLINK(""x"")",\'+1,\'-2,\'@x,ok\r\n'));
