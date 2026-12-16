import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { features } from "@/lib/env";
import { formatMoney } from "@/lib/fees";
import { Card, JobStatusBadge, Notice, PageHeader, formatDate } from "@/components/ui";

export const metadata = { title: "Admin" };

async function count(table: string, filter: (q: any) => any) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const { count: c } = await filter(db().from(table).select("id", { count: "exact", head: true }));
  return c ?? 0;
}

export default async function AdminHome() {
  await requireRole("admin");
  const [openJobs, toConfirm, disputes, pendingDrivers, activeJobs, { data: recent }, { data: fees }] = await Promise.all([
    count("jobs", (q) => q.eq("status", "open")),
    count("jobs", (q) => q.eq("status", "delivered")),
    count("disputes", (q) => q.eq("status", "open")),
    count("drivers", (q) => q.eq("status", "pending_review")),
    count("jobs", (q) => q.in("status", ["assigned", "in_transit"])),
    db().from("jobs").select("id, job_number, status, pickup_city, dropoff_city, created_at, companies(name)").order("created_at", { ascending: false }).limit(10),
    db().from("payments").select("platform_fee_cents").eq("status", "released"),
  ]);
  const earned = (fees ?? []).reduce((s: number, p: { platform_fee_cents: number }) => s + p.platform_fee_cents, 0);
  const tiles = [
    ["Waiting for delivery confirmation", toConfirm, "/admin/jobs?status=delivered"],
    ["Open disputes", disputes, "/admin/disputes"],
    ["Drivers to review", pendingDrivers, "/admin/drivers?status=pending_review"],
    ["Open for bids", openJobs, "/admin/jobs?status=open"],
    ["On the road", activeJobs, "/admin/jobs?status=in_transit"],
  ] as const;
  return (
    <div className="space-y-6">
      <PageHeader title="Admin overview" subtitle={`Platform fees earned (released jobs): ${formatMoney(earned)}`} />
      {(!features.stripe || !features.sms || !features.email) && (
        <Notice color="yellow">
          Not connected yet: {[!features.stripe && "Stripe (payments)", !features.sms && "Twilio (texts)", !features.email && "Resend (emails)"].filter(Boolean).join(", ")}. See the README to add the keys.
        </Notice>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {tiles.map(([label, n, href]) => (
          <Link key={label} href={href} className="card hover:border-brand-600">
            <p className="text-3xl font-bold text-brand-900">{n}</p>
            <p className="text-xs text-slate-600">{label}</p>
          </Link>
        ))}
      </div>
      <Card title="Latest jobs" action={<Link href="/admin/jobs" className="text-sm text-brand-600">All jobs →</Link>}>
        <ul className="divide-y divide-slate-200">
          {(recent ?? []).map((j) => (
            <li key={j.id}>
              <Link href={`/admin/jobs/${j.id}`} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span>
                  <strong>#{j.job_number}</strong> {(j.companies as unknown as { name: string } | null)?.name} · {j.pickup_city} → {j.dropoff_city}
                  <span className="block text-xs text-slate-500">{formatDate(j.created_at, true)}</span>
                </span>
                <JobStatusBadge status={j.status} />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
