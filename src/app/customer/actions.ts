"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { getSettings } from "@/lib/settings";
import { calculateQuote, type VehicleTier } from "@/lib/pricing";
import { dollarsToCents, splitPayment } from "@/lib/fees";
import { env, features } from "@/lib/env";
import { stripe } from "@/lib/stripe";
import { notifyAdmin, notifyUsers } from "@/lib/notify";
import { getJob } from "@/lib/jobs";
import type { ActionState } from "@/components/forms";

const text = (max = 300) => z.string().trim().max(max).default("");

const jobSchema = z.object({
  pickup_address: z.string().trim().min(3, "Pickup address is required"),
  pickup_city: z.string().trim().min(1, "Pickup city is required"),
  pickup_province: z.string().length(2),
  pickup_postal_code: text(10),
  pickup_contact_name: text(),
  pickup_contact_phone: text(30),
  pickup_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pickup date is required"),
  pickup_time_window: text(100),
  dropoff_address: z.string().trim().min(3, "Drop-off address is required"),
  dropoff_city: z.string().trim().min(1, "Drop-off city is required"),
  dropoff_province: z.string().length(2),
  dropoff_postal_code: text(10),
  dropoff_contact_name: text(),
  dropoff_contact_phone: text(30),
  deliver_by: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  vin: text(30),
  unit_number: text(30),
  plate: text(20),
  vehicle_year: z.coerce.number().int().min(1950).max(2100).optional().or(z.literal("").transform(() => undefined)),
  vehicle_make: text(60),
  vehicle_model: text(60),
  vehicle_tier: z.coerce.number().int().min(1).max(3),
  required_licence_class: text(10),
  po_number: text(60),
  notes: text(2000),
  distance_km: z.coerce.number().positive("Please enter the driving distance in km").max(10000),
  reserve_price: z.string().default(""),
  bidding_hours: z.coerce.number().int().min(1).max(24 * 14).optional(),
});

export async function createJob(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("customer");
  const parsed = jobSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const j = parsed.data;
  if (!j.vin && !j.unit_number) return { error: "Please enter the VIN or the unit number so the driver can find the vehicle." };

  const { data: company } = await db().from("companies").select("id").eq("owner_id", user.id).single();
  if (!company) return { error: "Please set up your company first." };

  const settings = await getSettings();
  const quote = calculateQuote({ distanceKm: j.distance_km, tier: j.vehicle_tier as VehicleTier }, settings.pricing);
  const suggestedCents = quote.suggestedPrice * 100;

  let reserveCents: number | null = null;
  if (j.reserve_price) {
    reserveCents = dollarsToCents(j.reserve_price);
    if (!Number.isFinite(reserveCents) || reserveCents <= 0) return { error: "Maximum price must be a dollar amount." };
  } else if (settings.requireReservePrice) {
    reserveCents = Math.round(suggestedCents * settings.reservePriceMultiplier);
  }

  const hours = j.bidding_hours ?? settings.defaultBiddingHours;
  const { reserve_price: _r, bidding_hours: _b, deliver_by, vehicle_year, ...rest } = j;
  void _r;
  void _b;
  const { data: job, error } = await db()
    .from("jobs")
    .insert({
      ...rest,
      deliver_by: deliver_by || null,
      vehicle_year: vehicle_year ?? null,
      company_id: company.id,
      customer_id: user.id,
      suggested_price_cents: suggestedCents,
      reserve_price_cents: reserveCents,
      bidding_closes_at: new Date(Date.now() + hours * 3600 * 1000).toISOString(),
    })
    .select("id, job_number")
    .single();
  if (error || !job) return { error: "Could not save the job. Please try again." };

  // Text approved drivers who live in the pickup province.
  const { data: drivers } = await db().from("drivers").select("id").eq("status", "approved").eq("province", j.pickup_province);
  await notifyUsers(
    "new_job_posted",
    (drivers ?? []).map((d: { id: string }) => d.id),
    `New transfer job #${job.job_number}: ${j.pickup_city} → ${j.dropoff_city} on ${j.pickup_date}. Bid now: ${env.siteUrl}/driver/jobs/${job.id}`,
  );
  redirect(`/customer/jobs/${job.id}?posted=1`);
}

async function ownJob(jobId: string) {
  const user = await requireRole("customer");
  const job = await getJob(jobId);
  if (!job || job.customer_id !== user.id) throw new Error("Job not found");
  return { user, job };
}

/** Customer picks a sealed bid. We send them to Stripe to pay; the money is held until delivery is confirmed. */
export async function acceptBid(_: ActionState, fd: FormData): Promise<ActionState> {
  const { job } = await ownJob(String(fd.get("job_id")));
  if (!["open", "awaiting_payment"].includes(job.status)) return { error: "This job is no longer taking bids." };
  if (!features.stripe) return { error: "Payments are not set up yet. Please contact Velocity." };

  const { data: bid } = await db().from("bids").select("*").eq("id", String(fd.get("bid_id"))).eq("job_id", job.id).single();
  if (!bid || bid.status !== "active") return { error: "That bid is no longer available." };
  const { data: driver } = await db().from("drivers").select("status, stripe_account_id, stripe_payouts_enabled").eq("id", bid.driver_id).single();
  if (!driver || driver.status !== "approved" || !driver.stripe_account_id) {
    return { error: "This driver can't take jobs right now. Please choose another bid." };
  }

  // If the customer started paying for a different bid earlier, close that checkout first.
  const { data: previous } = await db().from("payments").select("status, stripe_checkout_session_id").eq("job_id", job.id).maybeSingle();
  if (previous && previous.status !== "pending") return { error: "This job is already paid for." };
  if (previous?.stripe_checkout_session_id) {
    await stripe().checkout.sessions.expire(previous.stripe_checkout_session_id).catch(() => undefined);
  }

  const settings = await getSettings();
  const split = splitPayment(bid.amount_cents, settings.platformFeePercent, settings.feePaidBy);

  const { data: payment, error: payErr } = await db()
    .from("payments")
    .upsert(
      {
        job_id: job.id,
        bid_id: bid.id,
        customer_total_cents: split.customerTotalCents,
        driver_payout_cents: split.driverPayoutCents,
        platform_fee_cents: split.platformFeeCents,
        status: "pending",
      },
      { onConflict: "job_id" },
    )
    .select("id, status")
    .single();
  if (payErr || !payment) return { error: "Could not start payment. Please try again." };

  let session;
  try {
    session = await stripe().checkout.sessions.create({
    mode: "payment",
    currency: "cad",
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "cad",
          unit_amount: split.customerTotalCents,
          product_data: {
            name: `Vehicle transfer #${job.job_number}`,
            description: `${job.pickup_city}, ${job.pickup_province} → ${job.dropoff_city}, ${job.dropoff_province}`,
          },
        },
      },
    ],
    payment_intent_data: {
      transfer_group: job.id,
      metadata: { job_id: job.id, bid_id: bid.id, payment_id: payment.id },
      description: `Velocity transfer #${job.job_number}`,
    },
    metadata: { job_id: job.id, bid_id: bid.id, payment_id: payment.id },
    expires_at: Math.floor(Date.now() / 1000) + 60 * 60, // 1 hour
    success_url: `${env.siteUrl}/customer/jobs/${job.id}?paid=1`,
    cancel_url: `${env.siteUrl}/customer/jobs/${job.id}?cancelled=1`,
    });
  } catch (e) {
    console.error("Stripe checkout failed", e);
    return { error: "Could not open the payment page. Please try again." };
  }

  await db().from("payments").update({ stripe_checkout_session_id: session.id }).eq("id", payment.id);
  await db()
    .from("jobs")
    .update({ status: "awaiting_payment", accepted_bid_id: bid.id, platform_fee_percent: settings.platformFeePercent, fee_paid_by: settings.feePaidBy })
    .eq("id", job.id);
  redirect(session.url!);
}

export async function cancelJob(_: ActionState, fd: FormData): Promise<ActionState> {
  const { job } = await ownJob(String(fd.get("job_id")));
  if (!["open", "awaiting_payment"].includes(job.status)) {
    return { error: "This job is already paid for. Please open a dispute or contact Velocity to cancel it." };
  }
  await db().from("jobs").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("id", job.id);
  const { data: bids } = await db().from("bids").select("driver_id").eq("job_id", job.id).eq("status", "active");
  await db().from("bids").update({ status: "rejected" }).eq("job_id", job.id).eq("status", "active");
  await notifyUsers("job_cancelled", (bids ?? []).map((b: { driver_id: string }) => b.driver_id), `Job #${job.job_number} was cancelled by the customer.`);
  revalidatePath(`/customer/jobs/${job.id}`);
  return { success: "Job cancelled." };
}

export async function extendBidding(_: ActionState, fd: FormData): Promise<ActionState> {
  const { job } = await ownJob(String(fd.get("job_id")));
  if (job.status !== "open") return { error: "Only open jobs can be extended." };
  const hours = Math.min(Math.max(Number(fd.get("hours")) || 24, 1), 24 * 14);
  const base = Math.max(Date.now(), new Date(job.bidding_closes_at).getTime());
  await db().from("jobs").update({ bidding_closes_at: new Date(base + hours * 3600 * 1000).toISOString() }).eq("id", job.id);
  revalidatePath(`/customer/jobs/${job.id}`);
  return { success: `Bidding extended by ${hours} hours.` };
}

export async function openDispute(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user, job } = await ownJob(String(fd.get("job_id")));
  const reason = String(fd.get("reason") ?? "").trim();
  if (reason.length < 10) return { error: "Please describe the problem (at least 10 characters)." };
  if (!["assigned", "in_transit", "delivered"].includes(job.status)) return { error: "You can only open a dispute on a paid job before it's completed." };
  await db().from("disputes").insert({ job_id: job.id, opened_by: user.id, reason });
  await db().from("jobs").update({ status: "disputed" }).eq("id", job.id);
  await notifyAdmin("dispute_opened", `Dispute opened on job #${job.job_number}: ${reason.slice(0, 120)}`);
  revalidatePath(`/customer/jobs/${job.id}`);
  return { success: "Dispute opened. The Velocity team will contact you shortly." };
}

const companyUpdate = z.object({
  name: z.string().trim().min(2),
  company_type: z.enum(["logistics", "trucking", "utilities", "car_dealer", "private", "other"]),
  billing_email: text(200),
  pickup_confirmation_email: text(200),
  phone: text(30),
  address: text(),
  city: text(100),
  province: z.string().length(2),
  postal_code: text(10),
  notes: text(2000),
});

export async function updateCompany(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("customer");
  const parsed = companyUpdate.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { data: existing } = await db().from("companies").select("id").eq("owner_id", user.id).maybeSingle();
  const { error } = existing
    ? await db().from("companies").update(parsed.data).eq("id", existing.id)
    : await db().from("companies").insert({ ...parsed.data, owner_id: user.id });
  if (error) return { error: "Could not save." };
  revalidatePath("/customer");
  return { success: "Company details saved." };
}

/** Returns driving distance using Google Maps, if an API key is set. */
export async function lookupDistance(from: string, to: string): Promise<{ km?: number; error?: string }> {
  await requireRole("customer", "admin");
  if (!features.maps) return { error: "Automatic distance isn't set up. Please type the approximate km." };
  const url = new URL("https://maps.googleapis.com/maps/api/distancematrix/json");
  url.searchParams.set("origins", `${from}, Canada`);
  url.searchParams.set("destinations", `${to}, Canada`);
  url.searchParams.set("units", "metric");
  url.searchParams.set("key", env.googleMapsApiKey);
  try {
    const res = await fetch(url, { cache: "no-store" });
    const data = await res.json();
    const meters = data?.rows?.[0]?.elements?.[0]?.distance?.value;
    if (!meters) return { error: "Couldn't find a driving route. Please check the addresses or type the km." };
    return { km: Math.round(meters / 100) / 10 };
  } catch {
    return { error: "Distance lookup failed. Please type the approximate km." };
  }
}

