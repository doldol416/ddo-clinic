"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Printer, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ReasonDialog } from "@/components/ui/reason-dialog";
import { cn } from "@/lib/utils";
import { METHOD_LABEL, billStatus, computeBill, parseMoney, peso, type DiscountType, type PayMethod } from "@/lib/billing/billing";
import type { Bill } from "@/lib/billing/data";
import type { Doctor } from "@/lib/consult/data";
import { addPayment, saveBill, voidPayment } from "@/app/(clinic)/billing/actions";

const useReady = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

function Msg({ m }: { m: { text: string; bad?: boolean } | null }) {
  if (!m) return null;
  return <p role="alert" className={m.bad ? "text-lg font-medium text-destructive" : "text-lg font-medium text-primary"}>{m.text}</p>;
}

export function BillForm({
  visitId,
  bill,
  doctors,
  defaults,
}: {
  visitId: string;
  bill: Bill | null;
  doctors: Doctor[];
  defaults: { doctorId: string; pf: number; clinicFee: number; discount: DiscountType };
}) {
  const router = useRouter();
  const ready = useReady();
  const [b, setB] = useState({
    doctor_id: bill?.doctor_id ?? defaults.doctorId,
    professional_fee: String(bill?.professional_fee ?? defaults.pf),
    clinic_fee: String(bill?.clinic_fee ?? defaults.clinicFee),
    discount_type: (bill?.discount_type ?? defaults.discount) as DiscountType,
    other_discount: bill?.discount_type === "other" ? String(bill.discount_amount) : "",
    notes: bill?.notes ?? "",
  });
  const [others, setOthers] = useState<{ desc: string; amount: string }[]>(
    (bill?.other_items ?? []).map((o) => ({ desc: o.desc, amount: String(o.amount) })),
  );
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const calc = computeBill({
    pf: parseMoney(b.professional_fee) || 0,
    clinicFee: parseMoney(b.clinic_fee) || 0,
    others: others.map((o) => ({ desc: o.desc, amount: parseMoney(o.amount) || 0 })),
    discountType: b.discount_type,
    otherDiscount: parseMoney(b.other_discount) || 0,
  });

  return (
    <div className="flex flex-col gap-5">
      <form
        method="post"
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setMsg(null);
          const r = await saveBill(visitId, { ...b, other_items: others }).catch(() => ({ ok: false as const, error: "Check your internet." }));
          setMsg(r.ok ? { text: "Fees saved." } : { text: r.error, bad: true });
          setBusy(false);
          if (r.ok) router.refresh();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-1">
            <Label>Doctor (professional fee goes to)</Label>
            <select
              className="h-12 rounded-lg border border-input px-3 text-lg"
              value={b.doctor_id}
              onChange={(e) => {
                const d = doctors.find((x) => x.id === e.target.value);
                setB({ ...b, doctor_id: e.target.value, professional_fee: d?.professional_fee != null ? String(d.professional_fee) : b.professional_fee });
              }}
            >
              <option value="">—</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>Dr. {d.full_name}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <Label>Professional fee (₱)</Label>
            <Input inputMode="decimal" value={b.professional_fee} onChange={(e) => setB({ ...b, professional_fee: e.target.value })} />
          </div>
          <div className="flex flex-col gap-1">
            <Label>Clinic fee (₱)</Label>
            <Input inputMode="decimal" value={b.clinic_fee} onChange={(e) => setB({ ...b, clinic_fee: e.target.value })} />
          </div>
        </div>

        {others.map((o, i) => (
          <div key={i} className="grid grid-cols-[1fr_8rem_auto] gap-2">
            <Input placeholder="Other item (e.g. Medical certificate)" aria-label="Other item" value={o.desc} onChange={(e) => setOthers(others.map((x, j) => (j === i ? { ...x, desc: e.target.value } : x)))} />
            <Input placeholder="₱" inputMode="decimal" aria-label="Amount" value={o.amount} onChange={(e) => setOthers(others.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
            <Button type="button" variant="outline" aria-label="Remove item" onClick={() => setOthers(others.filter((_, j) => j !== i))}>
              <Trash2 aria-hidden />
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" className="w-fit" onClick={() => setOthers([...others, { desc: "", amount: "" }])}>
          <Plus aria-hidden /> Add other item
        </Button>

        <div className="flex flex-col gap-2">
          <Label>Discount</Label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                ["none", "None"],
                ["senior", "Senior (20%)"],
                ["pwd", "PWD (20%)"],
                ["other", "Other (₱)"],
              ] as const
            ).map(([v, l]) => (
              <label key={v} className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-input has-checked:border-primary has-checked:bg-secondary has-checked:font-semibold">
                <input type="radio" name="discount" checked={b.discount_type === v} onChange={() => setB({ ...b, discount_type: v })} className="size-5 accent-primary" />
                {l}
              </label>
            ))}
          </div>
          {b.discount_type === "other" && (
            <Input inputMode="decimal" placeholder="Discount amount ₱" value={b.other_discount} onChange={(e) => setB({ ...b, other_discount: e.target.value })} className="sm:w-48" />
          )}
        </div>
        <Input placeholder="Notes (optional)" value={b.notes} onChange={(e) => setB({ ...b, notes: e.target.value })} aria-label="Notes" />

        <div className="rounded-xl bg-secondary p-3 text-lg">
          <div className="flex justify-between"><span>Subtotal</span><span>{peso(calc.subtotal)}</span></div>
          {calc.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>− {peso(calc.discount)}</span></div>}
          <div className="flex justify-between text-2xl font-bold"><span>Total</span><span>{peso(calc.total)}</span></div>
        </div>
        <Msg m={msg} />
        <Button type="submit" size="lg" disabled={busy || !ready}>{busy ? "Saving…" : bill ? "Update fees" : "Save fees"}</Button>
      </form>

      {/* key: start fresh (amount = new balance) after each payment */}
      {bill && <Payments key={`${bill.id}-${bill.payments.length}-${bill.total}`} bill={bill} />}
    </div>
  );
}

function Payments({ bill }: { bill: Bill }) {
  const router = useRouter();
  const ready = useReady();
  const st = billStatus(bill.total, bill.payments);
  const [p, setP] = useState<{ amount: string; method: PayMethod; reference: string }>({ amount: String(st.balance || ""), method: "cash", reference: "" });
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [voiding, setVoiding] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xl font-bold">Payment</h3>
        <span
          className={cn(
            "rounded-full px-3 py-1 font-bold",
            st.status === "paid" ? "bg-secondary text-primary" : st.status === "partial" ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800",
          )}
        >
          {st.status === "paid" ? "Paid" : st.status === "partial" ? `Partially paid — balance ${peso(st.balance)}` : `Unpaid — ${peso(st.balance)}`}
        </span>
      </div>

      {bill.payments.length > 0 && (
        <ul className="flex flex-col gap-1">
          {bill.payments.map((x) => (
            <li key={x.id} className={cn("flex flex-wrap items-center gap-2", x.voided && "text-muted-foreground line-through")}>
              <span className="flex-1">
                {peso(x.amount)} · {METHOD_LABEL[x.method]}
                {x.reference ? ` · Ref ${x.reference}` : ""} ·{" "}
                {new Date(x.paid_at).toLocaleString("en-PH", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Manila" })}
              </span>
              {!x.voided && (
                <Button size="sm" variant="outline" onClick={() => setVoiding(x.id)}>Cancel payment</Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {st.balance > 0 && (
        <form
          method="post"
          className="flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setMsg(null);
            const r = await addPayment(bill.id, p).catch(() => ({ ok: false as const, error: "Check your internet." }));
            setMsg(r.ok ? { text: r.message ?? "Saved." } : { text: r.error, bad: true });
            setBusy(false);
            if (r.ok) router.refresh();
          }}
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(Object.keys(METHOD_LABEL) as PayMethod[]).map((m) => (
              <label key={m} className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-input has-checked:border-primary has-checked:bg-secondary has-checked:font-semibold">
                <input type="radio" name="method" checked={p.method === m} onChange={() => setP({ ...p, method: m })} className="size-5 accent-primary" />
                {METHOD_LABEL[m]}
              </label>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Input inputMode="decimal" aria-label="Amount paid" placeholder="Amount ₱" value={p.amount} onChange={(e) => setP({ ...p, amount: e.target.value })} />
            {(p.method === "gcash" || p.method === "bank" || p.method === "card") && (
              <Input aria-label="Reference number" placeholder={p.method === "card" ? "Approval / reference (optional)" : "Reference number *"} value={p.reference} onChange={(e) => setP({ ...p, reference: e.target.value })} />
            )}
          </div>
          <Msg m={msg} />
          <Button type="submit" size="lg" disabled={busy || !ready}>{busy ? "Saving…" : "Record payment"}</Button>
        </form>
      )}
      {st.balance <= 0 && <Msg m={msg} />}

      <Link href={`/print/slip/${bill.id}`} className="flex h-12 items-center justify-center gap-2 rounded-lg border border-border text-lg font-semibold">
        <Printer aria-hidden /> Print acknowledgement slip
      </Link>
      <p className="text-sm text-muted-foreground">Give the official receipt from the clinic’s BIR-registered receipts. The slip is not an official receipt.</p>

      {voiding && (
        <ReasonDialog
          title="Why is this payment cancelled?"
          confirmLabel="Cancel payment"
          onClose={() => setVoiding(null)}
          onConfirm={async (reason) => {
            const id = voiding;
            setVoiding(null);
            const r = await voidPayment(id, reason).catch(() => ({ ok: false as const, error: "Check your internet." }));
            setMsg(r.ok ? { text: "Payment cancelled." } : { text: r.error, bad: true });
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
