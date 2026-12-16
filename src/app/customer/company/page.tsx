import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Field, PageHeader, SelectField, TextArea } from "@/components/ui";
import { COMPANY_TYPES, PROVINCES } from "@/lib/constants";
import { updateCompany } from "@/app/customer/actions";

export const metadata = { title: "Company" };

export default async function CompanyPage() {
  const user = await requireRole("customer");
  const { data: c } = await db().from("companies").select("*").eq("owner_id", user.id).maybeSingle();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Company details" />
      <Card>
        <ActionForm action={updateCompany}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Company name" name="name" defaultValue={c?.name} required />
            <SelectField label="Type" name="company_type" options={COMPANY_TYPES} defaultValue={c?.company_type ?? "other"} />
            <Field label="Billing email" name="billing_email" type="email" defaultValue={c?.billing_email} />
            <Field label="Pickup confirmation email" name="pickup_confirmation_email" type="email" defaultValue={c?.pickup_confirmation_email} />
            <Field label="Phone" name="phone" type="tel" defaultValue={c?.phone} />
            <Field label="Street address" name="address" defaultValue={c?.address} />
            <Field label="City" name="city" defaultValue={c?.city} />
            <SelectField label="Province" name="province" options={PROVINCES} defaultValue={c?.province ?? "ON"} />
            <Field label="Postal code" name="postal_code" defaultValue={c?.postal_code} />
          </div>
          <TextArea label="Notes for drivers on every job" name="notes" defaultValue={c?.notes} />
          <SubmitButton>Save</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
