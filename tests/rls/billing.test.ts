// Billing and calendar: clinic users can bill and collect; payments can't be edited.
import { expect, test } from "vitest";
import { newClient, signInAs, TEST_PATIENT, TEST_PATIENT_ID } from "./helpers";

async function billForTestVisit(total = 0) {
  const { client } = await signInAs("staff");
  await client.from("patients").insert(TEST_PATIENT);
  const { data: v } = await client
    .from("visits")
    .insert({ patient_id: TEST_PATIENT_ID, chief_complaint: "RLS check — not a real visit" })
    .select("id")
    .single();
  await client.from("visits").update({ status: "cancelled" }).eq("id", v!.id);
  const { data: bill, error } = await client
    .from("bills")
    .insert({ visit_id: v!.id, patient_id: TEST_PATIENT_ID, professional_fee: total, clinic_fee: 0, total })
    .select("id, slip_no")
    .single();
  expect(error).toBeNull();
  return { client, bill: bill! };
}

test("logged-out visitor sees no bills, payments or appointments", async () => {
  const anon = newClient();
  for (const t of ["bills", "payments", "appointments", "days_off"]) {
    expect((await anon.from(t).select("*").limit(1)).data ?? []).toHaveLength(0);
  }
});

test("staff can make a bill (with a slip number) and record a payment", async () => {
  const { client, bill } = await billForTestVisit(2);
  expect(bill.slip_no).toBeGreaterThan(0);
  const { data: p, error } = await client.from("payments").insert({ bill_id: bill.id, amount: 2, method: "cash" }).select("id").single();
  expect(error).toBeNull();
  // cancel it so test money never shows in collections
  await client.from("payments").update({ voided: true, void_reason: "RLS check" }).eq("id", p!.id);
  await client.from("bills").update({ professional_fee: 0, total: 0 }).eq("id", bill.id); // never shows as unpaid
});

test("GCash and bank payments need a reference number", async () => {
  const { client, bill } = await billForTestVisit();
  expect((await client.from("payments").insert({ bill_id: bill.id, amount: 2, method: "gcash" })).error).not.toBeNull();
});

test("a payment can't be changed — only cancelled with a reason", async () => {
  const { client, bill } = await billForTestVisit(2);
  const { data: p } = await client.from("payments").insert({ bill_id: bill.id, amount: 2, method: "cash" }).select("id").single();
  await client.from("payments").update({ amount: 999 }).eq("id", p!.id);
  const { data: same } = await client.from("payments").select("amount").eq("id", p!.id).single();
  expect(Number(same!.amount)).toBe(2);
  expect((await client.from("payments").update({ voided: true }).eq("id", p!.id)).error).not.toBeNull();
  expect((await client.from("payments").update({ voided: true, void_reason: "RLS check" }).eq("id", p!.id)).error).toBeNull();
  await client.from("bills").update({ professional_fee: 0, total: 0 }).eq("id", bill.id);
});

test("nobody can delete bills or payments", async () => {
  const { bill } = await billForTestVisit();
  const { client } = await signInAs("admin");
  expect((await client.from("payments").delete().eq("bill_id", bill.id).select()).data ?? []).toHaveLength(0);
  expect((await client.from("bills").delete().eq("id", bill.id).select()).data ?? []).toHaveLength(0);
});

test("staff can book an appointment for someone not registered yet", async () => {
  const { client } = await signInAs("staff");
  const { data, error } = await client
    .from("appointments")
    .insert({ name: "ZZ-RLS-TEST booking", appt_date: "2026-12-01", appt_time: "09:00", status: "cancelled" })
    .select("id");
  expect(error).toBeNull();
  expect(data).toHaveLength(1);
});

test("payments can never add up to more than the bill (double tap)", async () => {
  const { client, bill } = await billForTestVisit(2);
  const a = await client.from("payments").insert({ bill_id: bill.id, amount: 2, method: "cash" }).select("id").single();
  expect(a.error).toBeNull();
  expect((await client.from("payments").insert({ bill_id: bill.id, amount: 2, method: "cash" })).error).not.toBeNull();
  // a bill can't be lowered below what was paid
  expect((await client.from("bills").update({ total: 1 }).eq("id", bill.id)).error).not.toBeNull();
  await client.from("payments").update({ voided: true, void_reason: "RLS check" }).eq("id", a.data!.id);
  await client.from("bills").update({ professional_fee: 0, total: 0 }).eq("id", bill.id);
});
