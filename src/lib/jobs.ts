import "server-only";
import { db } from "@/lib/supabase/admin";
import { signedUrls } from "@/lib/storage";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Job = Record<string, any> & {
  id: string;
  job_number: number;
  status: string;
  customer_id: string;
  company_id: string;
  assigned_driver_id: string | null;
  accepted_bid_id: string | null;
  suggested_price_cents: number;
  reserve_price_cents: number | null;
  bidding_closes_at: string;
};

export async function getJob(id: string): Promise<Job | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await db().from("jobs").select("*, companies(name, company_type, phone)").eq("id", id).maybeSingle();
  return (data as Job) ?? null;
}

export type BidWithDriver = {
  id: string;
  amount_cents: number;
  message: string;
  available_date: string | null;
  status: string;
  created_at: string;
  driver_id: string;
  driver: { name: string; years: number; completed: number; province: string; city: string };
};

/** Bids for a job, with a short public summary of each driver (first name + last initial). */
export async function getBidsWithDrivers(jobId: string): Promise<BidWithDriver[]> {
  const { data: bids } = await db()
    .from("bids")
    .select("id, amount_cents, message, available_date, status, created_at, driver_id")
    .eq("job_id", jobId)
    .neq("status", "withdrawn")
    .order("amount_cents", { ascending: true });
  if (!bids?.length) return [];
  const ids = bids.map((b: any) => b.driver_id);
  const [{ data: profiles }, { data: drivers }, { data: done }] = await Promise.all([
    db().from("profiles").select("id, full_name").in("id", ids),
    db().from("drivers").select("id, years_experience, province, home_city").in("id", ids),
    db().from("jobs").select("assigned_driver_id").eq("status", "completed").in("assigned_driver_id", ids),
  ]);
  return bids.map((b: any) => {
    const p = profiles?.find((x: any) => x.id === b.driver_id);
    const d = drivers?.find((x: any) => x.id === b.driver_id);
    return {
      ...b,
      driver: {
        name: shortName(p?.full_name ?? "Driver"),
        years: d?.years_experience ?? 0,
        province: d?.province ?? "",
        city: d?.home_city ?? "",
        completed: done?.filter((j: any) => j.assigned_driver_id === b.driver_id).length ?? 0,
      },
    };
  });
}

export function shortName(full: string) {
  const parts = full.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0] || "Driver";
}

export type InspectionView = Record<string, any> & { kind: string; photoUrls: string[]; odometerUrl: string | null };

export async function getInspections(jobId: string): Promise<InspectionView[]> {
  const { data } = await db().from("inspections").select("*").eq("job_id", jobId).order("created_at");
  if (!data?.length) return [];
  const all = data.flatMap((i: any) => [...(i.photo_paths ?? []), i.odometer_photo_path]);
  const urls = await signedUrls("inspections", all);
  return data.map((i: any) => ({
    ...i,
    photoUrls: (i.photo_paths ?? []).map((p: string) => urls[p]).filter(Boolean),
    odometerUrl: i.odometer_photo_path ? urls[i.odometer_photo_path] ?? null : null,
  }));
}

export async function getPayment(jobId: string) {
  const { data } = await db().from("payments").select("*").eq("job_id", jobId).maybeSingle();
  return data as Record<string, any> | null;
}

export async function getDisputes(jobId: string) {
  const { data } = await db().from("disputes").select("*").eq("job_id", jobId).order("created_at", { ascending: false });
  return (data ?? []) as Record<string, any>[];
}

export function biddingOpen(job: Job) {
  return job.status === "open" && new Date(job.bidding_closes_at).getTime() > Date.now();
}
