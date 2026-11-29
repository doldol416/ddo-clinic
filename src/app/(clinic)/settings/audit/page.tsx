import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { Download } from "lucide-react";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { getCurrentProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";
import { fullName } from "@/lib/patients/patient";

export const metadata: Metadata = { title: "Audit log · DDO Healthcare Clinic" };

export default function AuditPage({ searchParams }: PageProps<"/settings/audit">) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <h1 className="text-3xl font-bold">Settings</h1>
      <SettingsTabs active="audit" />
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const ACTION: Record<string, string> = { view: "Opened", create: "Created", edit: "Changed", print: "Printed", export: "Exported" };

async function Content({ searchParams }: Pick<PageProps<"/settings/audit">, "searchParams">) {
  await connection();
  const profile = await getCurrentProfile();
  if (profile?.role !== "admin") return <p role="alert">Not allowed — the audit log is for the admin only.</p>;
  const sp = await searchParams;
  const patient = typeof sp.patient === "string" && /^[0-9a-f-]{36}$/i.test(sp.patient) ? sp.patient : null;
  const supabase = await createClient();
  let q = supabase.from("audit_log").select("*").order("at", { ascending: false }).limit(300);
  if (patient) q = q.eq("patient_id", patient);
  const [{ data: rows }, { data: people }] = await Promise.all([q, supabase.from("profiles").select("id, full_name")]);
  const names = Object.fromEntries((people ?? []).map((p) => [p.id, p.full_name]));
  const pids = [...new Set((rows ?? []).map((r) => r.patient_id).filter(Boolean))] as string[];
  const { data: pts } = pids.length ? await supabase.from("patients").select("id, last_name, first_name, middle_name, suffix").in("id", pids) : { data: [] };
  const pnames = Object.fromEntries((pts ?? []).map((p) => [p.id, fullName(p)]));

  return (
    <>
      <section className="flex flex-wrap items-center gap-3 rounded-xl bg-secondary p-4">
        <div className="flex-1">
          <h2 className="text-lg font-bold">Backup</h2>
          <p>Download a copy of all clinic records (one file). Keep it somewhere safe — it contains patient data.</p>
        </div>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a file download, not a page */}
        <a href="/api/export/backup" download className="flex h-12 items-center gap-2 rounded-lg bg-primary px-4 font-semibold text-white">
          <Download className="size-5" aria-hidden /> Download backup
        </a>
      </section>
      <h2 className="text-xl font-bold">
        {patient ? `Who opened or changed ${pnames[patient] ?? "this patient"}` : "Latest 300 entries"}
      </h2>
      {patient && <Link href="/settings/audit" className="font-semibold text-primary">Show everyone</Link>}
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left">
          <thead className="bg-secondary text-sm text-muted-foreground uppercase">
            <tr>
              <th className="p-2">When</th>
              <th className="p-2">Who</th>
              <th className="p-2">What</th>
              <th className="p-2">Patient</th>
              <th className="p-2">Details</th>
            </tr>
          </thead>
          <tbody>
            {(rows ?? []).map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="p-2 whitespace-nowrap">{new Date(r.at).toLocaleString("en-PH", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Manila" })}</td>
                <td className="p-2">{names[r.user_id] || "—"}</td>
                <td className="p-2">{ACTION[r.action] ?? r.action} {r.entity}</td>
                <td className="p-2">
                  {r.patient_id ? (
                    <Link href={`/settings/audit?patient=${r.patient_id}`} className="text-primary hover:underline">{pnames[r.patient_id] ?? "—"}</Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="p-2 text-muted-foreground">{r.details ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
