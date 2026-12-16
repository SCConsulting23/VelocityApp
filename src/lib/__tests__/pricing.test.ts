import { describe, expect, it } from "vitest";
import { calculateQuote, DEFAULT_PRICING, mergePricing } from "../pricing";
import { dollarsToCents, splitPayment } from "../fees";

describe("calculateQuote", () => {
  it("uses the short trip flat rate for very short trips", () => {
    expect(calculateQuote({ distanceKm: 3, tier: 3 }).suggestedPrice).toBe(DEFAULT_PRICING.shortTripPrice);
  });

  it("uses the medium flat rate for 21-50 km trips", () => {
    expect(calculateQuote({ distanceKm: 30, tier: 3 }).suggestedPrice).toBe(DEFAULT_PRICING.mediumTripPrice);
  });

  it("never goes below the minimum trip price", () => {
    expect(calculateQuote({ distanceKm: 40, tier: 1 }, { ...DEFAULT_PRICING, mediumTripKm: 0 }).suggestedPrice).toBeGreaterThanOrEqual(119);
  });

  it("charges heavy vehicles more than light ones", () => {
    const heavy = calculateQuote({ distanceKm: 300, tier: 1 });
    const light = calculateQuote({ distanceKm: 300, tier: 3 });
    expect(heavy.suggestedPrice).toBeGreaterThan(light.suggestedPrice);
    expect(heavy.lines.some((l) => l.label.includes("DEF"))).toBe(true);
  });

  it("adds overnight costs and a flight home on long trips", () => {
    const q = calculateQuote({ distanceKm: 2500, tier: 2 });
    expect(q.nights).toBe(2);
    expect(q.returnMethod).toBe("flight");
    expect(q.lines.some((l) => l.label.startsWith("Motel"))).toBe(true);
  });

  it("rounds to the nearest $5", () => {
    expect(calculateQuote({ distanceKm: 437, tier: 2 }).suggestedPrice % 5).toBe(0);
  });
});

describe("mergePricing", () => {
  it("keeps defaults for missing or bad values", () => {
    const p = mergePricing({ profitMarginPercent: 40, minimumTripPrice: "abc" });
    expect(p.profitMarginPercent).toBe(40);
    expect(p.minimumTripPrice).toBe(DEFAULT_PRICING.minimumTripPrice);
  });
});

describe("splitPayment", () => {
  it("adds the fee on top when the customer pays it", () => {
    expect(splitPayment(50000, 15, "customer")).toEqual({ customerTotalCents: 57500, driverPayoutCents: 50000, platformFeeCents: 7500 });
  });
  it("takes the fee from the driver when the driver pays it", () => {
    expect(splitPayment(50000, 15, "driver")).toEqual({ customerTotalCents: 50000, driverPayoutCents: 42500, platformFeeCents: 7500 });
  });
  it("parses dollar strings", () => {
    expect(dollarsToCents("$1,234.56")).toBe(123456);
    expect(Number.isNaN(dollarsToCents("abc"))).toBe(true);
  });
});
