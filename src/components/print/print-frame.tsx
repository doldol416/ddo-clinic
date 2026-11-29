import Image from "next/image";
import type { ClinicSettings } from "@/lib/queue/data";
import type { Doctor } from "@/lib/consult/data";
import { doctorLine } from "@/lib/consult/consult";
import { PrintButtons } from "./print-buttons";

export type Paper = "half" | "short";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function hoursLine(s: ClinicSettings): string {
  const open = s.hours.map((d, i) => ({ ...d, day: DAYS[i] })).filter((d) => d.open);
  if (!open.length) return "";
  const t = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
  };
  const same = open.every((d) => d.opens === open[0].opens && d.closes === open[0].closes);
  return same ? `${open[0].day}–${open[open.length - 1].day} ${t(open[0].opens)}–${t(open[0].closes)}` : open.map((d) => `${d.day} ${t(d.opens)}–${t(d.closes)}`).join(", ");
}

// Shared clinic header/footer for every printout (SPEC "Print templates").
export function PrintFrame({
  paper,
  clinic,
  doctor,
  signatureUrl,
  showS2,
  backHref,
  printedAt,
  children,
}: {
  paper: Paper;
  clinic: ClinicSettings;
  doctor: Doctor | null;
  signatureUrl: string | null;
  showS2?: boolean;
  backHref: string;
  printedAt: string;
  children: React.ReactNode;
}) {
  const size = paper === "half" ? "5.5in 8.5in" : "8.5in 11in";
  return (
    <>
      <style>{`
        @page { size: ${size}; margin: 0.3in; }
        @media print { .no-print { display: none !important; } body { background: #fff; } }
        .sheet { width: ${paper === "half" ? "5.5in" : "8.5in"}; min-height: ${paper === "half" ? "8.5in" : "11in"}; }
        @media print { .sheet { width: auto; min-height: 0; box-shadow: none; margin: 0; padding: 0; } }
      `}</style>
      <PrintButtons backHref={backHref} />
      <div className="sheet mx-auto my-4 flex flex-col bg-white p-[0.3in] text-[#132E2D] shadow-lg print:my-0">
        <header className="flex items-center gap-3 border-b-2 border-[#127D78] pb-2">
          <Image src="/logo.png" alt="" width={paper === "half" ? 52 : 70} height={paper === "half" ? 52 : 70} priority />
          <div className="leading-tight">
            <div className="font-heading text-xl font-extrabold text-[#127D78]">{clinic.clinic_name}</div>
            <div className="text-[11px]">{clinic.address}</div>
            <div className="text-[11px]">
              {[clinic.contact_number, hoursLine(clinic)].filter(Boolean).join(" · ")}
            </div>
          </div>
        </header>

        <main className="flex flex-1 flex-col py-3 text-[13px]">{children}</main>

        <footer className="mt-auto">
          {doctor && (
            <div className="ml-auto flex w-fit flex-col items-center pb-2 text-center text-[11px] leading-snug">
              {signatureUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- private, short-lived link
                <img src={signatureUrl} alt="" className="h-12 object-contain" />
              )}
              <div className="border-t border-[#132E2D] px-4 pt-0.5 text-[12px] font-bold">{doctorLine(doctor.full_name)}</div>
              {doctor.specialty && <div>{doctor.specialty}</div>}
              {doctor.prc_no && <div>PRC No. {doctor.prc_no}</div>}
              {doctor.ptr_no && <div>PTR No. {doctor.ptr_no}</div>}
              {showS2 && doctor.s2_no && <div>S2 No. {doctor.s2_no}</div>}
            </div>
          )}
          <div className="flex justify-between rounded bg-[#DDF1EA] px-2 py-1 text-[10px]">
            <span>Printed {printedAt}</span>
            <span>Page 1</span>
          </div>
        </footer>
      </div>
    </>
  );
}
