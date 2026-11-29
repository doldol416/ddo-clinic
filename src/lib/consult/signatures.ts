import { createClient } from "@/lib/supabase/server";
import type { Doctor } from "./data";

// Short-lived links to doctors' signature images.
export async function signatureUrls(doctors: Doctor[]): Promise<Record<string, string>> {
  const paths = doctors.map((d) => d.signature_path).filter((p): p is string => Boolean(p));
  if (!paths.length) return {};
  const supabase = await createClient();
  const { data } = await supabase.storage.from("clinic-files").createSignedUrls(paths, 300);
  const out: Record<string, string> = {};
  for (const r of data ?? []) if (r.path && r.signedUrl) out[r.path] = r.signedUrl;
  return out;
}
