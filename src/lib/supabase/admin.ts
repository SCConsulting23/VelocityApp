import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * Supabase client with full database access (secret key).
 * ONLY use this on the server, and ONLY after checking the user's role
 * with the helpers in src/lib/auth.ts. Never send this key to a browser.
 */
// We don't generate database types, so rows come back loosely typed.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, "public", "public", any, any>;
let cached: Db | null = null;

export function db(): Db {
  if (!cached) {
    if (!env.supabaseUrl || !env.supabaseSecretKey) {
      throw new Error("Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local");
    }
    cached = createClient(env.supabaseUrl, env.supabaseSecretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cached;
}
