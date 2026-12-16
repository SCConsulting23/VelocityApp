import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { formatMoney } from "@/lib/fees";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, DriverStatusBadge, Empty, JobStatusBadge, Notice, PageHeader, formatDate } from "@/components/ui";
import { resendRegistrationLink } from "@/app/driver/actions";

export const metadata = { title: "Driver dashboard" };

export default async function DriverHome({ searchParams }: PageProps<"/driver">) {
  const user = await requireRole("driver");
  const sp = await searchParams;
  const { data: driver } = await db().from("drivers").select("*").eq("id", user.id).single();
  const [{ data: myJobs }, { data: myBids }] = await Promise.all([
    db()
      .from("jobs")
      .select("id, job_number, status, pickup_city, dropoff_city, pickup_date")
      .eq("assigned_driver_id", user.id)
      .order("pickup_date", { ascending: false })
      .limit(50),
    db()
      .from("bids")
      .select("id, amount_cents, status, job_id, jobs(job_number, pickup_city, dropoff_city, pickup_date, status)")
      .eq("driver_id", user.id)
      .in("status", ["active", "rejected"])
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  const active = (myJobs ?? []).filter((j) => ["assigned", "in_transit"].includes(j.status));
  const past = (myJobs ?? []).filter((j) => !["assigned", "in_transit"].includes(j.status));

  return (
    <div className="space-y-6">
      <PageHeader title={`Hi ${user.fullName.split(" ")[0] || "driver"}`} subtitle={`Driver #${driver?.driver_number ?? ""}`} action={driver && <DriverStatusBadge status={driver.status} />} />
      {sp.registered && <Notice color="green">Registration received! We&apos;ll review it and text you once you&apos;re approved.</Notice>}

      {driver?.status === "pending_registration" && (
        <Card title="Finish your registration">
          <p className="mb-4 text-sm text-slate-600">
            We emailed a registration link to <strong>{user.email}</strong>. Open it on this device to upload your licence and driver&apos;s abstract.
          </p>
          <ActionForm action={resendRegistrationLink}>
            <SubmitButton variant="secondary">Email me a new link</SubmitButton>
          </ActionForm>
        </Card>
      )}
      {driver?.status === "pending_review" && <Notice color="yellow">Your registration is being reviewed. This usually takes 1–2 business days.</Notice>}
      {(driver?.status === "rejected" || driver?.status === "suspended") && <Notice color="red">Your account can&apos;t bid right now. Please contact Velocity.</Notice>}
      {driver?.status === "approved" && !driver.stripe_payouts_enabled && (
        <Notice color="yellow">
          One more step: <Link href="/driver/payouts" className="font-semibold underline">set up payouts</Link> so you can bid and get paid.
        </Notice>
      )}
      {driver?.status === "approved" && driver.stripe_payouts_enabled && (
        <Link href="/driver/jobs" className="btn-accent w-full py-3 text-base sm:w-auto">Find jobs to bid on</Link>
      )}

      <Card title="Current jobs">
        {!active.length ? <Empty>No active jobs.</Empty> : (
          <ul className="divide-y divide-slate-200">
            {active.map((j) => (
              <li key={j.id}>
                <Link href={`/driver/jobs/${j.id}`} className="flex items-center justify-between py-3">
                  <span>
                    <span className="font-semibold">#{j.job_number}</span> {j.pickup_city} → {j.dropoff_city}
                    <span className="block text-xs text-slate-500">Pickup {formatDate(j.pickup_date)}</span>
                  </span>
                  <JobStatusBadge status={j.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="My bids">
        {!myBids?.length ? <Empty>You haven&apos;t bid on anything yet.</Empty> : (
          <ul className="divide-y divide-slate-200">
            {myBids.map((b) => {
              const j = b.jobs as unknown as { job_number: number; pickup_city: string; dropoff_city: string; pickup_date: string; status: string } | null;
              return (
                <li key={b.id}>
                  <Link href={`/driver/jobs/${b.job_id}`} className="flex items-center justify-between py-3">
                    <span>
                      <span className="font-semibold">#{j?.job_number}</span> {j?.pickup_city} → {j?.dropoff_city}
                      <span className="block text-xs text-slate-500">Your bid {formatMoney(b.amount_cents)}</span>
                    </span>
                    <span className="text-xs text-slate-600">{b.status === "rejected" ? "Not selected" : j?.status === "open" ? "Waiting" : "Closed"}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {past.length > 0 && (
        <Card title="Past jobs">
          <ul className="divide-y divide-slate-200 text-sm">
            {past.map((j) => (
              <li key={j.id} className="flex items-center justify-between py-2">
                <Link href={`/driver/jobs/${j.id}`}>#{j.job_number} {j.pickup_city} → {j.dropoff_city}</Link>
                <JobStatusBadge status={j.status} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
