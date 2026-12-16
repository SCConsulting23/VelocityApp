import { ActionForm, SubmitButton } from "@/components/forms";
import { Field } from "@/components/ui";
import { requestPasswordReset } from "@/app/auth/actions";

export const metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto max-w-md card">
      <h1 className="mb-4 text-2xl font-bold text-brand-900">Reset your password</h1>
      <ActionForm action={requestPasswordReset}>
        <Field label="Email" name="email" type="email" required />
        <SubmitButton className="w-full">Send reset link</SubmitButton>
      </ActionForm>
    </div>
  );
}
