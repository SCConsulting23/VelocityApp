import { requireRole } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { PRICING_LABELS, type PricingVariables } from "@/lib/pricing";
import { SMS_EVENTS, type SmsEvent } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, PageHeader } from "@/components/ui";
import { saveSettings } from "@/app/admin/actions";

export const metadata = { title: "Settings" };

function Check({ name, label, checked }: { name: string; label: string; checked: boolean }) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" name={name} defaultChecked={checked} className="mt-0.5 h-5 w-5 shrink-0" />
      {label}
    </label>
  );
}

export default async function SettingsPage() {
  await requireRole("admin");
  const s = await getSettings();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Platform settings" />
      <ActionForm action={saveSettings} className="space-y-6">
        <section className="card space-y-4">
          <h2 className="text-lg font-semibold text-brand-900">Velocity fee</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Platform fee (%)" name="platform_fee_percent" type="number" step="0.01" min={0} max={50} defaultValue={s.platformFeePercent} required />
            <label className="block">
              <span className="label">Who pays the fee?</span>
              <select name="fee_paid_by" defaultValue={s.feePaidBy} className="input">
                <option value="customer">Customer (added on top of the bid)</option>
                <option value="driver">Driver (taken out of the bid)</option>
              </select>
            </label>
          </div>
          <p className="text-xs text-slate-500">Changes apply to bids accepted after you save. Jobs already accepted keep the fee they had.</p>
        </section>

        <section className="card space-y-4">
          <h2 className="text-lg font-semibold text-brand-900">Suggested and reserve price</h2>
          <Check name="show_suggested_price_to_customers" label="Show the suggested price to customers when they post a job" checked={s.showSuggestedPriceToCustomers} />
          <Check name="show_suggested_price_to_drivers" label="Show the suggested price to drivers when they bid" checked={s.showSuggestedPriceToDrivers} />
          <Check name="require_reserve_price" label="Always set a maximum price (reserve) when the customer leaves it blank" checked={s.requireReservePrice} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Default reserve = suggested price ×" name="reserve_price_multiplier" type="number" step="0.01" min={1} max={5} defaultValue={s.reservePriceMultiplier} />
            <Field label="Default bidding window (hours)" name="default_bidding_hours" type="number" min={1} max={336} defaultValue={s.defaultBiddingHours} />
          </div>
        </section>

        <section className="card space-y-4">
          <h2 className="text-lg font-semibold text-brand-900">Text messages</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Admin mobile (gets admin alerts)" name="admin_phone" type="tel" defaultValue={s.adminPhone} />
            <Field label="Admin email" name="admin_email" type="email" defaultValue={s.adminEmail} />
          </div>
          <div className="space-y-3">
            {(Object.keys(SMS_EVENTS) as SmsEvent[]).map((k) => (
              <Check key={k} name={`sms_${k}`} label={SMS_EVENTS[k].label} checked={s.smsEvents[k]} />
            ))}
          </div>
        </section>

        <section className="card space-y-4">
          <h2 className="text-lg font-semibold text-brand-900">Pricing tool</h2>
          <p className="text-sm text-slate-600">These are the variables from the Velocity Pricing Tool spreadsheet, used to calculate the suggested price.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {(Object.keys(PRICING_LABELS) as (keyof PricingVariables)[]).map((k) =>
              typeof s.pricing[k] === "boolean" ? (
                <Check key={k} name={`p_${k}`} label={PRICING_LABELS[k]} checked={s.pricing[k] as boolean} />
              ) : (
                <Field key={k} label={PRICING_LABELS[k]} name={`p_${k}`} type="number" step="any" min={0} defaultValue={s.pricing[k] as number} required />
              ),
            )}
          </div>
        </section>

        <SubmitButton className="w-full sm:w-auto">Save settings</SubmitButton>
      </ActionForm>
    </div>
  );
}
