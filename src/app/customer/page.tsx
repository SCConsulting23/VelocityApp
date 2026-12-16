import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { Empty, JobStatusBadge, PageHeader, formatDate } from "@/components/ui";

export const metadata = { title: "My jobs" };

export default async function CustomerHome() {
  const user = await requireRole("customer");
  const { data: jobs } = await db()
    .from("jobs")
    .select("id, job_number, status, pickup_city, pickup_province, dropoff_city, dropoff_province, pickup_date, vin, unit_number, bidding_closes_at, bids(count)")
    .eq("customer_id", user.id)
    .order("created_at", { ascending: false })
    .limit(200);
  return (
    <div>
      <PageHeader
        title={`Hi ${user.fullName.split(" ")[0] || "there"}`}
        subtitle="Your transfer jobs"
        action={<Link href="/customer/jobs/new" className="btn-accent">+ Post a job</Link>}
      />
      {!jobs?.length ? (
        <Empty>
          No jobs yet. <Link href="/customer/jobs/new" className="text-brand-600 underline">Post your first transfer</Link>.
        </Empty>
      ) : (
        <ul className="space-y-3">
          {jobs.map((j) => (
            <li key={j.id}>
              <Link href={`/customer/jobs/${j.id}`} className="card flex flex-col gap-2 hover:border-brand-600 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs text-slate-500">#{j.job_number} · Pickup {formatDate(j.pickup_date)}</p>
                  <p className="font-semibold text-brand-900">
                    {j.pickup_city}, {j.pickup_province} → {j.dropoff_city}, {j.dropoff_province}
                  </p>
                  <p className="text-xs text-slate-500">{j.vin ? `VIN ${j.vin}` : `Unit ${j.unit_number}`}</p>
                </div>
                <div className="flex items-center gap-3">
                  {j.status === "open" && <span className="text-sm text-slate-600">{(j.bids as { count: number }[])?.[0]?.count ?? 0} bids</span>}
                  <JobStatusBadge status={j.status} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
