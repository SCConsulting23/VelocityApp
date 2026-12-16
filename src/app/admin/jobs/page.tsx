import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { JOB_STATUS_LABELS } from "@/lib/constants";
import { Empty, JobStatusBadge, PageHeader, formatDate } from "@/components/ui";

export const metadata = { title: "Jobs" };

export default async function AdminJobs({ searchParams }: PageProps<"/admin/jobs">) {
  await requireRole("admin");
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "";
  const search = typeof sp.q === "string" ? sp.q.trim() : "";
  let q = db()
    .from("jobs")
    .select("id, job_number, status, pickup_city, pickup_province, dropoff_city, dropoff_province, pickup_date, vin, unit_number, companies(name)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (status) q = q.eq("status", status);
  if (search) {
    const safe = search.replace(/[,()%]/g, "");
    q = /^\d+$/.test(safe) ? q.or(`job_number.eq.${safe},vin.ilike.%${safe}%,unit_number.ilike.%${safe}%`) : q.or(`vin.ilike.%${safe}%,unit_number.ilike.%${safe}%,pickup_city.ilike.%${safe}%,dropoff_city.ilike.%${safe}%`);
  }
  const { data: jobs } = await q;
  return (
    <div>
      <PageHeader title="Jobs" />
      <form className="mb-4 flex flex-col gap-2 sm:flex-row">
        <input name="q" defaultValue={search} placeholder="Job #, VIN, unit or city" className="input sm:max-w-xs" />
        <select name="status" defaultValue={status} className="input sm:max-w-xs">
          <option value="">All statuses</option>
          {Object.entries(JOB_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="btn-secondary">Filter</button>
      </form>
      {!jobs?.length ? <Empty>No jobs match.</Empty> : (
        <div className="card overflow-x-auto p-0 sm:p-0">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="p-3">Job</th><th className="p-3">Customer</th><th className="p-3">Route</th><th className="p-3">Pickup</th><th className="p-3">Vehicle</th><th className="p-3">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {jobs.map((j) => (
                <tr key={j.id} className="hover:bg-slate-50">
                  <td className="p-3 font-semibold"><Link href={`/admin/jobs/${j.id}`} className="text-brand-600">#{j.job_number}</Link></td>
                  <td className="p-3">{(j.companies as unknown as { name: string } | null)?.name}</td>
                  <td className="p-3">{j.pickup_city}, {j.pickup_province} → {j.dropoff_city}, {j.dropoff_province}</td>
                  <td className="p-3 whitespace-nowrap">{formatDate(j.pickup_date)}</td>
                  <td className="p-3">{j.vin || j.unit_number}</td>
                  <td className="p-3"><JobStatusBadge status={j.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
