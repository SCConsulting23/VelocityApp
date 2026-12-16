import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { db } from "@/lib/supabase/admin";

export type Role = "customer" | "driver" | "admin";

export type CurrentUser = {
  id: string;
  email: string;
  role: Role;
  fullName: string;
  phone: string;
  smsOptIn: boolean;
};

/** Who is logged in? Returns null if nobody. Verified with Supabase on every request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const { data: profile } = await db()
    .from("profiles")
    .select("id, role, full_name, email, phone, sms_opt_in")
    .eq("id", data.user.id)
    .single<{ id: string; role: Role; full_name: string; email: string; phone: string; sms_opt_in: boolean }>();
  if (!profile) return null;
  return {
    id: profile.id,
    email: profile.email || data.user.email || "",
    role: profile.role,
    fullName: profile.full_name,
    phone: profile.phone,
    smsOptIn: profile.sms_opt_in,
  };
});

/** Use at the top of every page and server action. Redirects away if the role doesn't match. */
export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (roles.length && !roles.includes(user.role)) redirect(homeFor(user.role));
  return user;
}

export function homeFor(role: Role) {
  return role === "admin" ? "/admin" : role === "driver" ? "/driver" : "/customer";
}
