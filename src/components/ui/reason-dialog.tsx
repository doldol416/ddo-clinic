"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

// A small pop-up that asks for a typed reason (e.g. moving a patient in line).
export function ReasonDialog({
  title,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  confirmLabel: string;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/60 p-4">
      <form
        className="flex w-full max-w-md flex-col gap-4 rounded-2xl bg-white p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (reason.trim()) onConfirm(reason.trim());
        }}
      >
        <h2 className="text-xl font-bold">{title}</h2>
        <textarea
          autoFocus
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Type the reason"
          className="rounded-lg border border-input p-3 text-lg outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="flex-1" disabled={!reason.trim()}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </div>
  );
}
