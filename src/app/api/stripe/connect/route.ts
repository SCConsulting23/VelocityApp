import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { env, features } from "@/lib/env";
import { stripe } from "@/lib/stripe";

/** Sends an approved driver to Stripe to set up (or manage) their payout account. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "driver") return NextResponse.redirect(new URL("/login", request.url));
  if (!features.stripe) return NextResponse.redirect(new URL("/driver/payouts", request.url));
  const { data: driver } = await db().from("drivers").select("status, stripe_account_id").eq("id", user.id).single();
  if (driver?.status !== "approved") return NextResponse.redirect(new URL("/driver/payouts", request.url));

  let accountId = driver.stripe_account_id as string | null;
  if (!accountId) {
    const account = await stripe().accounts.create({
      type: "express",
      country: "CA",
      email: user.email,
      business_type: "individual",
      capabilities: { transfers: { requested: true } },
      metadata: { driver_id: user.id },
    });
    accountId = account.id;
    await db().from("drivers").update({ stripe_account_id: accountId }).eq("id", user.id);
  }

  if (request.nextUrl.searchParams.get("dashboard")) {
    const login = await stripe().accounts.createLoginLink(accountId);
    return NextResponse.redirect(login.url);
  }

  const link = await stripe().accountLinks.create({
    account: accountId,
    type: "account_onboarding",
    refresh_url: `${env.siteUrl}/api/stripe/connect`,
    return_url: `${env.siteUrl}/driver/payouts`,
  });
  return NextResponse.redirect(link.url);
}
