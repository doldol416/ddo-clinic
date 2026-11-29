// Downloads: report visits (CSV), YAKAP data (CSV), full backup (JSON, admin only).
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/profile";
import { logAudit } from "@/lib/audit";
import { toCsv } from "@/lib/reports/reports";
import { fetchAll, loadReport } from "@/lib/reports/data";
import { manilaDate } from "@/lib/patients/patient";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function file(body: string, name: string, type: string) {
  return new NextResponse(body, {
    headers: {
      "Content-Type": `${type}; charset=utf-8`,
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: NextRequest, ctx: RouteContext<"/api/export/[kind]">) {
  const { kind } = await ctx.params;
  const profile = await getCurrentProfile();
  if (!profile) return new NextResponse("Not allowed", { status: 403 });
  const sp = request.nextUrl.searchParams;
  const today = manilaDate();
  const from = DATE.test(sp.get("from") ?? "") ? sp.get("from")! : today;
  const to = DATE.test(sp.get("to") ?? "") ? sp.get("to")! : today;
  const supabase = await createClient();

  if (kind === "visits") {
    if (profile.role === "staff") return new NextResponse("Not allowed", { status: 403 });
    const r = await loadReport(from, to, sp.get("doctor"));
    if (!r) return new NextResponse("Not allowed", { status: 403 });
    await logAudit("export", "report", null, null, `visits ${from}..${to}`);
    const rows = [["Visit date", "Patient ID", "Sex", "Birthdate", "Chief complaint", "Status", "Checked in", "Called"]];
    for (const v of r.visits) rows.push([v.visit_date, v.patient_id, v.sex, v.birthdate, v.chief_complaint, v.status, v.checked_in_at, v.called_at ?? ""]);
    return file(toCsv(rows), `ddo-visits-${from}-to-${to}.csv`, "text/csv");
  }

  if (kind === "yakap") {
    // Fields PhilHealth YAKAP collects, to move to a certified EMR later (SPEC).
    if (profile.role !== "admin") return new NextResponse("Not allowed", { status: 403 });
    await logAudit("export", "report", null, null, `YAKAP ${from}..${to}`);
    const data = await fetchAll<Record<string, unknown>>((a, b) =>
      supabase
        .from("visits")
        .select(
        "visit_date, chief_complaint, bp_systolic, bp_diastolic, heart_rate, resp_rate, temp_c, spo2, weight_kg, height_cm, patients(patient_no, last_name, first_name, middle_name, suffix, sex, birthdate, address, contact_number, philhealth_no, philhealth_type), consults(diagnoses)",
      )
        .gte("visit_date", from)
        .lte("visit_date", to)
        .neq("status", "cancelled")
        .order("visit_date")
        .order("id")
        .range(a, b) as unknown as PromiseLike<{ data: Record<string, unknown>[] | null; error: unknown }>,
    );
    const rows = [[
      "Visit date", "Patient no.", "Last name", "First name", "Middle name", "Suffix", "Sex", "Birthdate", "Address", "Contact",
      "PhilHealth no.", "Membership", "Chief complaint", "BP", "HR", "RR", "Temp", "SpO2", "Weight kg", "Height cm", "ICD-10 codes", "Diagnoses",
    ]];
    for (const v of data as Record<string, any>[]) { // eslint-disable-line @typescript-eslint/no-explicit-any
      const p = v.patients as unknown as Record<string, string | null>;
      // one consult per visit: the database returns it as a single record (or a list on older setups)
      const cc = v.consults as { diagnoses: { code: string; name: string }[] } | { diagnoses: { code: string; name: string }[] }[] | null;
      const c = Array.isArray(cc) ? cc[0] : cc;
      const dx = c?.diagnoses ?? [];
      rows.push([
        v.visit_date, p.patient_no, p.last_name, p.first_name, p.middle_name, p.suffix, p.sex, p.birthdate, p.address, p.contact_number,
        p.philhealth_no, p.philhealth_type, v.chief_complaint,
        v.bp_systolic ? `${v.bp_systolic}/${v.bp_diastolic}` : "", v.heart_rate, v.resp_rate, v.temp_c, v.spo2, v.weight_kg, v.height_cm,
        dx.map((d) => d.code).join("; "), dx.map((d) => d.name).join("; "),
      ] as (string | number | null)[] as string[]);
    }
    return file(toCsv(rows), `ddo-yakap-${from}-to-${to}.csv`, "text/csv");
  }

  if (kind === "backup") {
    if (profile.role !== "admin") return new NextResponse("Not allowed", { status: 403 });
    await logAudit("export", "backup", null, null, "full backup");
    const tables = [
      "clinic_settings", "profiles", "doctors", "patients", "patient_histories", "visits", "visit_files", "queue_log",
      "consults", "consult_docs", "drugs", "icd_favourites", "bills", "payments", "appointments", "days_off",
    ];
    const out: Record<string, unknown> = { exported_at: new Date().toISOString(), note: "DDO Clinic backup. Photos/signatures/files are in Supabase Storage (not in this file)." };
    for (const t of tables) {
      const rows: unknown[] = [];
      for (let start = 0; ; start += 1000) {
        const { data, error } = await supabase.from(t).select("*").range(start, start + 999);
        if (error) {
          out[t] = { error: error.message };
          break;
        }
        rows.push(...(data ?? []));
        if (!data || data.length < 1000) {
          out[t] = rows;
          break;
        }
      }
    }
    return file(JSON.stringify(out, null, 1), `ddo-backup-${today}.json`, "application/json");
  }

  return new NextResponse("Not found", { status: 404 });
}
