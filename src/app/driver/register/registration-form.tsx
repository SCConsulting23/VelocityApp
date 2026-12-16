"use client";

import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, SelectField } from "@/components/ui";
import { Uploader } from "@/components/uploader";
import { LICENCE_CLASSES, PROVINCES, VEHICLE_TIERS } from "@/lib/constants";
import { submitRegistration } from "@/app/driver/actions";

export function RegistrationForm({ token, userId, defaults }: { token: string; userId: string; defaults: { city: string; province: string } }) {
  return (
    <ActionForm action={submitRegistration} className="space-y-6">
      <input type="hidden" name="token" value={token} />
      <section className="card space-y-4">
        <h2 className="font-semibold text-brand-900">About you</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Street address" name="address" required className="sm:col-span-2" />
          <Field label="City" name="home_city" required defaultValue={defaults.city} />
          <SelectField label="Province" name="province" options={PROVINCES} defaultValue={defaults.province} />
          <Field label="Postal code" name="postal_code" required />
          <Field label="Date of birth" name="date_of_birth" type="date" required />
          <Field label="Emergency contact name" name="emergency_contact_name" required />
          <Field label="Emergency contact phone" name="emergency_contact_phone" type="tel" required />
        </div>
      </section>

      <section className="card space-y-4">
        <h2 className="font-semibold text-brand-900">Licence and experience</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Licence class" name="licence_class" options={LICENCE_CLASSES.map((c) => [c, c] as const)} required />
          <Field label="Licence number" name="licence_number" required />
          <SelectField label="Issuing province" name="licence_province" options={PROVINCES} defaultValue={defaults.province} />
          <Field label="Licence expiry" name="licence_expiry" type="date" required />
          <Field label="Years of professional driving" name="years_experience" type="number" min={0} max={70} required />
        </div>
        <fieldset>
          <legend className="label">Vehicles you can drive</legend>
          <div className="space-y-2">
            {VEHICLE_TIERS.map(([t, l]) => (
              <label key={t} className="flex items-center gap-3 text-sm">
                <input type="checkbox" name="vehicle_tiers" value={t} className="h-5 w-5" /> {l}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" name="has_air_brake_endorsement" className="h-5 w-5" /> I have an air brake (Z) endorsement
        </label>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" name="willing_long_distance" className="h-5 w-5" /> I&apos;m willing to do long-distance and overnight trips
        </label>
      </section>

      <section className="card space-y-4">
        <h2 className="font-semibold text-brand-900">Documents</h2>
        <p className="text-sm text-slate-600">Documents are stored privately and only seen by the Velocity team.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Uploader bucket="driver-docs" folder={`${userId}/licence`} name="licence_front_path" label="Licence – front" required />
          <Uploader bucket="driver-docs" folder={`${userId}/licence`} name="licence_back_path" label="Licence – back" required />
        </div>
        <Uploader
          bucket="driver-docs"
          folder={`${userId}/abstract`}
          name="abstract_path"
          label="Driver's abstract (PDF or photo, less than 30 days old)"
          accept="image/*,application/pdf"
          required
        />
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="background_check_consent" className="mt-0.5 h-5 w-5" required />
          I confirm this information is true and I agree that Velocity may verify my licence, driving abstract and background.
        </label>
      </section>

      <SubmitButton variant="accent" className="w-full py-3 text-base sm:w-auto">Submit registration</SubmitButton>
    </ActionForm>
  );
}
