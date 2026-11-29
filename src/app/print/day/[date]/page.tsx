import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrintFrame } from "@/components/print/print-frame";
import { METHOD_LABEL, peso, totalsByMethod, type PayMethod } from "@/lib/billing/billing";
import { paymentsOn } from "@/lib/billing/data";
import { getClinicSettings } from "@/lib/queue/data";
import { printedNow } from "@/lib/print";

export const metadata: Metadata = { title: "End-of-day count · DDO Healthcare Clinic" };

export default function DayPage({ params }: PageProps<"/print/day/[date]">) {
  return (
    <div className="min-h-full bg-secondary print:bg-white">
      <Suspense fallback={<p className="p-6">Preparing…</p>}>
        <Day params={params} />
      </Suspense>
    </div>
  );
}

async function Day({ params }: Pick<PageProps<"/print/day/[date]">, "params">) {
  const { date } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) notFound();
  const [payments, clinic] = await Promise.all([paymentsOn(date), getClinicSettings()]);
  const t = totalsByMethod(payments);
  return (
    <PrintFrame paper="half" clinic={clinic} doctor={null} signatureUrl={null} backHref={`/billing?date=${date}`} printedAt={printedNow()}>
      <h1 className="mb-2 text-center text-base font-bold tracking-wide uppercase">End-of-day cash count — {date}</h1>
      <table className="w-full text-[12px]">
        <tbody>
          {(Object.keys(METHOD_LABEL) as PayMethod[]).map((m) => (
            <tr key={m}>
              <td>{METHOD_LABEL[m]}</td>
              <td className="text-right">{peso(t[m])}</td>
            </tr>
          ))}
          <tr className="border-t border-[#132E2D] font-bold">
            <td>Total collected</td>
            <td className="text-right">{peso(t.total)}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-2 text-[11px]">{payments.filter((p) => !p.voided).length} payments · {payments.filter((p) => p.voided).length} cancelled</p>
      <div className="mt-4 grid grid-cols-[1fr_auto] gap-y-3 text-[12px]">
        <span>Cash counted in drawer:</span>
        <span>₱ ______________</span>
        <span>Difference:</span>
        <span>₱ ______________</span>
      </div>
      <div className="mt-10 grid grid-cols-2 gap-6 text-center text-[11px]">
        <div className="border-t border-[#132E2D] pt-0.5">Counted by</div>
        <div className="border-t border-[#132E2D] pt-0.5">Checked by</div>
      </div>
    </PrintFrame>
  );
}
