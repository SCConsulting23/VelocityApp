import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { getSettings } from "@/lib/settings";
import { formatMoney } from "@/lib/fees";
import { PROVINCES, VEHICLE_TIERS } from "@/lib/constants";
import { Empty, Notice, PageHeader, formatDate } from "@/components/ui";

export const metadata = { title: "Find jobs" };

export default async function DriverJobs({ searchParams }: PageProps<"/driver/jobs">) {
  const user = await requireRole("driver");
  const sp = await searchParams;
  const { data: driver } = await db().from("drivers").select("status, province").eq("id", user.id).single();
  if (driver?.status !== "approved") {
    return (
      <div>
        <PageHeader title="Find jobs" />
        <Notice color="yellow">You can browse and bid on jobs once your driver account is approved.</Notice>
      </div>
    );
  }
  const province = typeof sp.province === "string" ? sp.province : driver.province;
  const settings = await getSettings();
  let q = db()
    .from("jobs")
    .select("id, job_number, pickup_city, pickup_province, dropoff_city, dropoff_province, pickup_date, distance_km, vehicle_tier, vehicle_make, vehicle_model, suggested_price_cents, reserve_price_cents, bidding_closes_at")
    .eq("status", "open")
    .gt("bidding_closes_at", new Date().toISOString())
    .order("pickup_date", { ascending: true })
    .limit(100);
  if (province && province !== "all") q = q.eq("pickup_province", province);
  const [{ data: jobs }, { data: myBids }] = await Promise.all([q, db().from("bids").select("job_id, amount_cents").eq("driver_id", user.id).eq("status", "active")]);

  return (
    <div>
      <PageHeader title="Open transfer jobs" subtitle="Bids are sealed. Other drivers never see your price." />
      <form className="mb-4 flex gap-2">
        <select name="province" defaultValue={province} className="input max-w-xs">
          <option value="all">All of Canada</option>
          {PROVINCES.map(([c, n]) => (
            <option key={c} value={c}>Pickup in {n}</option>
          ))}
        </select>
        <button className="btn-secondary">Filter</button>
      </form>
      {!jobs?.length ? (
        <Empty>No open jobs here right now. We&apos;ll text you when new ones are posted in your province.</Empty>
      ) : (
        <ul className="space-y-3">
          {jobs.map((j) => {
            const mine = myBids?.find((b) => b.job_id === j.id);
            return (
              <li key={j.id}>
                <Link href={`/driver/jobs/${j.id}`} className="card block hover:border-accent-500">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-slate-500">#{j.job_number} · Pickup {formatDate(j.pickup_date)} · {j.distance_km} km</p>
                      <p className="font-semibold text-brand-900">
                        {j.pickup_city}, {j.pickup_province} → {j.dropoff_city}, {j.dropoff_province}
                      </p>
                      <p className="text-sm text-slate-600">
                        {[j.vehicle_make, j.vehicle_model].filter(Boolean).join(" ") || "Vehicle"} · {VEHICLE_TIERS.find(([t]) => t === j.vehicle_tier)?.[1].split(" (")[0]}
                      </p>
                    </div>
                    <div className="text-right text-sm">
                      {settings.showSuggestedPriceToDrivers && j.suggested_price_cents > 0 && <p>Suggested {formatMoney(j.suggested_price_cents)}</p>}
                      {j.reserve_price_cents && <p className="text-xs text-slate-500">Max {formatMoney(j.reserve_price_cents)}</p>}
                      {mine ? <p className="font-semibold text-green-700">Your bid {formatMoney(mine.amount_cents)}</p> : <p className="text-xs text-slate-500">Closes {formatDate(j.bidding_closes_at, true)}</p>}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
