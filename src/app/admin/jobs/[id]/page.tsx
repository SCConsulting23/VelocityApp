import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { getBidsWithDrivers, getDisputes, getInspections, getJob, getPayment } from "@/lib/jobs";
import { formatMoney } from "@/lib/fees";
import { JOB_STATUS_LABELS } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Detail, Empty, JobStatusBadge, PageHeader, formatDate } from "@/components/ui";
import { JobSummary } from "@/components/job-summary";
import { InspectionList } from "@/components/inspection-list";
import { adminCancelJob, confirmDelivery, saveJobNotes, setJobStatus } from "@/app/admin/actions";

export const metadata = { title: "Job" };

export default async function AdminJobPage({ params }: PageProps<"/admin/jobs/[id]">) {
  await requireRole("admin");
  const { id } = await params;
  const job = await getJob(id);
  if (!job) notFound();
  const [bids, payment, inspections, disputes, { data: customer }] = await Promise.all([
    getBidsWithDrivers(job.id),
    getPayment(job.id),
    getInspections(job.id),
    getDisputes(job.id),
    db().from("profiles").select("full_name, email, phone").eq("id", job.customer_id).single(),
  ]);
  const company = job.companies as { name: string } | null;
  const canConfirm = ["delivered", "in_transit", "assigned"].includes(job.status) && payment?.status === "held";

  return (
    <div className="space-y-6">
      <PageHeader title={`Job #${job.job_number}`} subtitle={`${company?.name ?? ""} · ${customer?.full_name ?? ""} · ${customer?.email ?? ""} · ${customer?.phone ?? ""}`} action={<JobStatusBadge status={job.status} />} />

      <Card title="Actions">
        <div className="flex flex-wrap gap-3">
          {canConfirm && (
            <ActionForm action={confirmDelivery} className="">
              <input type="hidden" name="job_id" value={job.id} />
              <SubmitButton variant="accent" confirm={`Confirm delivery and send ${formatMoney(payment?.driver_payout_cents)} to the driver?`}>
                Confirm delivery &amp; pay driver
              </SubmitButton>
            </ActionForm>
          )}
          {!["completed", "cancelled"].includes(job.status) && (
            <ActionForm action={adminCancelJob} className="">
              <input type="hidden" name="job_id" value={job.id} />
              <SubmitButton variant="danger" confirm="Cancel this job? If it's paid, the customer gets a full refund.">Cancel{payment?.status === "held" ? " & refund" : ""}</SubmitButton>
            </ActionForm>
          )}
          {disputes.some((d) => d.status === "open") && <Link href="/admin/disputes" className="btn-secondary">Resolve dispute</Link>}
        </div>
        <ActionForm action={setJobStatus} className="mt-4 flex flex-wrap items-end gap-2">
          <input type="hidden" name="job_id" value={job.id} />
          <label className="block">
            <span className="label">Override status (no money moves)</span>
            <select name="status" defaultValue={job.status} className="input">
              {["open", "assigned", "in_transit", "delivered", "disputed"].map((s) => <option key={s} value={s}>{JOB_STATUS_LABELS[s]}</option>)}
            </select>
          </label>
          <SubmitButton variant="secondary">Set</SubmitButton>
        </ActionForm>
      </Card>

      <Card title="Money">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Detail label="Suggested price">{formatMoney(job.suggested_price_cents)}</Detail>
          <Detail label="Customer max">{formatMoney(job.reserve_price_cents)}</Detail>
          <Detail label="Customer paid">{formatMoney(payment?.customer_total_cents)}</Detail>
          <Detail label="Driver payout">{formatMoney(payment?.driver_payout_cents)}</Detail>
          <Detail label="Velocity fee">{formatMoney(payment?.platform_fee_cents)}{job.platform_fee_percent != null && ` (${job.platform_fee_percent}%, paid by ${job.fee_paid_by})`}</Detail>
          <Detail label="Payment status">{payment?.status}</Detail>
          <Detail label="Refunded">{formatMoney(payment?.refunded_cents)}</Detail>
          <Detail label="Stripe">{payment?.stripe_payment_intent_id && <a className="text-brand-600 underline" href={`https://dashboard.stripe.com/payments/${payment.stripe_payment_intent_id}`} target="_blank" rel="noreferrer">View payment</a>}</Detail>
        </dl>
      </Card>

      <Card title={`Bids (${bids.length})`}>
        {!bids.length ? <Empty>No bids.</Empty> : (
          <ul className="divide-y divide-slate-200 text-sm">
            {bids.map((b) => (
              <li key={b.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  <Link href={`/admin/drivers/${b.driver_id}`} className="font-semibold text-brand-600">{b.driver.name}</Link> · {b.driver.city} {b.driver.province}
                  {b.message && <span className="block text-xs text-slate-500">“{b.message}”</span>}
                </span>
                <span>{formatMoney(b.amount_cents)} · {b.status}{b.id === job.accepted_bid_id && " ★"}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <JobSummary job={job} showContacts />
      <InspectionList inspections={inspections} />

      {disputes.length > 0 && (
        <Card title="Disputes">
          {disputes.map((d) => (
            <div key={d.id} className="mb-3 text-sm">
              <p><strong>{d.status}</strong> · {formatDate(d.created_at, true)}</p>
              <p>{d.reason}</p>
              {d.resolution && <p className="text-green-800">Resolution: {d.resolution}</p>}
            </div>
          ))}
        </Card>
      )}

      <Card title="Admin notes (private)">
        <ActionForm action={saveJobNotes}>
          <input type="hidden" name="job_id" value={job.id} />
          <textarea name="admin_notes" defaultValue={job.admin_notes} rows={3} className="input" />
          <SubmitButton variant="secondary">Save notes</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
