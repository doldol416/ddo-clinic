// Visits (check-in, vitals, queue) and clinic settings.
import { expect, test } from "vitest";
import { newClient, signInAs, TEST_PATIENT, TEST_PATIENT_ID } from "./helpers";

async function newVisit() {
  const { client } = await signInAs("staff");
  await client.from("patients").insert(TEST_PATIENT); // exists already on later runs
  const { data, error } = await client
    .from("visits")
    .insert({ patient_id: TEST_PATIENT_ID, chief_complaint: "RLS check — not a real visit" })
    .select("id, queue_no, status, visit_date, created_by")
    .single();
  expect(error).toBeNull();
  // Close it straight away so it never sits in the real queue.
  await client.from("visits").update({ status: "cancelled" }).eq("id", data!.id);
  return { client, visit: data! };
}

test("logged-out visitor cannot read visits or settings", async () => {
  const anon = newClient();
  expect((await anon.from("visits").select("id")).data ?? []).toHaveLength(0);
  expect((await anon.from("clinic_settings").select("id")).data ?? []).toHaveLength(0);
});

test("staff can check a patient in and gets a queue number", async () => {
  const { visit } = await newVisit();
  expect(visit.queue_no).toBeGreaterThan(0);
  expect(visit.status).toBe("waiting");
});

test("the queue number and day cannot be changed afterwards", async () => {
  const { client, visit } = await newVisit();
  await client.from("visits").update({ queue_no: 999, visit_date: "2020-01-01" }).eq("id", visit.id);
  const { data } = await client.from("visits").select("queue_no, visit_date").eq("id", visit.id).single();
  expect(data).toEqual({ queue_no: visit.queue_no, visit_date: visit.visit_date });
});

test("nobody can delete a visit", async () => {
  const { visit } = await newVisit();
  const { client } = await signInAs("admin");
  const { data } = await client.from("visits").delete().eq("id", visit.id).select();
  expect(data ?? []).toHaveLength(0);
});

test("everyone can read clinic settings; only admin can change them", async () => {
  const staff = (await signInAs("staff")).client;
  const { data } = await staff.from("clinic_settings").select("clinic_name").single();
  expect(data!.clinic_name).toBeTruthy();
  const { data: changed } = await staff.from("clinic_settings").update({ walkin_cutoff_minutes: 31 }).eq("id", 1).select();
  expect(changed ?? []).toHaveLength(0);
  const admin = (await signInAs("admin")).client;
  const { data: ok } = await admin.from("clinic_settings").update({ walkin_cutoff_minutes: 30 }).eq("id", 1).select();
  expect(ok).toHaveLength(1);
});

test("queue log entries are signed by the person who made them", async () => {
  const { client, visit } = await newVisit();
  const { error } = await client.from("queue_log").insert({ visit_id: visit.id, action: "test" });
  expect(error).toBeNull();
  const { userId: doctorId } = await signInAs("doctor");
  const forged = await client.from("queue_log").insert({ visit_id: visit.id, action: "test", by_user: doctorId });
  expect(forged.error).not.toBeNull();
});
