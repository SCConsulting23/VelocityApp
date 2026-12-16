"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createSessionClient } from "@/lib/supabase/server";
import { db } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { getCurrentUser, homeFor, requireRole } from "@/lib/auth";
import { sendDriverRegistrationEmail } from "@/lib/drivers";
import type { ActionState } from "@/components/forms";

function safeNext(next: FormDataEntryValue | null) {
  const s = String(next ?? "");
  return s.startsWith("/") && !s.startsWith("//") ? s : null;
}

export async function login(_: ActionState, fd: FormData): Promise<ActionState> {
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(fd.get("email") ?? "").trim(),
    password: String(fd.get("password") ?? ""),
  });
  if (error) return { error: error.message === "Email not confirmed" ? "Please confirm your email first. Check your inbox for the link." : "Wrong email or password." };
  const user = await getCurrentUser();
  redirect(safeNext(fd.get("next")) ?? (user ? homeFor(user.role) : "/dashboard"));
}

const accountSchema = z.object({
  full_name: z.string().trim().min(2, "Please enter your full name"),
  email: z.email("Please enter a valid email").transform((s) => s.trim().toLowerCase()),
  phone: z.string().trim().min(10, "Please enter a mobile number so we can text you"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const companySchema = z.object({
  company_name: z.string().trim().min(2, "Please enter your company name (or your own name for a private move)"),
  company_type: z.enum(["logistics", "trucking", "utilities", "car_dealer", "private", "other"]),
  address: z.string().trim().default(""),
  city: z.string().trim().min(1, "City is required"),
  province: z.string().length(2),
  postal_code: z.string().trim().default(""),
  billing_email: z.string().trim().default(""),
});

export async function signupCustomer(_: ActionState, fd: FormData): Promise<ActionState> {
  const raw = Object.fromEntries(fd);
  const acct = accountSchema.safeParse(raw);
  if (!acct.success) return { error: acct.error.issues[0].message };
  const co = companySchema.safeParse(raw);
  if (!co.success) return { error: co.error.issues[0].message };

  const supabase = await createSessionClient();
  const { data, error } = await supabase.auth.signUp({
    email: acct.data.email,
    password: acct.data.password,
    options: {
      emailRedirectTo: `${env.siteUrl}/auth/callback?next=/customer`,
      data: { role: "customer", full_name: acct.data.full_name, phone: acct.data.phone },
    },
  });
  if (error || !data.user) return { error: error?.message ?? "Could not create your account." };
  if (data.user.identities?.length === 0) return { error: "An account with this email already exists. Try logging in." };

  const { error: coErr } = await db().from("companies").insert({
    owner_id: data.user.id,
    name: co.data.company_name,
    company_type: co.data.company_type,
    address: co.data.address,
    city: co.data.city,
    province: co.data.province,
    postal_code: co.data.postal_code,
    billing_email: co.data.billing_email || acct.data.email,
    phone: acct.data.phone,
  });
  if (coErr) return { error: "Your account was created but we couldn't save your company. Please contact support." };

  if (data.session) redirect("/customer");
  return { success: "Almost done! Check your email and click the confirmation link, then log in." };
}

const driverSchema = accountSchema.extend({
  city: z.string().trim().min(1, "City is required"),
  province: z.string().length(2),
});

export async function signupDriver(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = driverSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const supabase = await createSessionClient();
  const { data, error } = await supabase.auth.signUp({
    email: d.email,
    password: d.password,
    options: {
      emailRedirectTo: `${env.siteUrl}/auth/callback?next=/driver`,
      data: { role: "driver", full_name: d.full_name, phone: d.phone, city: d.city, province: d.province },
    },
  });
  if (error || !data.user) return { error: error?.message ?? "Could not create your account." };
  if (data.user.identities?.length === 0) return { error: "An account with this email already exists. Try logging in." };

  await sendDriverRegistrationEmail(data.user.id);
  if (data.session) redirect("/driver");
  return {
    success:
      "Thanks for signing up! We sent you two emails: one to confirm your email address, and one with a link to finish your driver registration.",
  };
}

export async function requestPasswordReset(_: ActionState, fd: FormData): Promise<ActionState> {
  const supabase = await createSessionClient();
  await supabase.auth.resetPasswordForEmail(String(fd.get("email") ?? "").trim(), {
    redirectTo: `${env.siteUrl}/auth/callback?next=/account`,
  });
  return { success: "If that email has an account, we've sent a link to reset your password." };
}

export async function updateAccount(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole();
  const full_name = String(fd.get("full_name") ?? "").trim();
  const phone = String(fd.get("phone") ?? "").trim();
  if (full_name.length < 2) return { error: "Please enter your name." };
  await db().from("profiles").update({ full_name, phone, sms_opt_in: fd.get("sms_opt_in") === "on" }).eq("id", user.id);
  return { success: "Saved." };
}

export async function changePassword(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole();
  const password = String(fd.get("password") ?? "");
  if (password.length < 8) return { error: "Password must be at least 8 characters." };
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.updateUser({ password });
  return error ? { error: error.message } : { success: "Password updated." };
}
