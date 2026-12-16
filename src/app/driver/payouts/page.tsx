import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { features } from "@/lib/env";
import { stripe } from "@/lib/stripe";
import { formatMoney } from "@/lib/fees";
import { Card, Empty, Notice, PageHeader, formatDate } from "@/components/ui";

export const metadata = { title: "Payouts" };

export default async function PayoutsPage() {
  const user = await requireRole("driver");
  const { data: driver } = await db().from("drivers").select("status, stripe_account_id, stripe_payouts_enabled").eq("id", user.id).single();

  // When the driver comes back from Stripe, refresh their status straight away.
  let enabled = Boolean(driver?.stripe_payouts_enabled);
  if (features.stripe && driver?.stripe_account_id && !enabled) {
    try {
      const acct = await stripe().accounts.retrieve(driver.stripe_account_id);
      if (acct.payouts_enabled) await db().from("drivers").update({ stripe_payouts_enabled: true }).eq("id", user.id);
      enabled = Boolean(acct.payouts_enabled);
    } catch (e) {
      console.error(e);
    }
  }

  const { data: paid } = await db()
    .from("jobs")
    .select("id, job_number, completed_at, pickup_city, dropoff_city, payments(driver_payout_cents, status)")
    .eq("assigned_driver_id", user.id)
    .eq("status", "completed")
    .order("completed_at", { ascending: false })
    .limit(50);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Payouts" subtitle="Velocity pays you through Stripe, straight to your bank account." />
      {!features.stripe && <Notice color="yellow">Payouts aren&apos;t switched on yet. Please check back soon.</Notice>}
      {driver?.status !== "approved" && <Notice color="yellow">You can set up payouts once your account is approved.</Notice>}
      {driver?.status === "approved" && features.stripe && (
        <Card title="Bank account">
          {enabled ? (
            <>
              <p className="mb-4 text-sm text-green-800">✓ Payouts are set up. You can bid on jobs.</p>
              <a href="/api/stripe/connect?dashboard=1" className="btn-secondary">Open my Stripe payouts dashboard</a>
            </>
          ) : (
            <>
              <p className="mb-4 text-sm text-slate-600">
                Stripe will ask for your name, date of birth, SIN (for tax reporting) and bank account. Velocity never sees your banking details.
              </p>
              <a href="/api/stripe/connect" className="btn-accent">{driver?.stripe_account_id ? "Continue payout setup" : "Set up payouts with Stripe"}</a>
            </>
          )}
        </Card>
      )}
      <Card title="Completed jobs">
        {!paid?.length ? <Empty>No completed jobs yet.</Empty> : (
          <ul className="divide-y divide-slate-200 text-sm">
            {paid.map((j) => {
              const p = (j.payments as unknown as { driver_payout_cents: number; status: string }[] | { driver_payout_cents: number; status: string } | null);
              const pay = Array.isArray(p) ? p[0] : p;
              return (
                <li key={j.id} className="flex justify-between py-2">
                  <span>#{j.job_number} {j.pickup_city} → {j.dropoff_city} · {formatDate(j.completed_at)}</span>
                  <span className="font-semibold">{formatMoney(pay?.driver_payout_cents)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
