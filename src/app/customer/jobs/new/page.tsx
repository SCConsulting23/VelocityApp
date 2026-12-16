import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { db } from "@/lib/supabase/admin";
import { Notice, PageHeader } from "@/components/ui";
import { JobForm } from "./job-form";

export const metadata = { title: "Post a job" };

export default async function NewJobPage() {
  const user = await requireRole("customer");
  const [settings, { data: company }] = await Promise.all([
    getSettings(),
    db().from("companies").select("province").eq("owner_id", user.id).maybeSingle(),
  ]);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Post a transfer job" subtitle="Approved drivers will send sealed bids. You choose who gets the job." />
      {!company && (
        <Notice color="yellow">
          Please <Link href="/customer/company" className="underline">add your company details</Link> before posting a job.
        </Notice>
      )}
      <JobForm
        pricing={settings.pricing}
        showSuggested={settings.showSuggestedPriceToCustomers}
        reserveMultiplier={settings.reservePriceMultiplier}
        defaultBiddingHours={settings.defaultBiddingHours}
        defaultProvince={company?.province ?? "ON"}
      />
    </div>
  );
}
