"use client";

import { useState, useTransition } from "react";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, SelectField, TextArea } from "@/components/ui";
import { LICENCE_CLASSES, PROVINCES, VEHICLE_TIERS } from "@/lib/constants";
import { calculateQuote, type PricingVariables, type VehicleTier } from "@/lib/pricing";
import { createJob, lookupDistance } from "@/app/customer/actions";

const money = (n: number) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(n);

export function JobForm({
  pricing,
  showSuggested,
  reserveMultiplier,
  defaultBiddingHours,
  defaultProvince,
}: {
  pricing: PricingVariables;
  showSuggested: boolean;
  reserveMultiplier: number;
  defaultBiddingHours: number;
  defaultProvince: string;
}) {
  const [km, setKm] = useState("");
  const [tier, setTier] = useState<VehicleTier>(3);
  const [distanceMsg, setDistanceMsg] = useState("");
  const [pending, startTransition] = useTransition();
  const quote = Number(km) > 0 ? calculateQuote({ distanceKm: Number(km), tier }, pricing) : null;

  function findDistance(form: HTMLFormElement | null) {
    if (!form) return;
    const f = new FormData(form);
    const from = `${f.get("pickup_address")}, ${f.get("pickup_city")}, ${f.get("pickup_province")}`;
    const to = `${f.get("dropoff_address")}, ${f.get("dropoff_city")}, ${f.get("dropoff_province")}`;
    setDistanceMsg("");
    startTransition(async () => {
      const r = await lookupDistance(from, to);
      if (r.km) setKm(String(r.km));
      else setDistanceMsg(r.error ?? "");
    });
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <ActionForm action={createJob} className="space-y-6">
      <section className="card space-y-4">
        <h2 className="text-lg font-semibold text-brand-900">Pickup</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Street address" name="pickup_address" required className="sm:col-span-2" placeholder="715 Milner Ave" />
          <Field label="City" name="pickup_city" required />
          <SelectField label="Province" name="pickup_province" options={PROVINCES} defaultValue={defaultProvince} required />
          <Field label="Postal code" name="pickup_postal_code" />
          <Field label="Pickup date" name="pickup_date" type="date" required min={today} defaultValue={today} />
          <Field label="Time window" name="pickup_time_window" placeholder="e.g. 8am–12pm" />
          <Field label="Site contact name" name="pickup_contact_name" />
          <Field label="Site contact phone" name="pickup_contact_phone" type="tel" />
        </div>
      </section>

      <section className="card space-y-4">
        <h2 className="text-lg font-semibold text-brand-900">Drop-off</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Street address" name="dropoff_address" required className="sm:col-span-2" />
          <Field label="City" name="dropoff_city" required />
          <SelectField label="Province" name="dropoff_province" options={PROVINCES} defaultValue={defaultProvince} required />
          <Field label="Postal code" name="dropoff_postal_code" />
          <Field label="Deliver by (optional)" name="deliver_by" type="date" min={today} />
          <Field label="Receiver name" name="dropoff_contact_name" />
          <Field label="Receiver phone" name="dropoff_contact_phone" type="tel" />
        </div>
      </section>

      <section className="card space-y-4">
        <h2 className="text-lg font-semibold text-brand-900">Vehicle</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="VIN" name="vin" placeholder="Full VIN or last digits" />
          <Field label="Unit number" name="unit_number" />
          <Field label="Plate" name="plate" />
          <Field label="Year" name="vehicle_year" type="number" min={1950} max={2100} inputMode="numeric" />
          <Field label="Make" name="vehicle_make" placeholder="Freightliner" />
          <Field label="Model" name="vehicle_model" placeholder="M2 106" />
          <label className="block sm:col-span-2">
            <span className="label">Vehicle class <span className="text-red-600">*</span></span>
            <select className="input" name="vehicle_tier" value={tier} onChange={(e) => setTier(Number(e.target.value) as VehicleTier)}>
              {VEHICLE_TIERS.map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </label>
          <SelectField label="Licence class needed" name="required_licence_class" options={[["", "Any / not sure"], ...LICENCE_CLASSES.map((c) => [c, c] as const)]} />
          <Field label="PO number" name="po_number" />
        </div>
        <TextArea label="Notes for the driver" name="notes" placeholder="Keys location, site instructions, gate codes…" />
      </section>

      <section className="card space-y-4">
        <h2 className="text-lg font-semibold text-brand-900">Distance and price</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className="label">Driving distance (km) <span className="text-red-600">*</span></span>
            <div className="flex gap-2">
              <input className="input" name="distance_km" type="number" step="0.1" min="1" required value={km} onChange={(e) => setKm(e.target.value)} inputMode="decimal" />
              <button type="button" className="btn-secondary shrink-0" disabled={pending} onClick={(e) => findDistance(e.currentTarget.form)}>
                {pending ? "…" : "Calculate"}
              </button>
            </div>
            {distanceMsg && <p className="mt-1 text-xs text-amber-700">{distanceMsg}</p>}
          </div>
          <Field
            label="Maximum you'll pay (optional)"
            name="reserve_price"
            inputMode="decimal"
            placeholder={quote ? String(Math.round(quote.suggestedPrice * reserveMultiplier)) : "$"}
            hint="Drivers can't bid above this. Leave blank for no limit."
          />
          <Field label="Accept bids for (hours)" name="bidding_hours" type="number" min={1} max={336} defaultValue={defaultBiddingHours} />
        </div>
        {quote && showSuggested && (
          <div className="rounded-lg bg-brand-50 p-4">
            <p className="text-sm text-slate-700">Suggested price</p>
            <p className="text-3xl font-bold text-brand-900">{money(quote.suggestedPrice)}</p>
            <p className="mt-1 text-xs text-slate-600">
              Based on Velocity&apos;s pricing for a {quote.drivingHours} hour drive
              {quote.nights > 0 && `, ${quote.nights} night${quote.nights > 1 ? "s" : ""} away`}, fuel included. Drivers bid their own price; this is a guide.
            </p>
          </div>
        )}
      </section>

      <SubmitButton variant="accent" className="w-full py-3 text-base sm:w-auto">Post job for bids</SubmitButton>
    </ActionForm>
  );
}
