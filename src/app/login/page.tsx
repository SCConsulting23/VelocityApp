import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, Notice } from "@/components/ui";
import { login } from "@/app/auth/actions";

export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "";
  return (
    <div className="mx-auto max-w-md">
      <div className="card">
        <h1 className="mb-1 text-2xl font-bold text-brand-900">Log in</h1>
        <p className="mb-6 text-sm text-slate-600">Customers, drivers and Velocity staff all log in here.</p>
        {sp.error === "link" && <Notice color="red">That link has expired or was already used. Please log in or request a new one.</Notice>}
        <ActionForm action={login}>
          <input type="hidden" name="next" value={next} />
          <Field label="Email" name="email" type="email" required autoComplete="email" />
          <Field label="Password" name="password" type="password" required autoComplete="current-password" />
          <SubmitButton className="w-full">Log in</SubmitButton>
        </ActionForm>
        <div className="mt-4 flex justify-between text-sm">
          <Link href="/forgot-password" className="text-brand-600 hover:underline">Forgot password?</Link>
          <Link href="/signup" className="text-brand-600 hover:underline">Create an account</Link>
        </div>
      </div>
    </div>
  );
}
