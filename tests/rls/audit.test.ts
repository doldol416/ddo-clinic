// Audit log: changes are recorded automatically; only admin can read; nobody can fake or erase.
import { expect, test } from "vitest";
import { signInAs, TEST_PATIENT, TEST_PATIENT_ID } from "./helpers";

test("editing a patient is recorded automatically", async () => {
  const { client, userId } = await signInAs("staff");
  await client.from("patients").insert(TEST_PATIENT);
  await client.from("patients").update({ occupation: `Audit check ${Date.now()}` }).eq("id", TEST_PATIENT_ID);
  const admin = (await signInAs("admin")).client;
  const { data } = await admin
    .from("audit_log")
    .select("user_id, action, entity")
    .eq("patient_id", TEST_PATIENT_ID)
    .eq("action", "edit")
    .eq("entity", "patient")
    .order("at", { ascending: false })
    .limit(1);
  expect(data?.[0]).toEqual({ user_id: userId, action: "edit", entity: "patient" });
});

test("staff and doctors cannot read the audit log", async () => {
  for (const role of ["staff", "doctor"] as const) {
    const { client } = await signInAs(role);
    expect((await client.from("audit_log").select("id").limit(1)).data ?? []).toHaveLength(0);
  }
});

test("nobody can write an entry in someone else's name, or delete entries", async () => {
  const { client } = await signInAs("staff");
  const { userId: adminId } = await signInAs("admin");
  expect((await client.from("audit_log").insert({ action: "view", entity: "patient", user_id: adminId })).error).not.toBeNull();
  const admin = (await signInAs("admin")).client;
  expect((await admin.from("audit_log").delete().eq("patient_id", TEST_PATIENT_ID).select()).data ?? []).toHaveLength(0);
});
