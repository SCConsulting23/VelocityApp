"use client";

import { useEffect, useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, TextArea } from "@/components/ui";
import { Uploader } from "@/components/uploader";
import { FUEL_LEVELS, INSPECTION_CHECKLIST } from "@/lib/constants";
import { submitInspection } from "@/app/driver/actions";

export function InspectionForm({ jobId, kind, folder }: { jobId: string; kind: "pickup" | "dropoff"; folder: string }) {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(
      (p) => setCoords({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => undefined,
      { enableHighAccuracy: false, timeout: 10000 },
    );
  }, []);

  return (
    <ActionForm action={submitInspection} className="space-y-6">
      <input type="hidden" name="job_id" value={jobId} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="latitude" value={coords?.lat ?? ""} />
      <input type="hidden" name="longitude" value={coords?.lng ?? ""} />

      <section className="card space-y-4">
        <h2 className="font-semibold text-brand-900">Safety checklist</h2>
        <p className="text-sm text-slate-600">Tick every item that is OK. Leave unticked anything that has a problem and describe it below.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {INSPECTION_CHECKLIST.map((item) => (
            <label key={item} className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm">
              <input type="checkbox" name={`check_${item}`} className="h-5 w-5" />
              {item}
            </label>
          ))}
        </div>
        <TextArea label="Damage or defects found" name="damage_notes" placeholder="Scratches, dents, warning lights… Leave blank if none." />
      </section>

      <section className="card space-y-4">
        <h2 className="font-semibold text-brand-900">Readings</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Odometer (km)" name="odometer_km" type="number" inputMode="numeric" min={0} required />
          <label className="block">
            <span className="label">Fuel level <span className="text-red-600">*</span></span>
            <select name="fuel_level" className="input" required defaultValue="">
              <option value="" disabled>Choose…</option>
              {FUEL_LEVELS.map((f) => <option key={f}>{f}</option>)}
            </select>
          </label>
        </div>
        <Uploader bucket="inspections" folder={`${folder}/odometer`} name="odometer_photo_path" label="Odometer photo" capture required />
      </section>

      <section className="card space-y-4">
        <h2 className="font-semibold text-brand-900">Walk-around photos</h2>
        <Uploader
          bucket="inspections"
          folder={`${folder}/photos`}
          name="photo_paths"
          label="Vehicle photos"
          multiple
          capture
          required
          hint="At least 4: front, back, driver side, passenger side. Add close-ups of any damage."
        />
      </section>

      <section className="card space-y-4">
        {kind === "dropoff" && <Field label="Received by (full name)" name="receiver_name" required />}
        <TextArea label="Other notes" name="notes" />
      </section>

      <SubmitButton variant="accent" className="w-full py-3 text-base">
        {kind === "pickup" ? "Submit pickup & start trip" : "Submit drop-off & finish trip"}
      </SubmitButton>
    </ActionForm>
  );
}
