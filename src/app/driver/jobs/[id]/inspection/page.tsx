import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getJob } from "@/lib/jobs";
import { PageHeader } from "@/components/ui";
import { InspectionForm } from "./inspection-form";

export const metadata = { title: "Inspection" };

export default async function InspectionPage({ params, searchParams }: PageProps<"/driver/jobs/[id]/inspection">) {
  const user = await requireRole("driver");
  const { id } = await params;
  const sp = await searchParams;
  const job = await getJob(id);
  if (!job || job.assigned_driver_id !== user.id) notFound();
  const kind = sp.kind === "dropoff" ? "dropoff" : "pickup";
  if ((kind === "pickup" && job.status !== "assigned") || (kind === "dropoff" && job.status !== "in_transit")) redirect(`/driver/jobs/${job.id}`);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={kind === "pickup" ? "Pickup inspection" : "Drop-off inspection"}
        subtitle={`Job #${job.job_number} · ${job.vin ? `VIN ${job.vin}` : `Unit ${job.unit_number}`}`}
      />
      <InspectionForm jobId={job.id} kind={kind} folder={`${user.id}/${job.id}/${kind}`} />
    </div>
  );
}
