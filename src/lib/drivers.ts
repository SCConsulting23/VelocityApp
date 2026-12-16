import "server-only";
import { db } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { sendEmail } from "@/lib/notify";

/** Make a fresh registration link for a driver and email it to them. Returns the link. */
export async function sendDriverRegistrationEmail(driverId: string): Promise<{ link: string; emailed: boolean }> {
  const token = crypto.randomUUID();
  const expires = new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString();
  await db()
    .from("drivers")
    .update({ registration_token: token, registration_token_expires_at: expires, registration_email_sent_at: new Date().toISOString() })
    .eq("id", driverId);
  const { data: profile } = await db().from("profiles").select("full_name, email").eq("id", driverId).single();
  const link = `${env.siteUrl}/driver/register?token=${token}`;
  const name = profile?.full_name?.split(" ")[0] || "there";
  const emailed = await sendEmail(
    profile?.email ?? "",
    "Finish your Velocity driver registration",
    `<p>Hi ${escapeHtml(name)},</p>
     <p>Thanks for signing up to drive with Velocity Vehicle Transfers. To start bidding on transfer jobs,
     please finish your driver registration. You'll need your driver's licence and a recent driver's abstract.</p>
     <p><a href="${link}">Finish my registration</a></p>
     <p>This link works for 14 days. You'll need to be logged in with the account you signed up with.</p>
     <p>— The Velocity team</p>`,
    "driver_registration_link",
  );
  return { link, emailed };
}

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
