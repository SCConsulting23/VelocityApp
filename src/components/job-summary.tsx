/* eslint-disable @typescript-eslint/no-explicit-any */
import { Card, Detail, formatDate } from "@/components/ui";
import { VEHICLE_TIERS } from "@/lib/constants";

export function JobSummary({ job, showContacts }: { job: Record<string, any>; showContacts: boolean }) {
  const tier = VEHICLE_TIERS.find(([t]) => t === job.vehicle_tier)?.[1] ?? `Tier ${job.vehicle_tier}`;
  const vehicle = [job.vehicle_year, job.vehicle_make, job.vehicle_model].filter(Boolean).join(" ");
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card title="Pickup">
        <dl className="grid gap-3">
          <Detail label="Address">
            {job.pickup_address}, {job.pickup_city}, {job.pickup_province} {showContacts ? job.pickup_postal_code : ""}
          </Detail>
          <Detail label="Date">
            {formatDate(job.pickup_date)} {job.pickup_time_window && `· ${job.pickup_time_window}`}
          </Detail>
          {showContacts && (
            <Detail label="Contact">
              {job.pickup_contact_name} {job.pickup_contact_phone && <a className="text-brand-600 underline" href={`tel:${job.pickup_contact_phone}`}>{job.pickup_contact_phone}</a>}
            </Detail>
          )}
        </dl>
      </Card>
      <Card title="Drop-off">
        <dl className="grid gap-3">
          <Detail label="Address">
            {job.dropoff_address}, {job.dropoff_city}, {job.dropoff_province} {showContacts ? job.dropoff_postal_code : ""}
          </Detail>
          <Detail label="Deliver by">{formatDate(job.deliver_by)}</Detail>
          {showContacts && (
            <Detail label="Contact">
              {job.dropoff_contact_name} {job.dropoff_contact_phone && <a className="text-brand-600 underline" href={`tel:${job.dropoff_contact_phone}`}>{job.dropoff_contact_phone}</a>}
            </Detail>
          )}
        </dl>
      </Card>
      <Card title="Vehicle" className="md:col-span-2">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Detail label="Vehicle">{vehicle}</Detail>
          <Detail label="Class">{tier}</Detail>
          <Detail label="VIN">{showContacts ? job.vin : job.vin ? `…${String(job.vin).slice(-4)}` : ""}</Detail>
          <Detail label="Unit #">{job.unit_number}</Detail>
          <Detail label="Plate">{showContacts ? job.plate : ""}</Detail>
          <Detail label="Licence needed">{job.required_licence_class}</Detail>
          <Detail label="Distance">{job.distance_km} km</Detail>
          <Detail label="PO number">{showContacts ? job.po_number : ""}</Detail>
        </dl>
        {job.notes && (
          <div className="mt-4">
            <Detail label="Notes">
              <span className="whitespace-pre-line">{job.notes}</span>
            </Detail>
          </div>
        )}
      </Card>
    </div>
  );
}
