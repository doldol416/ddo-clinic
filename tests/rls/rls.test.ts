// Database security check: logs in as the three test accounts and tries
// things that must be blocked. Runs against the real Supabase project.
import { expect, test } from "vitest";
import { newClient, signInAs } from "./helpers";

test("logged-out visitor sees no profiles", async () => {
  const { data } = await newClient().from("profiles").select("id");
  expect(data ?? []).toHaveLength(0);
});

test.each(["admin", "doctor", "staff"] as const)("%s can read all profiles and sees own role", async (role) => {
  const { client, userId } = await signInAs(role);
  const { data, error } = await client.from("profiles").select("id, role");
  expect(error).toBeNull();
  expect(data!.length).toBeGreaterThanOrEqual(3);
  expect(data!.find((p) => p.id === userId)!.role).toBe(role);
});

test.each(["staff", "doctor"] as const)("%s cannot make themselves admin", async (role) => {
  const { client, userId } = await signInAs(role);
  const { data } = await client.from("profiles").update({ role: "admin" }).eq("id", userId).select();
  expect(data ?? []).toHaveLength(0);
  const { data: me } = await client.from("profiles").select("role").eq("id", userId).single();
  expect(me!.role).toBe(role);
});

test("doctor cannot change the staff member's name or role", async () => {
  const { userId: staffId } = await signInAs("staff");
  const { client } = await signInAs("doctor");
  const { data } = await client
    .from("profiles")
    .update({ full_name: "Hacked", role: "admin" })
    .eq("id", staffId)
    .select();
  expect(data ?? []).toHaveLength(0);
  const { data: staff } = await client.from("profiles").select("full_name, role").eq("id", staffId).single();
  expect(staff!.role).toBe("staff");
  expect(staff!.full_name).not.toBe("Hacked");
});

test("admin can update a profile", async () => {
  const { userId: staffId } = await signInAs("staff");
  const { client } = await signInAs("admin");
  const { data: before } = await client.from("profiles").select("full_name").eq("id", staffId).single();
  try {
    const { data, error } = await client
      .from("profiles")
      .update({ full_name: "RLS check" })
      .eq("id", staffId)
      .select();
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data![0].full_name).toBe("RLS check");
  } finally {
    await client.from("profiles").update({ full_name: before!.full_name }).eq("id", staffId);
  }
});

test("nobody can insert a profile", async () => {
  const { client } = await signInAs("admin");
  const { error } = await client.from("profiles").insert({ id: crypto.randomUUID(), full_name: "x" });
  expect(error).not.toBeNull();
});

test("nobody can delete a profile", async () => {
  const { client } = await signInAs("admin");
  const { data } = await client
    .from("profiles")
    .delete()
    .neq("id", "00000000-0000-0000-0000-000000000000")
    .select();
  expect(data ?? []).toHaveLength(0);
});

test("public sign-up is switched off", async () => {
  const { error } = await newClient().auth.signUp({
    email: `signup-${Date.now()}@ddoclinic.test`,
    password: "Xy9!long-password",
  });
  expect(error).not.toBeNull();
});
