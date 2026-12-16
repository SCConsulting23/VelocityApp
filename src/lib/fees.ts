/** How a winning bid is split between the customer, the driver and Velocity. */
export type FeePaidBy = "customer" | "driver";

export type Split = {
  customerTotalCents: number; // charged to the customer's card
  driverPayoutCents: number; // sent to the driver's Stripe account after delivery
  platformFeeCents: number; // kept by Velocity
};

export function splitPayment(bidCents: number, feePercent: number, paidBy: FeePaidBy): Split {
  const fee = Math.round((bidCents * feePercent) / 100);
  if (paidBy === "driver") {
    return { customerTotalCents: bidCents, driverPayoutCents: bidCents - fee, platformFeeCents: fee };
  }
  return { customerTotalCents: bidCents + fee, driverPayoutCents: bidCents, platformFeeCents: fee };
}

export function formatMoney(cents: number | null | undefined): string {
  if (cents == null) return "—";
  return new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(cents / 100);
}

export function dollarsToCents(value: FormDataEntryValue | string | number | null | undefined): number {
  const n = typeof value === "number" ? value : Number(String(value ?? "").replace(/[$,\s]/g, ""));
  if (!Number.isFinite(n)) return NaN;
  return Math.round(n * 100);
}
