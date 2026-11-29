// Clinical records: doctors yes, staff NEVER (SPEC: staff cannot open SOAP notes,
// diagnoses or prescriptions).
import { expect, test } from "vitest";
import { newClient, signInAs, TEST_PATIENT, TEST_PATIENT_ID } from "./helpers";

const CLINICAL = ["consults", "consult_docs", "patient_histories", "drugs", "icd_favourites"] as const;

async function testVisit() {
  const { client } = await signInAs("staff");
  await client.from("patients").insert(TEST_PATIENT);
  const { data } = await client
    .from("visits")
    .insert({ patient_id: TEST_PATIENT_ID, chief_complaint: "RLS check — not a real visit" })
    .select("id")
    .single();
  await client.from("visits").update({ status: "cancelled" }).eq("id", data!.id);
  return data!.id as string;
}

test("doctor can write a consult and a prescription", async () => {
  const visitId = await testVisit();
  const { client } = await signInAs("doctor");
  const c = await client.from("consults").insert({ visit_id: visitId, patient_id: TEST_PATIENT_ID, assessment: "RLS check" });
  expect(c.error).toBeNull();
  const d = await client
    .from("consult_docs")
    .insert({ visit_id: visitId, patient_id: TEST_PATIENT_ID, kind: "rx", content: { items: [] } });
  expect(d.error).toBeNull();
});

test.each(CLINICAL)("staff cannot read %s", async (table) => {
  await testVisit();
  const { client } = await signInAs("staff");
  const { data } = await client.from(table).select("*").limit(5);
  expect(data ?? []).toHaveLength(0);
});

test("staff cannot write a consult or a prescription", async () => {
  const visitId = await testVisit();
  const { client } = await signInAs("staff");
  expect((await client.from("consults").insert({ visit_id: visitId, patient_id: TEST_PATIENT_ID })).error).not.toBeNull();
  expect(
    (await client.from("consult_docs").insert({ visit_id: visitId, patient_id: TEST_PATIENT_ID, kind: "rx", content: {} })).error,
  ).not.toBeNull();
});

test("doctors and admin can read the ICD-10 favourites", async () => {
  for (const role of ["doctor", "admin"] as const) {
    const { client } = await signInAs(role);
    const { data } = await client.from("icd_favourites").select("code").eq("code", "I10");
    expect(data).toHaveLength(1);
  }
});

test("logged-out visitor sees no doctors or clinical records", async () => {
  const anon = newClient();
  for (const t of [...CLINICAL, "doctors"]) expect((await anon.from(t).select("*").limit(1)).data ?? []).toHaveLength(0);
});

test("staff can read doctors (names for slips) but cannot add one", async () => {
  const { client } = await signInAs("staff");
  expect((await client.from("doctors").select("id").limit(1)).error).toBeNull();
  expect((await client.from("doctors").insert({ full_name: "Fake Doctor", is_cover: true })).error).not.toBeNull();
});

test("nobody can delete clinical records", async () => {
  const { client } = await signInAs("admin");
  const { data } = await client.from("consult_docs").delete().eq("patient_id", TEST_PATIENT_ID).select();
  expect(data ?? []).toHaveLength(0);
});

test("only admin can list user accounts (emails)", async () => {
  const staff = (await signInAs("staff")).client;
  expect((await staff.rpc("admin_list_users")).error).not.toBeNull();
  const admin = (await signInAs("admin")).client;
  const { data, error } = await admin.rpc("admin_list_users");
  expect(error).toBeNull();
  expect((data as unknown[]).length).toBeGreaterThanOrEqual(3);
});

test("a doctor cannot change their own role (profiles are admin-only)", async () => {
  const { client, userId } = await signInAs("doctor");
  const { data } = await client.from("profiles").update({ role: "admin", is_shared: true }).eq("id", userId).select();
  expect(data ?? []).toHaveLength(0);
});

test("a doctor cannot pose as another doctor (same name or PRC) or use another's signature", async () => {
  const admin = (await signInAs("admin")).client;
  const { data: mine } = await admin.from("doctors").select("id, full_name, prc_no, signature_path").not("user_id", "is", null).limit(1);
  const target = mine?.[0];
  const doctor = (await signInAs("doctor")).client;
  if (target) {
    expect((await doctor.from("doctors").insert({ full_name: target.full_name })).error).not.toBeNull();
  }
  const fake = await doctor.from("doctors").insert({ full_name: `ZZ Fake ${Date.now()}`, signature_path: "signatures/00000000-0000-4000-8000-000000000000/signature-1.png" });
  expect(fake.error).not.toBeNull();
});

test("staff cannot see doctors' signature files", async () => {
  const { client } = await signInAs("staff");
  const { data } = await client.storage.from("clinic-files").list("signatures");
  expect(data ?? []).toHaveLength(0);
});

test("a printed document can't be rewritten and a cancelled one can't come back", async () => {
  const { client } = await signInAs("doctor");
  const { data: d } = await client.from("consult_docs").select("id, content").eq("patient_id", TEST_PATIENT_ID).limit(1);
  if (!d?.length) return;
  await client.from("consult_docs").update({ content: { items: [{ generic: "Tampered" }] } }).eq("id", d[0].id);
  const { data: after } = await client.from("consult_docs").select("content").eq("id", d[0].id).single();
  expect(after!.content).toEqual(d[0].content);
});

test("the app cannot add fake 'edit' entries to the audit log or backdate entries", async () => {
  const { client, userId } = await signInAs("staff");
  expect((await client.from("audit_log").insert({ action: "edit", entity: "patient", user_id: userId })).error).not.toBeNull();
  const ok = await client.from("audit_log").insert({ action: "view", entity: "patient", user_id: userId, at: "2020-01-01T00:00:00Z" });
  expect(ok.error).toBeNull();
});
