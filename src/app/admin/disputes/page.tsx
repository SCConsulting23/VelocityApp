import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { formatMoney } from "@/lib/fees";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Empty, Field, PageHeader, TextArea, formatDate } from "@/components/ui";
import { resolveDispute } from "@/app/admin/actions";

export const metadata = { title: "Disputes" };

export default async function AdminDisputes() {
  await requireRole("admin");
  const { data: disputes } = await db()
    .from("disputes")
    .select("*, jobs(id, job_number, pickup_city, dropoff_city, payments(customer_total_cents, driver_payout_cents, refunded_cents, status)), profiles(full_name)")
    .order("created_at", { ascending: false })
    .limit(100);
  const open = (disputes ?? []).filter((d) => d.status === "open");
  const closed = (disputes ?? []).filter((d) => d.status !== "open");
  return (
    <div className="space-y-6">
      <PageHeader title="Disputes" subtitle="Payment stays on hold while a dispute is open." />
      {!open.length && <Empty>No open disputes. 🎉</Empty>}
      {open.map((d) => {
        const job = d.jobs as { id: string; job_number: number; pickup_city: string; dropoff_city: string; payments: unknown } | null;
        const pr = job?.payments as { customer_total_cents: number; driver_payout_cents: number; refunded_cents: number; status: string }[] | { customer_total_cents: number; driver_payout_cents: number; refunded_cents: number; status: string } | null;
        const pay = Array.isArray(pr) ? pr[0] : pr;
        return (
          <Card key={d.id} title={`Job #${job?.job_number} · ${job?.pickup_city} → ${job?.dropoff_city}`} action={job && <Link href={`/admin/jobs/${job.id}`} className="text-sm text-brand-600">Open job →</Link>}>
            <p className="text-sm text-slate-500">Opened by {(d.profiles as { full_name: string } | null)?.full_name} · {formatDate(d.created_at, true)}</p>
            <p className="my-3 whitespace-pre-line text-sm">{d.reason}</p>
            {pay && (
              <p className="mb-3 text-sm text-slate-700">
                Customer paid {formatMoney(pay.customer_total_cents)} · driver due {formatMoney(pay.driver_payout_cents)} · already refunded {formatMoney(pay.refunded_cents)} · payment {pay.status}
              </p>
            )}
            <ActionForm action={resolveDispute}>
              <input type="hidden" name="dispute_id" value={d.id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Refund to customer ($)" name="refund" inputMode="decimal" placeholder="0" hint="Leave blank for no refund." />
                <Field label="Pay driver ($)" name="pay_driver" inputMode="decimal" placeholder={pay ? String(pay.driver_payout_cents / 100) : ""} hint="Leave blank to keep the payment on hold." />
              </div>
              <TextArea label="Resolution (sent to both parties)" name="resolution" required />
              <SubmitButton variant="accent" confirm="Resolve this dispute? Any refund or payout happens immediately.">Resolve</SubmitButton>
            </ActionForm>
          </Card>
        );
      })}
      {closed.length > 0 && (
        <Card title="Resolved">
          <ul className="divide-y divide-slate-200 text-sm">
            {closed.map((d) => (
              <li key={d.id} className="py-2">
                <strong>#{(d.jobs as { job_number: number } | null)?.job_number}</strong> · {formatDate(d.resolved_at)} · {d.resolution}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
