import "server-only";
import { db } from "@/lib/supabase/admin";
import { mergePricing, type PricingVariables } from "@/lib/pricing";
import { SMS_EVENTS, type SmsEvent } from "@/lib/constants";
import type { FeePaidBy } from "@/lib/fees";

export type PlatformSettings = {
  platformFeePercent: number;
  feePaidBy: FeePaidBy;
  showSuggestedPriceToCustomers: boolean;
  showSuggestedPriceToDrivers: boolean;
  reservePriceMultiplier: number;
  requireReservePrice: boolean;
  defaultBiddingHours: number;
  adminPhone: string;
  adminEmail: string;
  smsEvents: Record<SmsEvent, boolean>;
  pricing: PricingVariables;
};

type Row = {
  platform_fee_percent: number | string;
  fee_paid_by: FeePaidBy;
  show_suggested_price_to_customers: boolean;
  show_suggested_price_to_drivers: boolean;
  reserve_price_multiplier: number | string;
  require_reserve_price: boolean;
  default_bidding_hours: number;
  admin_phone: string;
  admin_email: string;
  sms_events: Record<string, unknown> | null;
  pricing: unknown;
};

export async function getSettings(): Promise<PlatformSettings> {
  const { data } = await db().from("platform_settings").select("*").eq("id", 1).single<Row>();
  const smsEvents = {} as Record<SmsEvent, boolean>;
  for (const key of Object.keys(SMS_EVENTS) as SmsEvent[]) {
    const saved = data?.sms_events?.[key];
    smsEvents[key] = typeof saved === "boolean" ? saved : SMS_EVENTS[key].default;
  }
  return {
    platformFeePercent: Number(data?.platform_fee_percent ?? 15),
    feePaidBy: data?.fee_paid_by ?? "customer",
    showSuggestedPriceToCustomers: data?.show_suggested_price_to_customers ?? true,
    showSuggestedPriceToDrivers: data?.show_suggested_price_to_drivers ?? true,
    reservePriceMultiplier: Number(data?.reserve_price_multiplier ?? 1.25),
    requireReservePrice: data?.require_reserve_price ?? false,
    defaultBiddingHours: data?.default_bidding_hours ?? 48,
    adminPhone: data?.admin_phone ?? "",
    adminEmail: data?.admin_email ?? "",
    smsEvents,
    pricing: mergePricing(data?.pricing),
  };
}
