import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getBidsWithDrivers, getDisputes, getInspections, getJob, getPayment } from "@/lib/jobs";
import { getSettings } from "@/lib/settings";
import { formatMoney, splitPayment } from "@/lib/fees";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Detail, Empty, JobStatusBadge, Notice, PageHeader, TextArea, formatDate } from "@/components/ui";
import { JobSummary } from "@/components/job-summary";
import { InspectionList } from "@/components/inspection-list";
import { db } from "@/lib/supabase/admin";
import { isPast } from "@/lib/time";
import { acceptBid, cancelJob, extendBidding, openDispute } from "@/app/customer/actions";

export const metadata = { title: "Job" };

export default async function CustomerJobPage({ params, searchParams }: PageProps<"/customer/jobs/[id]">) {
  const user = await requireRole("customer");
  const { id } = await params;
  const sp = await searchParams;
  const job = await getJob(id);
  if (!job || job.customer_id !== user.id) notFound();

  const [bids, settings, payment, inspections, disputes] = await Promise.all([
    getBidsWithDrivers(job.id),
    getSettings(),
    getPayment(job.id),
    getInspections(job.id),
    getDisputes(job.id),
  ]);

  let driverContact: { full_name: string; phone: string } | null = null;
  if (job.assigned_driver_id) {
    const { data } = await db().from("profiles").select("full_name, phone").eq("id", job.assigned_driver_id).single();
    driverContact = data;
  }

  const closed = isPast(job.bidding_closes_at);
  const canChoose = ["open", "awaiting_payment"].includes(job.status);
  const feePercent = job.platform_fee_percent != null ? Number(job.platform_fee_percent) : settings.platformFeePercent;
  const feePaidBy = (job.fee_paid_by as "customer" | "driver") ?? settings.feePaidBy;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Job #${job.job_number}`}
        subtitle={`${job.pickup_city} → ${job.dropoff_city} · posted ${formatDate(job.created_at)}`}
        action={<JobStatusBadge status={job.status} />}
      />
      {sp.posted && <Notice color="green">Your job is posted. Approved drivers can now send sealed bids. We&apos;ll text you when bids come in.</Notice>}
      {sp.paid && job.status === "awaiting_payment" && <Notice color="blue">Thanks! We&apos;re confirming your payment. This page will update in a few seconds; refresh if it doesn&apos;t.</Notice>}
      {sp.paid && job.status === "assigned" && <Notice color="green">Payment received and held securely. Your driver has been notified.</Notice>}
      {sp.cancelled && <Notice color="yellow">Payment was cancelled. You can choose a bid again whenever you&apos;re ready.</Notice>}

      {canChoose && (
        <Card
          title={`Bids (${bids.filter((b) => b.status === "active").length})`}
          action={<span className="text-xs text-slate-500">{closed ? "Bidding closed" : `Bidding closes ${formatDate(job.bidding_closes_at, true)}`}</span>}
        >
          <p className="mb-4 text-sm text-slate-600">
            Bids are sealed: drivers can&apos;t see each other&apos;s prices.
            {settings.showSuggestedPriceToCustomers && job.suggested_price_cents > 0 && <> Suggested price: <strong>{formatMoney(job.suggested_price_cents)}</strong>.</>}
            {job.reserve_price_cents && <> Your maximum: <strong>{formatMoney(job.reserve_price_cents)}</strong>.</>}
          </p>
          {!bids.length ? (
            <Empty>No bids yet. We&apos;ll text you when one arrives.</Empty>
          ) : (
            <ul className="divide-y divide-slate-200">
              {bids.filter((b) => b.status === "active").map((b) => {
                const total = splitPayment(b.amount_cents, feePercent, feePaidBy).customerTotalCents;
                return (
                  <li key={b.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xl font-bold text-brand-900">{formatMoney(total)}</p>
                      {feePaidBy === "customer" && feePercent > 0 && (
                        <p className="text-xs text-slate-500">{formatMoney(b.amount_cents)} bid + {feePercent}% service fee</p>
                      )}
                      <p className="text-sm text-slate-700">
                        {b.driver.name} · {b.driver.years} yrs experience · {b.driver.completed} Velocity jobs · {b.driver.city} {b.driver.province}
                      </p>
                      {b.available_date && <p className="text-xs text-slate-500">Available {formatDate(b.available_date)}</p>}
                      {b.message && <p className="mt-1 text-sm italic text-slate-600">“{b.message}”</p>}
                    </div>
                    <ActionForm action={acceptBid} className="">
                      <input type="hidden" name="job_id" value={job.id} />
                      <input type="hidden" name="bid_id" value={b.id} />
                      <SubmitButton variant="accent" confirm={`Accept this bid for ${formatMoney(total)}? You'll pay now and we hold the money until delivery is confirmed.`}>
                        Accept &amp; pay
                      </SubmitButton>
                    </ActionForm>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-200 pt-4">
            {job.status === "open" && (
              <ActionForm action={extendBidding} className="flex items-center gap-2">
                <input type="hidden" name="job_id" value={job.id} />
                <input type="hidden" name="hours" value="24" />
                <SubmitButton variant="secondary">Extend bidding 24h</SubmitButton>
              </ActionForm>
            )}
            <ActionForm action={cancelJob}>
              <input type="hidden" name="job_id" value={job.id} />
              <SubmitButton variant="secondary" confirm="Cancel this job? Drivers who bid will be told.">Cancel job</SubmitButton>
            </ActionForm>
          </div>
        </Card>
      )}

      {payment && payment.status !== "pending" && (
        <Card title="Payment">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Detail label="You paid">{formatMoney(payment.customer_total_cents)}</Detail>
            <Detail label="Status">
              {{ held: "Held until delivery is confirmed", released: "Released to driver", refunded: "Refunded", partially_refunded: "Partly refunded", failed: "Failed" }[payment.status as string] ?? payment.status}
            </Detail>
            {payment.refunded_cents > 0 && <Detail label="Refunded">{formatMoney(payment.refunded_cents)}</Detail>}
            {driverContact && (
              <Detail label="Your driver">
                {driverContact.full_name}{" "}
                {driverContact.phone && <a href={`tel:${driverContact.phone}`} className="text-brand-600 underline">{driverContact.phone}</a>}
              </Detail>
            )}
          </dl>
        </Card>
      )}

      <JobSummary job={job} showContacts />

      {["assigned", "in_transit", "delivered", "completed", "disputed"].includes(job.status) && <InspectionList inspections={inspections} />}

      {disputes.length > 0 && (
        <Card title="Disputes">
          <ul className="space-y-3 text-sm">
            {disputes.map((d) => (
              <li key={d.id}>
                <p><strong>{d.status === "open" ? "Open" : "Resolved"}</strong> · {formatDate(d.created_at, true)}</p>
                <p className="text-slate-700">{d.reason}</p>
                {d.resolution && <p className="text-green-800">Resolution: {d.resolution}</p>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {["assigned", "in_transit", "delivered"].includes(job.status) && (
        <Card title="Problem with this job?">
          <ActionForm action={openDispute}>
            <input type="hidden" name="job_id" value={job.id} />
            <TextArea label="Tell us what went wrong" name="reason" required />
            <SubmitButton variant="danger" confirm="Open a dispute? The payment stays on hold until Velocity resolves it.">Open a dispute</SubmitButton>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
