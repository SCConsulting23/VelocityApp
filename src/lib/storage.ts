import "server-only";
import { db } from "@/lib/supabase/admin";

/** Short-lived links (1 hour) so authorised users can view private photos and documents. */
export async function signedUrls(bucket: "driver-docs" | "inspections", paths: (string | null | undefined)[]) {
  const clean = paths.filter(Boolean) as string[];
  if (!clean.length) return {} as Record<string, string>;
  const { data } = await db().storage.from(bucket).createSignedUrls(clean, 3600);
  const out: Record<string, string> = {};
  for (const item of data ?? []) if (item.path && item.signedUrl) out[item.path] = item.signedUrl;
  return out;
}

/** A path is only accepted if it sits in the uploader's own folder. */
export function ownsPath(userId: string, path: string) {
  return path.startsWith(`${userId}/`) && !path.includes("..");
}
