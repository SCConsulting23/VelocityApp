import "server-only";
import { db } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe";
import { notifyUsers } from "@/lib/notify";
import { formatMoney } from "@/lib/fees";

/**
 * Called by the Stripe webhook when the customer's card payment succeeds.
 * The money now sits in Velocity's Stripe balance ("held") until delivery is confirmed.
 */
export async function markJobPaid(opts: { jobId: string; bidId: string; paymentId: string; paymentIntentId: string; sessionId: string }) {
  const { data: payment } = await db().from("payments").select("*").eq("id", opts.paymentId).single();
  if (!payment) return;
  if (payment.stripe_payment_intent_id === opts.paymentIntentId) return; // already handled (Stripe can send events twice)
  if (payment.status !== "pending" || payment.bid_id !== opts.bidId) {
    // The customer paid an old checkout after choosing a different bid. Give that money back.
    await stripe().refunds.create({ payment_intent: opts.paymentIntentId }, { idempotencyKey: `stale-${opts.paymentIntentId}` });
    return;
  }

  const pi = await stripe().paymentIntents.retrieve(opts.paymentIntentId);
  const chargeId = typeof pi.latest_charge === "string" ? pi.latest_charge : pi.latest_charge?.id ?? null;

  await db()
    .from("payments")
    .update({ status: "held", stripe_payment_intent_id: opts.paymentIntentId, stripe_checkout_session_id: opts.sessionId, stripe_charge_id: chargeId })
    .eq("id", payment.id);

  const { data: bid } = await db().from("bids").select("id, driver_id").eq("id", opts.bidId).single();
  const { data: job } = await db()
    .from("jobs")
    .update({
      status: "assigned",
      accepted_bid_id: opts.bidId,
      assigned_driver_id: bid!.driver_id,
    })
    .eq("id", opts.jobId)
    .select("job_number, customer_id, pickup_city, dropoff_city, pickup_date")
    .single();

  await db().from("bids").update({ status: "accepted" }).eq("id", opts.bidId);
  const { data: losers } = await db().from("bids").select("driver_id").eq("job_id", opts.jobId).eq("status", "active");
  await db().from("bids").update({ status: "rejected" }).eq("job_id", opts.jobId).eq("status", "active");

  if (job) {
    await notifyUsers("bid_accepted", [bid!.driver_id], `You got job #${job.job_number}: ${job.pickup_city} → ${job.dropoff_city}, pickup ${job.pickup_date}. You'll earn ${formatMoney(payment.driver_payout_cents)}.`);
    await notifyUsers("job_paid", [job.customer_id], `Payment received for job #${job.job_number}. Your driver is booked for ${job.pickup_date}.`);
    await notifyUsers("bid_not_selected", (losers ?? []).map((l: { driver_id: string }) => l.driver_id), `Job #${job.job_number} went to another driver. Thanks for bidding!`);
  }
}

/** Checkout expired without payment: put the job back to accepting bids. */
export async function markCheckoutExpired(jobId: string, paymentId: string, sessionId: string) {
  const { data: payment } = await db().from("payments").select("status, stripe_checkout_session_id").eq("id", paymentId).single();
  if (payment?.status !== "pending" || payment.stripe_checkout_session_id !== sessionId) return; // a newer checkout replaced it
  await db().from("jobs").update({ status: "open", accepted_bid_id: null }).eq("id", jobId).eq("status", "awaiting_payment");
}

/**
 * Admin confirms delivery: pay the driver from the held funds and close the job.
 * `driverAmountCents` lets an admin pay a different amount when settling a dispute.
 */
export async function releaseToDriver(jobId: string, driverAmountCents?: number) {
  const { data: job } = await db().from("jobs").select("*").eq("id", jobId).single();
  const { data: payment } = await db().from("payments").select("*").eq("job_id", jobId).single();
  if (!job || !payment) throw new Error("No payment found for this job.");
  if (!["held", "partially_refunded"].includes(payment.status)) throw new Error(`Payment is ${payment.status}, so it can't be released.`);
  const { data: driver } = await db().from("drivers").select("stripe_account_id").eq("id", job.assigned_driver_id).single();
  if (!driver?.stripe_account_id) throw new Error("The driver has no Stripe payout account.");

  const amount = driverAmountCents ?? payment.driver_payout_cents;
  const maxAvailable = payment.customer_total_cents - payment.refunded_cents;
  if (amount < 0 || amount > maxAvailable) throw new Error(`Payout must be between $0 and ${formatMoney(maxAvailable)}.`);

  let transferId: string | null = null;
  if (amount > 0) {
    const transfer = await stripe().transfers.create(
      {
        amount,
        currency: "cad",
        destination: driver.stripe_account_id,
        transfer_group: job.id,
        ...(payment.stripe_charge_id ? { source_transaction: payment.stripe_charge_id } : {}),
        description: `Velocity job #${job.job_number}`,
        metadata: { job_id: job.id },
      },
      { idempotencyKey: `release-${payment.id}` },
    );
    transferId = transfer.id;
  }
  await db().from("payments").update({ status: "released", stripe_transfer_id: transferId, driver_payout_cents: amount }).eq("id", payment.id);
  await db().from("jobs").update({ status: "completed", completed_at: new Date().toISOString() }).eq("id", job.id);
  await notifyUsers("delivery_confirmed", [job.assigned_driver_id], `Job #${job.job_number} confirmed. ${formatMoney(amount)} is on its way to your bank account.`);
  await notifyUsers("delivery_confirmed", [job.customer_id], `Delivery of job #${job.job_number} is confirmed. Thanks for choosing Velocity!`);
}

/** Refund the customer (all or part). Used when cancelling a paid job or settling a dispute. */
export async function refundCustomer(jobId: string, amountCents?: number) {
  const { data: payment } = await db().from("payments").select("*").eq("job_id", jobId).single();
  if (!payment?.stripe_payment_intent_id) throw new Error("No card payment found for this job.");
  if (!["held", "partially_refunded"].includes(payment.status)) throw new Error(`Payment is ${payment.status}, so it can't be refunded here.`);
  const remaining = payment.customer_total_cents - payment.refunded_cents;
  const amount = amountCents ?? remaining;
  if (amount <= 0 || amount > remaining) throw new Error(`Refund must be between $0.01 and ${formatMoney(remaining)}.`);
  await stripe().refunds.create(
    { payment_intent: payment.stripe_payment_intent_id, amount },
    { idempotencyKey: `refund-${payment.id}-${payment.refunded_cents}-${amount}` },
  );
  const refunded = payment.refunded_cents + amount;
  await db()
    .from("payments")
    .update({ refunded_cents: refunded, status: refunded >= payment.customer_total_cents ? "refunded" : "partially_refunded" })
    .eq("id", payment.id);
  return refunded;
}
