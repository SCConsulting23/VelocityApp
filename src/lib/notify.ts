import "server-only";
import twilio from "twilio";
import { env, features } from "@/lib/env";
import { db } from "@/lib/supabase/admin";
import { getSettings } from "@/lib/settings";
import type { SmsEvent } from "@/lib/constants";

let client: ReturnType<typeof twilio> | null = null;
function twilioClient() {
  if (!client) client = twilio(env.twilioAccountSid, env.twilioAuthToken);
  return client;
}

/** Turns "416-555-1234" or "4165551234" into "+14165551234" (Canada/US). */
export function toE164(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  if (phone.trim().startsWith("+") && digits.length >= 8) return `+${digits}`;
  return null;
}

async function log(entry: {
  user_id?: string | null;
  event: string;
  channel: string;
  recipient: string;
  body: string;
  status: string;
  error?: string | null;
}) {
  await db().from("notification_log").insert(entry);
}

async function sendSms(to: string, body: string, event: string, userId: string | null) {
  const phone = toE164(to);
  if (!phone) {
    await log({ user_id: userId, event, channel: "sms", recipient: to, body, status: "skipped", error: "No valid phone number" });
    return;
  }
  if (!features.sms) {
    console.info(`[sms:disabled] to ${phone}: ${body}`);
    await log({ user_id: userId, event, channel: "sms", recipient: phone, body, status: "skipped", error: "Twilio is not configured" });
    return;
  }
  try {
    await twilioClient().messages.create({
      to: phone,
      body,
      ...(env.twilioMessagingServiceSid
        ? { messagingServiceSid: env.twilioMessagingServiceSid }
        : { from: env.twilioFromNumber }),
    });
    await log({ user_id: userId, event, channel: "sms", recipient: phone, body, status: "sent" });
  } catch (e) {
    await log({ user_id: userId, event, channel: "sms", recipient: phone, body, status: "failed", error: String(e) });
  }
}

/**
 * Text one or more users about an event, if the admin has that event turned on
 * and the user has not opted out. Never throws: a failed text must not break the app.
 */
export async function notifyUsers(event: SmsEvent, userIds: (string | null | undefined)[], body: string) {
  try {
    const settings = await getSettings();
    if (!settings.smsEvents[event]) return;
    const ids = [...new Set(userIds.filter(Boolean) as string[])];
    if (!ids.length) return;
    const { data: profiles } = await db().from("profiles").select("id, phone, sms_opt_in").in("id", ids);
    await Promise.all(
      (profiles ?? [])
        .filter((p: { sms_opt_in: boolean }) => p.sms_opt_in)
        .map((p: { id: string; phone: string }) => sendSms(p.phone, `Velocity: ${body}`, event, p.id)),
    );
  } catch (e) {
    console.error("notifyUsers failed", e);
  }
}

/** Text the admin phone number set in Admin -> Settings. */
export async function notifyAdmin(event: SmsEvent, body: string) {
  try {
    const settings = await getSettings();
    if (!settings.smsEvents[event] || !settings.adminPhone) return;
    await sendSms(settings.adminPhone, `Velocity admin: ${body}`, event, null);
  } catch (e) {
    console.error("notifyAdmin failed", e);
  }
}

/** Sends an email through Resend (https://resend.com). If no key is set, it is logged instead. */
export async function sendEmail(to: string, subject: string, html: string, event = "email") {
  if (!features.email) {
    console.info(`[email:disabled] to ${to}: ${subject}\n${html}`);
    await log({ event, channel: "email", recipient: to, body: subject, status: "skipped", error: "Resend is not configured" });
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.emailFrom, to, subject, html }),
    });
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
    await log({ event, channel: "email", recipient: to, body: subject, status: "sent" });
    return true;
  } catch (e) {
    await log({ event, channel: "email", recipient: to, body: subject, status: "failed", error: String(e) });
    return false;
  }
}
