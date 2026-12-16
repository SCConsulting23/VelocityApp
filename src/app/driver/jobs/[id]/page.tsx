import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { biddingOpen, getInspections, getJob, getPayment } from "@/lib/jobs";
import { getSettings } from "@/lib/settings";
import { formatMoney, splitPayment } from "@/lib/fees";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Detail, Field, JobStatusBadge, Notice, PageHeader, TextArea, formatDate } from "@/components/ui";
import { JobSummary } from "@/components/job-summary";
import { InspectionList } from "@/components/inspection-list";
import { placeBid, withdrawBid } from "@/app/driver/actions";

export const metadata = { title: "Job" };

export default async function DriverJobPage({ params, searchParams }: PageProps<"/driver/jobs/[id]">) {
  const user = await requireRole("driver");
  const { id } = await params;
  const sp = await searchParams;
  const job = await getJob(id);
  if (!job) notFound();
  const mine = job.assigned_driver_id === user.id;
  const { data: driver } = await db().from("drivers").select("status").eq("id", user.id).single();
  const { data: bid } = await db().from("bids").select("*").eq("job_id", job.id).eq("driver_id", user.id).maybeSingle();
  // Drivers only see open jobs, jobs they bid on, or jobs assigned to them.
  if (!mine && !bid && !(job.status === "open" && driver?.status === "approved")) notFound();

  const settings = await getSettings();
  const [inspections, payment] = mine ? await Promise.all([getInspections(job.id), getPayment(job.id)]) : [[], null];
  const open = biddingOpen(job);
  const company = job.companies as { name: string } | null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Job #${job.job_number}`}
        subtitle={`${job.pickup_city}, ${job.pickup_province} → ${job.dropoff_city}, ${job.dropoff_province}${mine && company ? ` · ${company.name}` : ""}`}
        action={<JobStatusBadge status={job.status} />}
      />
      {sp.inspected === "pickup" && <Notice color="green">Pickup inspection saved. Drive safe!</Notice>}
      {sp.inspected === "dropoff" && <Notice color="green">Drop-off saved. Velocity will confirm delivery and send your payout.</Notice>}

      {mine && (
        <Card title="Your job">
          <dl className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Detail label="You'll be paid">{payment ? formatMoney(payment.driver_payout_cents) : "—"}</Detail>
            <Detail label="Payout">
              {payment?.status === "released" ? "Sent to your Stripe account" : "After Velocity confirms delivery"}
            </Detail>
          </dl>
          {job.status === "assigned" && (
            <Link href={`/driver/jobs/${job.id}/inspection?kind=pickup`} className="btn-accent w-full py-3 text-base sm:w-auto">Start pickup inspection</Link>
          )}
          {job.status === "in_transit" && (
            <Link href={`/driver/jobs/${job.id}/inspection?kind=dropoff`} className="btn-accent w-full py-3 text-base sm:w-auto">Start drop-off inspection</Link>
          )}
        </Card>
      )}

      {!mine && (
        <Card title={bid?.status === "active" ? "Your sealed bid" : "Place a sealed bid"}>
          <div className="mb-4 flex flex-wrap gap-4 text-sm text-slate-700">
            {settings.showSuggestedPriceToDrivers && job.suggested_price_cents > 0 && <span>Suggested price: <strong>{formatMoney(job.suggested_price_cents)}</strong></span>}
            {job.reserve_price_cents && <span>Customer maximum: <strong>{formatMoney(job.reserve_price_cents)}</strong></span>}
            <span>Bidding closes {formatDate(job.bidding_closes_at, true)}</span>
          </div>
          {bid?.status === "rejected" && <Notice color="yellow">The customer chose another driver for this job.</Notice>}
          {bid?.status === "accepted" && !mine && <Notice color="blue">The customer chose your bid and is completing payment.</Notice>}
          {open ? (
            <>
              <ActionForm action={placeBid}>
                <input type="hidden" name="job_id" value={job.id} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Your price (CAD)" name="amount" inputMode="decimal" required defaultValue={bid?.status === "active" ? bid.amount_cents / 100 : undefined} placeholder="e.g. 350" />
                  <Field label="Date you can pick up" name="available_date" type="date" defaultValue={bid?.available_date ?? job.pickup_date} />
                </div>
                <TextArea label="Message to the customer (optional)" name="message" defaultValue={bid?.message} placeholder="Experience with this type of vehicle, timing, etc." />
                {settings.feePaidBy === "driver" && settings.platformFeePercent > 0 && (
                  <p className="text-xs text-slate-600">
                    Velocity keeps a {settings.platformFeePercent}% service fee from the winning bid.
                    {bid?.status === "active" && <> You&apos;d receive {formatMoney(splitPayment(bid.amount_cents, settings.platformFeePercent, "driver").driverPayoutCents)}.</>}
                  </p>
                )}
                <SubmitButton variant="accent">{bid?.status === "active" ? "Update bid" : "Send bid"}</SubmitButton>
              </ActionForm>
              {bid?.status === "active" && (
                <ActionForm action={withdrawBid} className="mt-3">
                  <input type="hidden" name="job_id" value={job.id} />
                  <SubmitButton variant="secondary" confirm="Withdraw your bid?">Withdraw bid</SubmitButton>
                </ActionForm>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-600">Bidding is closed for this job.</p>
          )}
        </Card>
      )}

      <JobSummary job={job} showContacts={mine} />
      {mine && <InspectionList inspections={inspections} />}
    </div>
  );
}
