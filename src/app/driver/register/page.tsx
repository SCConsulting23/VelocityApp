import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { isPast } from "@/lib/time";
import { Notice, PageHeader } from "@/components/ui";
import { RegistrationForm } from "./registration-form";

export const metadata = { title: "Driver registration" };

export default async function RegisterPage({ searchParams }: PageProps<"/driver/register">) {
  const user = await requireRole("driver");
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  const { data: driver } = await db().from("drivers").select("*").eq("id", user.id).single();

  if (driver?.status !== "pending_registration") {
    return (
      <div className="mx-auto max-w-2xl">
        <Notice color="green">Your registration is already submitted. <Link href="/driver" className="underline">Go to your dashboard</Link>.</Notice>
      </div>
    );
  }
  const valid = token && driver.registration_token === token && !isPast(driver.registration_token_expires_at);
  if (!valid) {
    return (
      <div className="mx-auto max-w-2xl">
        <Notice color="red">
          This registration link has expired or belongs to a different account. Please use the newest link we emailed to {user.email}, or request
          a new one from your <Link href="/driver" className="underline">dashboard</Link>.
        </Notice>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Driver registration" subtitle="This takes about 10 minutes. Have your driver's licence and a recent driver's abstract ready." />
      <RegistrationForm token={token} userId={user.id} defaults={{ city: driver.home_city, province: driver.province }} />
    </div>
  );
}
