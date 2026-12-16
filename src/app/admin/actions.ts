"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { notifyUsers } from "@/lib/notify";
import { sendDriverRegistrationEmail } from "@/lib/drivers";
import { refundCustomer, releaseToDriver } from "@/lib/payments";
import { dollarsToCents, formatMoney } from "@/lib/fees";
import { DEFAULT_PRICING, type PricingVariables } from "@/lib/pricing";
import { SMS_EVENTS, type SmsEvent } from "@/lib/constants";
import { getJob } from "@/lib/jobs";
import { env } from "@/lib/env";
import type { ActionState } from "@/components/forms";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

// ---------------- Drivers ----------------
export async function setDriverStatus(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const id = String(fd.get("driver_id"));
  const status = String(fd.get("status"));
  if (!["approved", "rejected", "suspended", "pending_review"].includes(status)) return { error: "Unknown status." };
  await db()
    .from("drivers")
    .update({ status, ...(status === "approved" ? { approved_at: new Date().toISOString() } : {}) })
    .eq("id", id);
  if (status === "approved") {
    await notifyUsers("driver_approved", [id], `You're approved to drive with Velocity! Set up payouts, then start bidding: ${env.siteUrl}/driver/payouts`);
  }
  revalidatePath(`/admin/drivers/${id}`);
  return { success: `Driver is now ${status.replace("_", " ")}.` };
}

export async function resendDriverLink(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const id = String(fd.get("driver_id"));
  await db().from("drivers").update({ status: "pending_registration" }).eq("id", id).eq("status", "pending_registration");
  const { link, emailed } = await sendDriverRegistrationEmail(id);
  return { success: `${emailed ? "Email sent." : "Email is not configured, so nothing was sent."} Registration link (valid 14 days, driver must be logged in): ${link}` };
}

export async function saveDriverNotes(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  await db().from("drivers").update({ admin_notes: String(fd.get("admin_notes") ?? "") }).eq("id", String(fd.get("driver_id")));
  return { success: "Notes saved." };
}

// ---------------- Jobs ----------------
export async function confirmDelivery(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const job = await getJob(String(fd.get("job_id")));
  if (!job) return { error: "Job not found." };
  if (!["delivered", "in_transit", "assigned"].includes(job.status)) return { error: `Job is ${job.status}; it can't be confirmed.` };
  try {
    await releaseToDriver(job.id);
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath(`/admin/jobs/${job.id}`);
  return { success: "Delivery confirmed and driver paid." };
}

export async function adminCancelJob(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const job = await getJob(String(fd.get("job_id")));
  if (!job) return { error: "Job not found." };
  if (["completed", "cancelled"].includes(job.status)) return { error: "Job is already closed." };
  const { data: payment } = await db().from("payments").select("status").eq("job_id", job.id).maybeSingle();
  try {
    if (payment && ["held", "partially_refunded"].includes(payment.status)) await refundCustomer(job.id);
  } catch (e) {
    return { error: `Refund failed: ${errMsg(e)}` };
  }
  await db().from("jobs").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("id", job.id);
  await db().from("bids").update({ status: "rejected" }).eq("job_id", job.id).eq("status", "active");
  await notifyUsers("job_cancelled", [job.customer_id, job.assigned_driver_id], `Job #${job.job_number} was cancelled by Velocity${payment?.status === "held" ? " and the payment refunded" : ""}.`);
  revalidatePath(`/admin/jobs/${job.id}`);
  return { success: "Job cancelled." };
}

export async function setJobStatus(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const id = String(fd.get("job_id"));
  const status = String(fd.get("status"));
  // Money-moving statuses (completed / cancelled) must use the buttons above, not this override.
  if (!["open", "assigned", "in_transit", "delivered", "disputed"].includes(status)) return { error: "Use the Confirm or Cancel buttons for that." };
  await db().from("jobs").update({ status }).eq("id", id);
  revalidatePath(`/admin/jobs/${id}`);
  return { success: `Status set to ${status}.` };
}

export async function saveJobNotes(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  await db().from("jobs").update({ admin_notes: String(fd.get("admin_notes") ?? "") }).eq("id", String(fd.get("job_id")));
  return { success: "Notes saved." };
}

// ---------------- Disputes ----------------
/** Settle a dispute: optionally refund part/all to the customer, and pay the driver what's fair. */
export async function resolveDispute(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const disputeId = String(fd.get("dispute_id"));
  const { data: dispute } = await db().from("disputes").select("*").eq("id", disputeId).single();
  if (!dispute || dispute.status !== "open") return { error: "Dispute not found or already resolved." };
  const job = await getJob(dispute.job_id);
  if (!job) return { error: "Job not found." };
  const resolution = String(fd.get("resolution") ?? "").trim();
  if (resolution.length < 5) return { error: "Please write a short resolution note." };

  const refund = fd.get("refund") ? dollarsToCents(fd.get("refund")) : 0;
  const payDriver = fd.get("pay_driver") !== null && fd.get("pay_driver") !== "" ? dollarsToCents(fd.get("pay_driver")) : null;
  if (!Number.isFinite(refund) || refund < 0) return { error: "Refund must be a dollar amount." };
  if (payDriver !== null && (!Number.isFinite(payDriver) || payDriver < 0)) return { error: "Driver payout must be a dollar amount." };

  const { data: payment } = await db().from("payments").select("*").eq("job_id", job.id).maybeSingle();
  try {
    if (payment && refund > 0) await refundCustomer(job.id, refund);
    if (payment && payDriver !== null) {
      const fresh = (await db().from("payments").select("*").eq("id", payment.id).single()).data!;
      const available = fresh.customer_total_cents - fresh.refunded_cents;
      if (payDriver > available) return { error: `Only ${formatMoney(available)} is left to pay out after the refund.` };
      if (["held", "partially_refunded"].includes(fresh.status)) await releaseToDriver(job.id, payDriver);
    }
  } catch (e) {
    return { error: errMsg(e) };
  }

  await db().from("disputes").update({ status: "resolved", resolution, resolved_at: new Date().toISOString() }).eq("id", disputeId);
  const { data: after } = await db().from("payments").select("status").eq("job_id", job.id).maybeSingle();
  if (after?.status === "refunded") {
    await db().from("jobs").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("id", job.id);
  } else if (after?.status !== "released") {
    // Nothing paid out yet: return the job to where it was before the dispute.
    await db().from("jobs").update({ status: job.delivered_at ? "delivered" : job.picked_up_at ? "in_transit" : "assigned" }).eq("id", job.id);
  }
  await notifyUsers("dispute_resolved", [job.customer_id, job.assigned_driver_id], `The dispute on job #${job.job_number} was resolved: ${resolution.slice(0, 120)}`);
  revalidatePath("/admin/disputes");
  return { success: "Dispute resolved." };
}

// ---------------- Settings ----------------
export async function saveSettings(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const fee = Number(fd.get("platform_fee_percent"));
  if (!Number.isFinite(fee) || fee < 0 || fee > 50) return { error: "Platform fee must be between 0 and 50%." };
  const multiplier = Number(fd.get("reserve_price_multiplier"));
  if (!Number.isFinite(multiplier) || multiplier < 1 || multiplier > 5) return { error: "Reserve multiplier must be between 1 and 5." };
  const hours = Number(fd.get("default_bidding_hours"));
  if (!Number.isInteger(hours) || hours < 1 || hours > 336) return { error: "Bidding hours must be 1–336." };

  const sms: Record<string, boolean> = {};
  for (const key of Object.keys(SMS_EVENTS) as SmsEvent[]) sms[key] = fd.get(`sms_${key}`) === "on";

  const pricing: Record<string, number | boolean> = {};
  for (const key of Object.keys(DEFAULT_PRICING) as (keyof PricingVariables)[]) {
    if (typeof DEFAULT_PRICING[key] === "boolean") pricing[key] = fd.get(`p_${key}`) === "on";
    else {
      const n = Number(fd.get(`p_${key}`));
      if (!Number.isFinite(n) || n < 0) return { error: `Pricing value "${key}" must be a positive number.` };
      pricing[key] = n;
    }
  }

  const { error } = await db()
    .from("platform_settings")
    .update({
      platform_fee_percent: fee,
      fee_paid_by: fd.get("fee_paid_by") === "driver" ? "driver" : "customer",
      show_suggested_price_to_customers: fd.get("show_suggested_price_to_customers") === "on",
      show_suggested_price_to_drivers: fd.get("show_suggested_price_to_drivers") === "on",
      reserve_price_multiplier: multiplier,
      require_reserve_price: fd.get("require_reserve_price") === "on",
      default_bidding_hours: hours,
      admin_phone: String(fd.get("admin_phone") ?? "").trim(),
      admin_email: String(fd.get("admin_email") ?? "").trim(),
      sms_events: sms,
      pricing,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);
  if (error) return { error: "Could not save settings." };
  revalidatePath("/admin/settings");
  return { success: "Settings saved. New fees apply to bids accepted from now on." };
}
