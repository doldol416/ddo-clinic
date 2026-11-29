"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { fitWithin } from "@/lib/patients/patient";
import { addVisitFile } from "@/app/(clinic)/queue/actions";

// Photos of lab results / ECGs / documents (or PDFs) into the visit.
async function shrinkImage(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const size = fitWithin(bmp.width, bmp.height, 1800); // readable text
  const c = document.createElement("canvas");
  c.width = size.width;
  c.height = size.height;
  c.getContext("2d")!.drawImage(bmp, 0, 0, size.width, size.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("img"))), "image/jpeg", 0.85));
}

export function ResultUpload({ visitId, patientId }: { visitId: string; patientId: string }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      const isPdf = file.type === "application/pdf";
      if (isPdf && file.size > 10 * 1024 * 1024) throw new Error("big");
      const blob = isPdf ? file : await shrinkImage(file);
      const type = isPdf ? "application/pdf" : "image/jpeg";
      const path = `patients/${patientId}/result-${Date.now()}.${isPdf ? "pdf" : "jpg"}`;
      const { error } = await createClient().storage.from("patient-files").upload(path, blob, { contentType: type });
      if (error) throw new Error("upload");
      const r = await addVisitFile(visitId, path, label, type);
      if (!r.ok) throw new Error(r.error);
      setLabel("");
      setMsg({ text: "Result added." });
      router.refresh();
    } catch (err) {
      setMsg({
        text: (err as Error).message === "big" ? "That PDF is too big (over 10 MB)." : "Could not upload. Check your internet and try again.",
        bad: true,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="What is it? e.g. CBC 2026-11-28, ECG" aria-label="Result name" />
      <input ref={fileRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={onFile} />
      <Button type="button" variant="outline" size="lg" disabled={busy} onClick={() => fileRef.current?.click()}>
        <FileUp aria-hidden /> {busy ? "Uploading…" : "Scan / upload a result"}
      </Button>
      {msg && <p role="alert" className={msg.bad ? "text-destructive" : "text-primary"}>{msg.text}</p>}
    </div>
  );
}
