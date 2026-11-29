"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fitWithin } from "@/lib/patients/patient";

const MAX_SIDE = 800;

// Draws an image onto a canvas no bigger than 800 px and returns a JPEG.
async function toSmallJpeg(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  const size = fitWithin(width, height, MAX_SIDE);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  canvas.getContext("2d")!.drawImage(source, 0, 0, size.width, size.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("photo"))), "image/jpeg", 0.85),
  );
}

// Patient photo: the phone camera (or a file), or the laptop webcam.
export function PhotoCapture({
  existingUrl,
  onChange,
}: {
  existingUrl: string | null;
  onChange: (photo: Blob | null) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(existingUrl);
  const [webcam, setWebcam] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function applyPhoto(blob: Blob) {
    setPreview(URL.createObjectURL(blob));
    onChange(blob);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      await applyPhoto(await toSmallJpeg(bitmap, bitmap.width, bitmap.height));
      setError(null);
    } catch {
      setError("That photo could not be read. Please try again.");
    }
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="flex size-32 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-secondary">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- private, short-lived link
          <img src={preview} alt="Patient photo" className="size-full object-cover" />
        ) : (
          <Camera className="size-10 text-primary" aria-hidden />
        )}
      </div>
      <div className="flex flex-col gap-2">
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
        <Button type="button" onClick={() => fileRef.current?.click()}>
          <Camera aria-hidden /> {preview ? "Retake photo" : "Take photo"}
        </Button>
        <Button type="button" variant="outline" className="hidden md:inline-flex" onClick={() => setWebcam(true)}>
          <Video aria-hidden /> Use laptop camera
        </Button>
        {error && <p role="alert" className="text-destructive">{error}</p>}
      </div>
      {webcam && (
        <WebcamDialog
          onClose={() => setWebcam(false)}
          onShot={async (blob) => {
            setWebcam(false);
            await applyPhoto(blob);
          }}
        />
      )}
    </div>
  );
}

function WebcamDialog({ onClose, onShot }: { onClose: () => void; onShot: (b: Blob) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    navigator.mediaDevices
      ?.getUserMedia({ video: { width: 1280, height: 720 }, audio: false })
      .then((s) => {
        stream = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => setError("The camera could not be opened. Allow camera access in the browser and try again."));
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, []);

  async function shoot() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    onShot(await toSmallJpeg(v, v.videoWidth, v.videoHeight));
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Laptop camera" className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/70 p-4">
      <div className="flex w-full max-w-lg flex-col gap-4 rounded-2xl bg-white p-5">
        <h2 className="text-xl font-bold">Take the patient’s photo</h2>
        {error ? (
          <p role="alert" className="text-destructive">{error}</p>
        ) : (
          <video ref={videoRef} autoPlay playsInline muted className="aspect-video w-full rounded-lg bg-black" />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
          <Button type="button" className="flex-1" onClick={shoot} disabled={Boolean(error)}>
            <Camera aria-hidden /> Take photo
          </Button>
        </div>
      </div>
    </div>
  );
}
