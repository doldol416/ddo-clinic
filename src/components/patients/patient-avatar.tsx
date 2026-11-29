import { UserRound } from "lucide-react";

// Patient photo (short-lived private link) or a placeholder.
export function PatientAvatar({ url, size }: { url: string | null; size: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary"
      style={{ width: size, height: size }}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- private, short-lived link
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <UserRound className="size-1/2 text-primary" aria-hidden />
      )}
    </span>
  );
}
