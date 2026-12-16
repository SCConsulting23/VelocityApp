import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { env } from "@/lib/env";
import { stripe } from "@/lib/stripe";
import { db } from "@/lib/supabase/admin";
import { markCheckoutExpired, markJobPaid } from "@/lib/payments";

/**
 * Stripe calls this URL when something happens (payment finished, driver finished onboarding...).
 * Set it up in Stripe Dashboard -> Developers -> Webhooks (see README).
 */
export async function POST(request: NextRequest) {
  const signature = request.headers.get("stripe-signature");
  if (!signature || !env.stripeWebhookSecret) return NextResponse.json({ error: "Not configured" }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(await request.text(), signature, env.stripeWebhookSecret);
  } catch {
    return NextResponse.json({ error: "Bad signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const s = event.data.object as Stripe.Checkout.Session;
        if (s.payment_status !== "paid") break;
        const { job_id, bid_id, payment_id } = s.metadata ?? {};
        const pi = typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id;
        if (job_id && bid_id && payment_id && pi) {
          await markJobPaid({ jobId: job_id, bidId: bid_id, paymentId: payment_id, paymentIntentId: pi, sessionId: s.id });
        }
        break;
      }
      case "checkout.session.expired": {
        const s = event.data.object as Stripe.Checkout.Session;
        const { job_id, payment_id } = s.metadata ?? {};
        if (job_id && payment_id) await markCheckoutExpired(job_id, payment_id, s.id);
        break;
      }
      case "account.updated": {
        const a = event.data.object as Stripe.Account;
        await db().from("drivers").update({ stripe_payouts_enabled: Boolean(a.payouts_enabled) }).eq("stripe_account_id", a.id);
        break;
      }
    }
  } catch (e) {
    console.error("Webhook handling failed", event.type, e);
    return NextResponse.json({ error: "Handler failed" }, { status: 500 }); // Stripe will retry
  }
  return NextResponse.json({ received: true });
}
