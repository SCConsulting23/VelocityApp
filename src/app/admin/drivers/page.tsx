import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { DRIVER_STATUS_LABELS } from "@/lib/constants";
import { DriverStatusBadge, Empty, PageHeader, formatDate } from "@/components/ui";

export const metadata = { title: "Drivers" };

export default async function AdminDrivers({ searchParams }: PageProps<"/admin/drivers">) {
  await requireRole("admin");
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "";
  let q = db().from("drivers").select("id, driver_number, status, home_city, province, licence_class, years_experience, stripe_payouts_enabled, created_at").order("created_at", { ascending: false }).limit(500);
  if (status) q = q.eq("status", status);
  const { data: drivers } = await q;
  const ids = (drivers ?? []).map((d) => d.id);
  const { data: profiles } = ids.length ? await db().from("profiles").select("id, full_name, phone, email").in("id", ids) : { data: [] };
  return (
    <div>
      <PageHeader title="Drivers" />
      <form className="mb-4 flex gap-2">
        <select name="status" defaultValue={status} className="input max-w-xs">
          <option value="">All</option>
          {Object.entries(DRIVER_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="btn-secondary">Filter</button>
      </form>
      {!drivers?.length ? <Empty>No drivers.</Empty> : (
        <div className="card overflow-x-auto p-0 sm:p-0">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="p-3">#</th><th className="p-3">Name</th><th className="p-3">Location</th><th className="p-3">Licence</th><th className="p-3">Payouts</th><th className="p-3">Joined</th><th className="p-3">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {drivers.map((d) => {
                const p = profiles?.find((x) => x.id === d.id);
                return (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="p-3">{d.driver_number}</td>
                    <td className="p-3"><Link href={`/admin/drivers/${d.id}`} className="font-semibold text-brand-600">{p?.full_name || p?.email}</Link><span className="block text-xs text-slate-500">{p?.phone}</span></td>
                    <td className="p-3">{d.home_city}, {d.province}</td>
                    <td className="p-3">{d.licence_class} {d.years_experience ? `· ${d.years_experience} yrs` : ""}</td>
                    <td className="p-3">{d.stripe_payouts_enabled ? "✓" : "—"}</td>
                    <td className="p-3 whitespace-nowrap">{formatDate(d.created_at)}</td>
                    <td className="p-3"><DriverStatusBadge status={d.status} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
