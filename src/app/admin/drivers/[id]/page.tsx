import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { signedUrls } from "@/lib/storage";
import { VEHICLE_TIERS } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Detail, DriverStatusBadge, JobStatusBadge, PageHeader, formatDate } from "@/components/ui";
import { resendDriverLink, saveDriverNotes, setDriverStatus } from "@/app/admin/actions";

export const metadata = { title: "Driver" };

export default async function AdminDriverPage({ params }: PageProps<"/admin/drivers/[id]">) {
  await requireRole("admin");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ data: d }, { data: p }, { data: jobs }] = await Promise.all([
    db().from("drivers").select("*").eq("id", id).maybeSingle(),
    db().from("profiles").select("*").eq("id", id).maybeSingle(),
    db().from("jobs").select("id, job_number, status, pickup_city, dropoff_city, pickup_date").eq("assigned_driver_id", id).order("pickup_date", { ascending: false }).limit(50),
  ]);
  if (!d || !p) notFound();
  const docs = await signedUrls("driver-docs", [d.licence_front_path, d.licence_back_path, d.abstract_path]);
  const statusButton = (status: string, label: string, variant: "accent" | "secondary" | "danger") => (
    <ActionForm action={setDriverStatus} className="">
      <input type="hidden" name="driver_id" value={d.id} />
      <input type="hidden" name="status" value={status} />
      <SubmitButton variant={variant}>{label}</SubmitButton>
    </ActionForm>
  );
  return (
    <div className="space-y-6">
      <PageHeader title={p.full_name || p.email} subtitle={`Driver #${d.driver_number} · ${p.email} · ${p.phone}`} action={<DriverStatusBadge status={d.status} />} />
      <Card title="Decision">
        <div className="flex flex-wrap gap-3">
          {d.status !== "approved" && statusButton("approved", "Approve", "accent")}
          {d.status === "pending_review" && statusButton("rejected", "Reject", "danger")}
          {d.status === "approved" && statusButton("suspended", "Suspend", "danger")}
          {["suspended", "rejected"].includes(d.status) && statusButton("pending_review", "Move back to review", "secondary")}
        </div>
        {d.status === "pending_registration" && (
          <ActionForm action={resendDriverLink} className="mt-4">
            <input type="hidden" name="driver_id" value={d.id} />
            <p className="text-sm text-slate-600">This driver hasn&apos;t finished registration. {d.registration_email_sent_at && `Last link sent ${formatDate(d.registration_email_sent_at, true)}.`}</p>
            <SubmitButton variant="secondary">Send a new registration link</SubmitButton>
          </ActionForm>
        )}
      </Card>
      <Card title="Registration">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Detail label="Address">{[d.address, d.home_city, d.province, d.postal_code].filter(Boolean).join(", ")}</Detail>
          <Detail label="Date of birth">{formatDate(d.date_of_birth)}</Detail>
          <Detail label="Licence">{d.licence_class} · {d.licence_number} ({d.licence_province})</Detail>
          <Detail label="Licence expiry">{formatDate(d.licence_expiry)}</Detail>
          <Detail label="Experience">{d.years_experience} years</Detail>
          <Detail label="Air brakes">{d.has_air_brake_endorsement ? "Yes" : "No"}</Detail>
          <Detail label="Vehicle classes">{(d.vehicle_tiers ?? []).map((t: number) => VEHICLE_TIERS.find(([x]) => x === t)?.[1].split(" (")[0]).join(", ")}</Detail>
          <Detail label="Long distance">{d.willing_long_distance ? "Yes" : "No"}</Detail>
          <Detail label="Emergency contact">{d.emergency_contact_name} {d.emergency_contact_phone}</Detail>
          <Detail label="Submitted">{formatDate(d.registration_submitted_at, true)}</Detail>
          <Detail label="Stripe payouts">{d.stripe_payouts_enabled ? "Enabled" : d.stripe_account_id ? "Started, not finished" : "Not set up"}</Detail>
          <Detail label="Texts">{p.sms_opt_in ? "Opted in" : "Opted out"}</Detail>
        </dl>
        <div className="mt-4 flex flex-wrap gap-3 text-sm">
          {d.licence_front_path && docs[d.licence_front_path] && <a href={docs[d.licence_front_path]} target="_blank" rel="noreferrer" className="btn-secondary">Licence front</a>}
          {d.licence_back_path && docs[d.licence_back_path] && <a href={docs[d.licence_back_path]} target="_blank" rel="noreferrer" className="btn-secondary">Licence back</a>}
          {d.abstract_path && docs[d.abstract_path] && <a href={docs[d.abstract_path]} target="_blank" rel="noreferrer" className="btn-secondary">Driver abstract</a>}
        </div>
      </Card>
      <Card title="Admin notes (private)">
        <ActionForm action={saveDriverNotes}>
          <input type="hidden" name="driver_id" value={d.id} />
          <textarea name="admin_notes" defaultValue={d.admin_notes} rows={3} className="input" />
          <SubmitButton variant="secondary">Save notes</SubmitButton>
        </ActionForm>
      </Card>
      <Card title="Jobs">
        <ul className="divide-y divide-slate-200 text-sm">
          {(jobs ?? []).map((j) => (
            <li key={j.id} className="flex justify-between py-2">
              <Link href={`/admin/jobs/${j.id}`} className="text-brand-600">#{j.job_number} {j.pickup_city} → {j.dropoff_city} · {formatDate(j.pickup_date)}</Link>
              <JobStatusBadge status={j.status} />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
