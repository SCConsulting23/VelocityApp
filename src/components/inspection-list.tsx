/* eslint-disable @next/next/no-img-element */
import { Card, Detail, Empty, formatDate } from "@/components/ui";
import type { InspectionView } from "@/lib/jobs";

export function InspectionList({ inspections }: { inspections: InspectionView[] }) {
  if (!inspections.length) return <Card title="Inspections"><Empty>No inspections yet. The driver completes one at pickup and one at drop-off.</Empty></Card>;
  return (
    <div className="space-y-4">
      {inspections.map((i) => {
        const failed = Object.entries((i.checklist ?? {}) as Record<string, boolean>).filter(([, ok]) => !ok).map(([k]) => k);
        return (
          <Card key={i.id} title={i.kind === "pickup" ? "Pickup inspection" : "Drop-off inspection"}>
            <dl className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Detail label="Completed">{formatDate(i.created_at, true)}</Detail>
              <Detail label="Odometer">{i.odometer_km != null ? `${i.odometer_km.toLocaleString()} km` : "—"}</Detail>
              <Detail label="Fuel">{i.fuel_level}</Detail>
              {i.kind === "dropoff" && <Detail label="Received by">{i.receiver_name}</Detail>}
            </dl>
            <p className="mb-2 text-sm">
              {failed.length ? (
                <span className="text-red-700">Checklist issues: {failed.join(", ")}</span>
              ) : (
                <span className="text-green-700">All checklist items passed.</span>
              )}
            </p>
            {i.damage_notes && <p className="mb-2 text-sm"><strong>Damage noted:</strong> {i.damage_notes}</p>}
            {i.notes && <p className="mb-2 text-sm"><strong>Notes:</strong> {i.notes}</p>}
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {[...(i.odometerUrl ? [i.odometerUrl] : []), ...i.photoUrls].map((u: string) => (
                <a key={u} href={u} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded-lg bg-slate-100">
                  <img src={u} alt="Inspection photo" className="h-full w-full object-cover" />
                </a>
              ))}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
