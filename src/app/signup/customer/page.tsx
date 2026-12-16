import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, SelectField } from "@/components/ui";
import { COMPANY_TYPES, PROVINCES } from "@/lib/constants";
import { signupCustomer } from "@/app/auth/actions";

export const metadata = { title: "Customer sign up" };

export default function CustomerSignup() {
  return (
    <div className="mx-auto max-w-2xl card">
      <h1 className="text-2xl font-bold text-brand-900">Create a customer account</h1>
      <p className="mb-6 mt-1 text-sm text-slate-600">
        Moving a single vehicle for yourself? Choose “Private” as the type and use your own name as the company.
      </p>
      <ActionForm action={signupCustomer}>
        <h2 className="font-semibold text-slate-800">Company</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Company name" name="company_name" required />
          <SelectField label="Type" name="company_type" options={COMPANY_TYPES} defaultValue="trucking" required />
          <Field label="Street address" name="address" className="sm:col-span-2" />
          <Field label="City" name="city" required />
          <SelectField label="Province" name="province" options={PROVINCES} defaultValue="ON" required />
          <Field label="Postal code" name="postal_code" />
          <Field label="Billing email (if different)" name="billing_email" type="email" />
        </div>
        <h2 className="pt-2 font-semibold text-slate-800">Your login</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Your full name" name="full_name" required autoComplete="name" />
          <Field label="Mobile phone (for text updates)" name="phone" type="tel" required autoComplete="tel" placeholder="416-555-1234" />
          <Field label="Email" name="email" type="email" required autoComplete="email" />
          <Field label="Password" name="password" type="password" required minLength={8} autoComplete="new-password" hint="At least 8 characters" />
        </div>
        <SubmitButton className="w-full sm:w-auto">Create account</SubmitButton>
        <p className="text-sm text-slate-600">
          Already have an account? <Link href="/login" className="text-brand-600 hover:underline">Log in</Link>
        </p>
      </ActionForm>
    </div>
  );
}
