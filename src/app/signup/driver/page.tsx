import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, SelectField } from "@/components/ui";
import { PROVINCES } from "@/lib/constants";
import { signupDriver } from "@/app/auth/actions";

export const metadata = { title: "Driver sign up" };

export default function DriverSignup() {
  return (
    <div className="mx-auto max-w-xl card">
      <h1 className="text-2xl font-bold text-brand-900">Drive with Velocity</h1>
      <ol className="mb-6 mt-3 list-decimal space-y-1 pl-5 text-sm text-slate-600">
        <li>Create your account below.</li>
        <li>We email you a link to the full driver registration (licence, abstract, experience).</li>
        <li>Our team reviews and approves you, then you set up payouts and start bidding.</li>
      </ol>
      <ActionForm action={signupDriver}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" name="full_name" required autoComplete="name" className="sm:col-span-2" />
          <Field label="Mobile phone" name="phone" type="tel" required autoComplete="tel" placeholder="416-555-1234" />
          <Field label="Email" name="email" type="email" required autoComplete="email" />
          <Field label="Home city" name="city" required />
          <SelectField label="Province" name="province" options={PROVINCES} defaultValue="ON" required />
          <Field label="Password" name="password" type="password" required minLength={8} autoComplete="new-password" hint="At least 8 characters" className="sm:col-span-2" />
        </div>
        <SubmitButton variant="accent" className="w-full sm:w-auto">Sign up to drive</SubmitButton>
        <p className="text-sm text-slate-600">
          Already signed up? <Link href="/login" className="text-brand-600 hover:underline">Log in</Link>
        </p>
      </ActionForm>
    </div>
  );
}
