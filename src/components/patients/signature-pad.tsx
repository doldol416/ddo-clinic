"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Eraser } from "lucide-react";
import { Button } from "@/components/ui/button";

export type SignaturePadHandle = { toBlob: () => Promise<Blob | null>; isEmpty: () => boolean };

// A box to sign in with a finger, pen or mouse.
export const SignaturePad = forwardRef<SignaturePadHandle>(function SignaturePad(_, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  // Match the drawing surface to the box as shown (sharp, and never stretched).
  useEffect(() => {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(r.width * scale);
    c.height = Math.round(r.height * scale);
  }, []);

  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height };
  }

  function start(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const ctx = canvasRef.current!.getContext("2d")!;
    ctx.lineWidth = 3 * Math.min(window.devicePixelRatio || 1, 2);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#132E2D";
    const p = point(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    drawing.current = true;
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const ctx = canvasRef.current!.getContext("2d")!;
    const p = point(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    if (!hasInk) setHasInk(true);
  }

  function clear() {
    const c = canvasRef.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setHasInk(false);
  }

  useImperativeHandle(ref, () => ({
    isEmpty: () => !hasInk,
    toBlob: () =>
      new Promise((resolve) => {
        if (!hasInk) return resolve(null);
        canvasRef.current!.toBlob((b) => resolve(b), "image/png");
      }),
  }));

  return (
    <div className="flex flex-col gap-2">
      <canvas
        ref={canvasRef}
        aria-label="Signature box: sign here with your finger"
        className="h-40 w-full touch-none rounded-xl border-2 border-dashed border-primary bg-white"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={() => (drawing.current = false)}
        onPointerLeave={() => (drawing.current = false)}
      />
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>Sign inside the box</span>
        <Button type="button" variant="outline" onClick={clear}>
          <Eraser aria-hidden /> Clear
        </Button>
      </div>
    </div>
  );
});
