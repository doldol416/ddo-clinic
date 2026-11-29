// Patient records and files: who may read, add, change and delete.
import { expect, test } from "vitest";
import { newClient, signInAs, TEST_PATIENT, TEST_PATIENT_ID, TINY_PNG } from "./helpers";

const BUCKET = "patient-files";
const FILE_PATH = `patients/${TEST_PATIENT_ID}/rlscheck-1.png`;

// Insert the fixed test patient. "Already exists" (23505) also proves the
// insert passed the security rules (they are checked before uniqueness).
async function ensureTestPatient(role: "admin" | "doctor" | "staff") {
  const { client } = await signInAs(role);
  const { error } = await client.from("patients").insert(TEST_PATIENT);
  return { client, error };
}

test("logged-out visitor cannot read patients", async () => {
  const { data } = await newClient().from("patients").select("id");
  expect(data ?? []).toHaveLength(0);
});

test("logged-out visitor cannot add a patient", async () => {
  const { error } = await newClient().from("patients").insert({ ...TEST_PATIENT, id: crypto.randomUUID() });
  expect(error).not.toBeNull();
});

test.each(["staff", "doctor", "admin"] as const)("%s can register a patient", async (role) => {
  const { error } = await ensureTestPatient(role);
  if (error) expect(error.code).toBe("23505");
});

test.each(["staff", "doctor", "admin"] as const)("%s can find and read the patient", async (role) => {
  await ensureTestPatient("staff");
  const { client } = await signInAs(role);
  const { data, error } = await client.from("patients").select("id, patient_no").eq("id", TEST_PATIENT_ID).single();
  expect(error).toBeNull();
  expect(data!.patient_no).toMatch(/^DDO-\d{6}$/);
});

test("staff can update details, and updated_by records who did it", async () => {
  await ensureTestPatient("staff");
  const { client, userId } = await signInAs("staff");
  const { data, error } = await client
    .from("patients")
    .update({ occupation: `RLS check ${Date.now()}` })
    .eq("id", TEST_PATIENT_ID)
    .select("updated_by");
  expect(error).toBeNull();
  expect(data).toHaveLength(1);
  expect(data![0].updated_by).toBe(userId);
});

test("nobody can delete a patient, not even admin", async () => {
  await ensureTestPatient("staff");
  const { client } = await signInAs("admin");
  const { data } = await client.from("patients").delete().eq("id", TEST_PATIENT_ID).select();
  expect(data ?? []).toHaveLength(0);
  const { data: still } = await client.from("patients").select("id").eq("id", TEST_PATIENT_ID);
  expect(still).toHaveLength(1);
});

test("search text finds the patient by part of the name", async () => {
  await ensureTestPatient("staff");
  const { client } = await signInAs("staff");
  const { data } = await client.from("patients").select("id").ilike("search_text", "%rls-test%");
  expect(data!.map((p) => p.id)).toContain(TEST_PATIENT_ID);
});

test("staff can upload a patient file and open it with a short-lived link", async () => {
  const { client } = await signInAs("staff");
  const { error: upErr } = await client.storage.from(BUCKET).upload(FILE_PATH, TINY_PNG, { contentType: "image/png" });
  if (upErr) expect(upErr.message).toMatch(/exists/i);
  const { data, error } = await client.storage.from(BUCKET).createSignedUrl(FILE_PATH, 60);
  expect(error).toBeNull();
  expect(data!.signedUrl).toContain("token=");
});

test("logged-out visitor cannot open or add patient files", async () => {
  const anon = newClient();
  const { data } = await anon.storage.from(BUCKET).createSignedUrl(FILE_PATH, 60);
  expect(data?.signedUrl).toBeUndefined();
  const { error } = await anon.storage.from(BUCKET).upload(`patients/${TEST_PATIENT_ID}/anon.png`, TINY_PNG, {
    contentType: "image/png",
  });
  expect(error).not.toBeNull();
});

test("the patient-files bucket is private (no public link works)", async () => {
  const { data } = newClient().storage.from(BUCKET).getPublicUrl(FILE_PATH);
  const res = await fetch(data.publicUrl);
  expect(res.ok).toBe(false);
});

// --- Hardening after review (2A) ---

test("files cannot be overwritten or deleted, not even by admin", async () => {
  const { client } = await signInAs("admin");
  const { error: upErr } = await client.storage.from(BUCKET).upload(FILE_PATH, TINY_PNG, {
    contentType: "image/png",
    upsert: true,
  });
  expect(upErr).not.toBeNull();
  const { data } = await client.storage.from(BUCKET).remove([FILE_PATH]);
  expect(data ?? []).toHaveLength(0);
  const { data: link } = await client.storage.from(BUCKET).createSignedUrl(FILE_PATH, 60);
  expect(link?.signedUrl).toBeDefined();
});

test("files can only go in a patient folder with a proper name", async () => {
  const { client } = await signInAs("staff");
  const { error } = await client.storage.from(BUCKET).upload(`elsewhere/${Date.now()}.png`, TINY_PNG, {
    contentType: "image/png",
  });
  expect(error).not.toBeNull();
});

test("the chart number and record id cannot be changed", async () => {
  await ensureTestPatient("staff");
  const { client } = await signInAs("staff");
  const { data: before } = await client.from("patients").select("patient_no").eq("id", TEST_PATIENT_ID).single();
  await client.from("patients").update({ patient_no: "DDO-999999" }).eq("id", TEST_PATIENT_ID);
  const { data: after } = await client.from("patients").select("patient_no").eq("id", TEST_PATIENT_ID).single();
  expect(after!.patient_no).toBe(before!.patient_no);
  await client.from("patients").update({ id: crypto.randomUUID() }).eq("id", TEST_PATIENT_ID);
  const { data: still } = await client.from("patients").select("id").eq("id", TEST_PATIENT_ID);
  expect(still).toHaveLength(1);
});

test("consent cannot be marked signed without this patient's own signature file", async () => {
  await ensureTestPatient("staff");
  const { client } = await signInAs("staff");
  const { error } = await client
    .from("patients")
    .update({ consent_status: "signed", consent_signature_path: "patients/someone-else/consent-1.png", consent_notice_version: "v1-2026-11" })
    .eq("id", TEST_PATIENT_ID);
  expect(error).not.toBeNull();
});

test("the consent date is set by the database, not the user", async () => {
  await ensureTestPatient("staff");
  const { client } = await signInAs("staff");
  await client.from("patients").update({ consent_status: "missing" }).eq("id", TEST_PATIENT_ID);
  const { data, error } = await client
    .from("patients")
    .update({ consent_status: "declined", consent_at: "2020-01-01T00:00:00Z", consent_notice_version: "v1-2026-11" })
    .eq("id", TEST_PATIENT_ID)
    .select("consent_at");
  expect(error).toBeNull();
  expect(Math.abs(Date.parse(data![0].consent_at) - Date.now())).toBeLessThan(5 * 60 * 1000);
  // put it back
  await client.from("patients").update({ consent_status: "missing" }).eq("id", TEST_PATIENT_ID);
});
