"use client";
import { createBrowserClient } from "@supabase/ssr";

/** Browser client. Only used for uploading photos/documents straight to private storage. */
export function createBrowserSupabase() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
