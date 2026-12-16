import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Field, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { changePassword, updateAccount } from "@/app/auth/actions";

export const metadata = { title: "Account" };

export default async function AccountPage() {
  const user = await requireRole();
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Your account" subtitle={user.email} />
      <Card title="Contact details">
        <ActionForm action={updateAccount}>
          <Field label="Full name" name="full_name" defaultValue={user.fullName} required />
          <Field label="Mobile phone" name="phone" type="tel" defaultValue={user.phone} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="sms_opt_in" defaultChecked={user.smsOptIn} className="h-4 w-4" />
            Send me text message updates (standard rates apply, reply STOP to opt out)
          </label>
          <SubmitButton>Save</SubmitButton>
        </ActionForm>
      </Card>
      <Card title="Change password">
        <ActionForm action={changePassword} resetOnSuccess>
          <Field label="New password" name="password" type="password" minLength={8} required autoComplete="new-password" />
          <SubmitButton variant="secondary">Update password</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
