"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { biddingOpen, getJob } from "@/lib/jobs";
import { dollarsToCents, formatMoney } from "@/lib/fees";
import { INSPECTION_CHECKLIST, FUEL_LEVELS } from "@/lib/constants";
import { notifyAdmin, notifyUsers } from "@/lib/notify";
import { ownsPath } from "@/lib/storage";
import { sendDriverRegistrationEmail } from "@/lib/drivers";
import { env } from "@/lib/env";
import type { ActionState } from "@/components/forms";

async function getDriver(id: string) {
  const { data } = await db().from("drivers").select("*").eq("id", id).single();
  return data;
}

export async function placeBid(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("driver");
  const driver = await getDriver(user.id);
  if (driver?.status !== "approved") return { error: "Your driver account must be approved before you can bid." };
  if (!driver.stripe_account_id || !driver.stripe_payouts_enabled) return { error: "Please set up payouts first (Payouts tab) so we can pay you." };

  const job = await getJob(String(fd.get("job_id")));
  if (!job || !biddingOpen(job)) return { error: "This job is no longer accepting bids." };

  const amount = dollarsToCents(fd.get("amount"));
  if (!Number.isFinite(amount) || amount < 1000) return { error: "Please enter a bid of at least $10." };
  if (amount > 10_000_000) return { error: "That bid is too high." };
  if (job.reserve_price_cents && amount > job.reserve_price_cents) {
    return { error: `The customer's maximum for this job is ${formatMoney(job.reserve_price_cents)}. Please bid at or below it.` };
  }
  const available = String(fd.get("available_date") ?? "");
  const message = String(fd.get("message") ?? "").trim().slice(0, 500);

  const { data: existing } = await db().from("bids").select("id").eq("job_id", job.id).eq("driver_id", user.id).maybeSingle();
  const row = { amount_cents: amount, message, available_date: /^\d{4}-\d{2}-\d{2}$/.test(available) ? available : null, status: "active" };
  const { error } = existing
    ? await db().from("bids").update(row).eq("id", existing.id)
    : await db().from("bids").insert({ ...row, job_id: job.id, driver_id: user.id });
  if (error) return { error: "Could not save your bid. Please try again." };

  if (!existing) {
    await notifyUsers("new_bid", [job.customer_id], `New bid on job #${job.job_number} (${job.pickup_city} → ${job.dropoff_city}). Review bids: ${env.siteUrl}/customer/jobs/${job.id}`);
  }
  revalidatePath(`/driver/jobs/${job.id}`);
  return { success: existing ? "Your bid was updated." : "Bid sent! It's sealed, so only the customer can see it." };
}

export async function withdrawBid(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("driver");
  const job = await getJob(String(fd.get("job_id")));
  if (!job) return { error: "Job not found." };
  if (job.accepted_bid_id) {
    const { data: accepted } = await db().from("bids").select("driver_id").eq("id", job.accepted_bid_id).single();
    if (accepted?.driver_id === user.id) return { error: "The customer has already chosen your bid. Contact Velocity if you can't do this job." };
  }
  await db().from("bids").update({ status: "withdrawn" }).eq("job_id", job.id).eq("driver_id", user.id).eq("status", "active");
  revalidatePath(`/driver/jobs/${job.id}`);
  return { success: "Bid withdrawn." };
}

export async function resendRegistrationLink(): Promise<ActionState> {
  const user = await requireRole("driver");
  const driver = await getDriver(user.id);
  if (driver?.status !== "pending_registration") return { error: "Your registration is already submitted." };
  const { emailed } = await sendDriverRegistrationEmail(user.id);
  return emailed ? { success: `We sent a new link to ${user.email}.` } : { error: "Email isn't working right now. Please contact Velocity." };
}

const registrationSchema = z.object({
  token: z.string().uuid("This registration link isn't valid."),
  address: z.string().trim().min(3, "Address is required"),
  home_city: z.string().trim().min(1, "City is required"),
  province: z.string().length(2),
  postal_code: z.string().trim().min(3, "Postal code is required"),
  date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date of birth is required"),
  licence_class: z.string().trim().min(1, "Licence class is required"),
  licence_number: z.string().trim().min(5, "Licence number is required"),
  licence_province: z.string().length(2),
  licence_expiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Licence expiry is required"),
  years_experience: z.coerce.number().int().min(0).max(70),
  emergency_contact_name: z.string().trim().min(2, "Emergency contact is required"),
  emergency_contact_phone: z.string().trim().min(10, "Emergency contact phone is required"),
  licence_front_path: z.string().min(1, "Please upload the front of your licence"),
  licence_back_path: z.string().min(1, "Please upload the back of your licence"),
  abstract_path: z.string().min(1, "Please upload your driver's abstract"),
});

export async function submitRegistration(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("driver");
  const parsed = registrationSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const r = parsed.data;
  const driver = await getDriver(user.id);
  if (!driver) return { error: "Driver account not found." };
  if (driver.registration_token !== r.token || new Date(driver.registration_token_expires_at).getTime() < Date.now()) {
    return { error: "This registration link has expired or belongs to another account. Use the newest link in your email." };
  }
  for (const p of [r.licence_front_path, r.licence_back_path, r.abstract_path]) {
    if (!ownsPath(user.id, p)) return { error: "Upload problem. Please re-upload your documents." };
  }
  if (new Date(r.licence_expiry).getTime() < Date.now()) return { error: "Your licence has expired." };
  const tiers = fd.getAll("vehicle_tiers").map(Number).filter((n) => [1, 2, 3].includes(n));
  if (!tiers.length) return { error: "Please choose at least one vehicle class you can drive." };
  if (fd.get("background_check_consent") !== "on") return { error: "Please agree to the background and abstract check." };

  const { token: _t, ...fields } = r;
  void _t;
  await db()
    .from("drivers")
    .update({
      ...fields,
      vehicle_tiers: tiers,
      willing_long_distance: fd.get("willing_long_distance") === "on",
      has_air_brake_endorsement: fd.get("has_air_brake_endorsement") === "on",
      background_check_consent: true,
      status: "pending_review",
      registration_submitted_at: new Date().toISOString(),
      registration_token: null,
    })
    .eq("id", user.id);
  await notifyAdmin("driver_registration_submitted", `${user.fullName} finished driver registration. Review: ${env.siteUrl}/admin/drivers/${user.id}`);
  redirect("/driver?registered=1");
}

export async function submitInspection(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("driver");
  const job = await getJob(String(fd.get("job_id")));
  if (!job || job.assigned_driver_id !== user.id) return { error: "This job isn't assigned to you." };
  const kind = fd.get("kind") === "dropoff" ? "dropoff" : "pickup";
  if (kind === "pickup" && job.status !== "assigned") return { error: "Pickup inspection is already done or the job isn't ready." };
  if (kind === "dropoff" && job.status !== "in_transit") return { error: "Please complete the pickup inspection first." };

  const photos = fd.getAll("photo_paths").map(String).filter(Boolean);
  const odometerPhoto = String(fd.get("odometer_photo_path") ?? "");
  if (photos.length < 4) return { error: "Please upload at least 4 photos (front, back, and both sides)." };
  if (!odometerPhoto) return { error: "Please upload a photo of the odometer." };
  for (const p of [...photos, odometerPhoto]) if (!ownsPath(user.id, p)) return { error: "Upload problem. Please re-take the photos." };

  const odometer = Number(fd.get("odometer_km"));
  if (!Number.isFinite(odometer) || odometer < 0) return { error: "Please enter the odometer reading." };
  const fuel = String(fd.get("fuel_level") ?? "");
  if (!FUEL_LEVELS.includes(fuel)) return { error: "Please choose the fuel level." };
  const receiver = String(fd.get("receiver_name") ?? "").trim();
  if (kind === "dropoff" && receiver.length < 2) return { error: "Please enter the name of the person who received the vehicle." };

  const checklist: Record<string, boolean> = {};
  for (const item of INSPECTION_CHECKLIST) checklist[item] = fd.get(`check_${item}`) === "on";
  const lat = Number(fd.get("latitude"));
  const lng = Number(fd.get("longitude"));

  const { error } = await db().from("inspections").insert({
    job_id: job.id,
    driver_id: user.id,
    kind,
    odometer_km: Math.round(odometer),
    fuel_level: fuel,
    checklist,
    damage_notes: String(fd.get("damage_notes") ?? "").slice(0, 2000),
    notes: String(fd.get("notes") ?? "").slice(0, 2000),
    photo_paths: photos,
    odometer_photo_path: odometerPhoto,
    receiver_name: receiver,
    latitude: Number.isFinite(lat) && lat !== 0 ? lat : null,
    longitude: Number.isFinite(lng) && lng !== 0 ? lng : null,
  });
  if (error) return { error: "Could not save the inspection. Please try again." };

  const now = new Date().toISOString();
  if (kind === "pickup") {
    await db().from("jobs").update({ status: "in_transit", picked_up_at: now }).eq("id", job.id);
    await notifyUsers("pickup_completed", [job.customer_id], `Your vehicle for job #${job.job_number} was picked up in ${job.pickup_city}. Inspection photos: ${env.siteUrl}/customer/jobs/${job.id}`);
  } else {
    await db().from("jobs").update({ status: "delivered", delivered_at: now }).eq("id", job.id);
    await notifyUsers("dropoff_completed", [job.customer_id], `Your vehicle for job #${job.job_number} was delivered to ${job.dropoff_city}, received by ${receiver}.`);
    await notifyAdmin("dropoff_completed", `Job #${job.job_number} delivered. Confirm & pay driver: ${env.siteUrl}/admin/jobs/${job.id}`);
  }
  redirect(`/driver/jobs/${job.id}?inspected=${kind}`);
}
