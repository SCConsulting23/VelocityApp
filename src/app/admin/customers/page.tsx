import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { COMPANY_TYPES } from "@/lib/constants";
import { Empty, PageHeader, formatDate } from "@/components/ui";

export const metadata = { title: "Customers" };

export default async function AdminCustomers() {
  await requireRole("admin");
  const { data: companies } = await db().from("companies").select("*, profiles(full_name, email, phone), jobs(count)").order("created_at", { ascending: false }).limit(500);
  return (
    <div>
      <PageHeader title="Customers" />
      {!companies?.length ? <Empty>No customers yet.</Empty> : (
        <div className="card overflow-x-auto p-0 sm:p-0">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="p-3">Company</th><th className="p-3">Type</th><th className="p-3">Contact</th><th className="p-3">Location</th><th className="p-3">Jobs</th><th className="p-3">Joined</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {companies.map((c) => {
                const p = c.profiles as { full_name: string; email: string; phone: string } | null;
                return (
                  <tr key={c.id}>
                    <td className="p-3 font-semibold">{c.name}</td>
                    <td className="p-3">{COMPANY_TYPES.find(([k]) => k === c.company_type)?.[1]}</td>
                    <td className="p-3">{p?.full_name}<span className="block text-xs text-slate-500">{p?.email} · {p?.phone}</span></td>
                    <td className="p-3">{c.city}, {c.province}</td>
                    <td className="p-3">{(c.jobs as { count: number }[])?.[0]?.count ?? 0}</td>
                    <td className="p-3 whitespace-nowrap">{formatDate(c.created_at)}</td>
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
