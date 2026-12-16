/**
 * Suggested price calculator.
 *
 * This is a simplified, web-friendly version of the
 * "Velocity Pricing Tool Scarborough" spreadsheet. Every number below can be
 * changed by an admin in Admin -> Settings -> Pricing; these are only the
 * starting values copied from the spreadsheet's "Fixed Variables" tab.
 *
 * This file has no imports so it can run in the browser (live estimate while
 * a customer types) and on the server (the price we actually save).
 */

export type VehicleTier = 1 | 2 | 3; // 1 = Heavy (diesel), 2 = Medium/Heavy, 3 = Light

export type PricingVariables = {
  profitMarginPercent: number; // "Base Profit Margin Percentage" (30)
  minimumTripPrice: number; // "Minimum Trip Rate" ($119)
  shortTripKm: number; // trips (incl. deadhead) under this get the short trip rate
  shortTripPrice: number; // "Base Rate for 0-20 KM" ($85)
  mediumTripKm: number;
  mediumTripPrice: number; // "Base Rate for 21-50 KM" ($100)
  deadheadKm: number; // assumed driver distance to reach the pickup
  payDriverToPickup: boolean;
  hourlyRateTier1: number;
  hourlyRateTier2: number;
  hourlyRateTier3: number;
  driverDailyRate: number; // used instead of hourly on multi-day trips
  kmPerHour: number;
  maxHoursPerDay: number;
  fixedCostPerKm: number; // insurance, rent, admin, maintenance spread per km
  regularFuelPerLitre: number;
  dieselFuelPerLitre: number;
  fuelEconomyTier1: number; // km per litre
  fuelEconomyTier2: number;
  fuelEconomyTier3: number;
  defPricePerUnit: number;
  defKmPerUnit: number;
  fuelStopSurcharge: number;
  fuelStopEveryKm: number;
  nightlyTaxi: number;
  nightlyMotel: number;
  nightlyMeals: number;
  localReturnMaxKm: number; // up to this, driver is returned by chase car
  chaseCostPerKm: number; // chase car fuel + wear
  chaseDriverHourly: number;
  busMaxKm: number; // up to this, driver returns by bus
  busCostPerKm: number;
  trainMaxKm: number; // up to this, by train; beyond, by flight
  trainCostPerKm: number;
  flightFlatRate: number;
};

export const DEFAULT_PRICING: PricingVariables = {
  profitMarginPercent: 30,
  minimumTripPrice: 119,
  shortTripKm: 25,
  shortTripPrice: 85,
  mediumTripKm: 55,
  mediumTripPrice: 100,
  deadheadKm: 20,
  payDriverToPickup: true,
  hourlyRateTier1: 23,
  hourlyRateTier2: 23,
  hourlyRateTier3: 20,
  driverDailyRate: 300,
  kmPerHour: 100,
  maxHoursPerDay: 10,
  fixedCostPerKm: 0.31,
  regularFuelPerLitre: 1.8,
  dieselFuelPerLitre: 2.2,
  fuelEconomyTier1: 4,
  fuelEconomyTier2: 6,
  fuelEconomyTier3: 11,
  defPricePerUnit: 36.5,
  defKmPerUnit: 400,
  fuelStopSurcharge: 15,
  fuelStopEveryKm: 500,
  nightlyTaxi: 50,
  nightlyMotel: 200,
  nightlyMeals: 30,
  localReturnMaxKm: 150,
  chaseCostPerKm: 0.35,
  chaseDriverHourly: 19,
  busMaxKm: 400,
  busCostPerKm: 0.11,
  trainMaxKm: 900,
  trainCostPerKm: 0.19,
  flightFlatRate: 600,
};

export const PRICING_LABELS: Record<keyof PricingVariables, string> = {
  profitMarginPercent: "Profit margin (%)",
  minimumTripPrice: "Minimum trip price ($)",
  shortTripKm: "Short trip up to (km)",
  shortTripPrice: "Short trip flat price ($)",
  mediumTripKm: "Medium trip up to (km)",
  mediumTripPrice: "Medium trip flat price ($)",
  deadheadKm: "Assumed km for driver to reach pickup",
  payDriverToPickup: "Pay driver to reach pickup",
  hourlyRateTier1: "Driver hourly rate, Tier 1 heavy ($)",
  hourlyRateTier2: "Driver hourly rate, Tier 2 medium ($)",
  hourlyRateTier3: "Driver hourly rate, Tier 3 light ($)",
  driverDailyRate: "Driver daily rate on multi-day trips ($)",
  kmPerHour: "Average km driven per hour",
  maxHoursPerDay: "Max driving hours per day",
  fixedCostPerKm: "Fixed operating cost per km ($)",
  regularFuelPerLitre: "Regular fuel per litre ($)",
  dieselFuelPerLitre: "Diesel per litre ($)",
  fuelEconomyTier1: "Fuel economy Tier 1 (km/L)",
  fuelEconomyTier2: "Fuel economy Tier 2 (km/L)",
  fuelEconomyTier3: "Fuel economy Tier 3 (km/L)",
  defPricePerUnit: "DEF price per unit ($)",
  defKmPerUnit: "DEF needed every (km)",
  fuelStopSurcharge: "Fuel stop surcharge ($)",
  fuelStopEveryKm: "Fuel stop every (km)",
  nightlyTaxi: "Taxi/Uber per night ($)",
  nightlyMotel: "Motel per night ($)",
  nightlyMeals: "Meals per day ($)",
  localReturnMaxKm: "Return by chase car up to (km)",
  chaseCostPerKm: "Chase car cost per km ($)",
  chaseDriverHourly: "Chase driver hourly rate ($)",
  busMaxKm: "Return by bus up to (km)",
  busCostPerKm: "Bus fare per km ($)",
  trainMaxKm: "Return by train up to (km)",
  trainCostPerKm: "Train fare per km ($)",
  flightFlatRate: "Return flight flat rate ($)",
};

export type QuoteInput = {
  distanceKm: number;
  tier: VehicleTier;
  fuelIncluded?: boolean; // price includes fuel for the trip (default yes)
};

export type QuoteLine = { label: string; amount: number };

export type Quote = {
  lines: QuoteLine[];
  totalCost: number;
  suggestedPrice: number; // dollars, rounded to nearest $5
  returnMethod: "chase" | "bus" | "train" | "flight";
  nights: number;
  drivingHours: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function mergePricing(saved: unknown): PricingVariables {
  const out = { ...DEFAULT_PRICING };
  if (saved && typeof saved === "object") {
    for (const key of Object.keys(DEFAULT_PRICING) as (keyof PricingVariables)[]) {
      const v = (saved as Record<string, unknown>)[key];
      if (typeof DEFAULT_PRICING[key] === "boolean" && typeof v === "boolean") {
        (out as Record<string, unknown>)[key] = v;
      } else if (typeof DEFAULT_PRICING[key] === "number" && typeof v === "number" && Number.isFinite(v)) {
        (out as Record<string, unknown>)[key] = v;
      }
    }
  }
  return out;
}

export function calculateQuote(input: QuoteInput, p: PricingVariables = DEFAULT_PRICING): Quote {
  const km = Math.max(0, Number(input.distanceKm) || 0);
  const tier = input.tier;
  const fuelIncluded = input.fuelIncluded ?? true;
  const hourly = tier === 1 ? p.hourlyRateTier1 : tier === 2 ? p.hourlyRateTier2 : p.hourlyRateTier3;
  const kmPerHour = p.kmPerHour > 0 ? p.kmPerHour : 100;
  const maxKmPerDay = kmPerHour * p.maxHoursPerDay;

  const drivingHours = km / kmPerHour;
  const pickupHours = p.deadheadKm / kmPerHour;
  const nights = maxKmPerDay > 0 ? Math.floor(km / maxKmPerDay) : 0;

  const lines: QuoteLine[] = [];
  const add = (label: string, amount: number) => {
    if (amount > 0) lines.push({ label, amount: round2(amount) });
  };

  // Driver wages
  if (p.payDriverToPickup) add("Driver time to reach pickup", hourly * pickupHours);
  add("Driver wages for the trip", nights > 0 ? nights * p.driverDailyRate : hourly * drivingHours);

  // Fuel, DEF and fuel stops
  if (fuelIncluded) {
    const perLitre = tier === 1 ? p.dieselFuelPerLitre : p.regularFuelPerLitre;
    const economy = tier === 1 ? p.fuelEconomyTier1 : tier === 2 ? p.fuelEconomyTier2 : p.fuelEconomyTier3;
    if (economy > 0) add("Fuel", (km / economy) * perLitre);
    if (tier === 1 && p.defKmPerUnit > 0) add("Diesel exhaust fluid (DEF)", (km / p.defKmPerUnit) * p.defPricePerUnit);
    if (km > p.fuelStopEveryKm && p.fuelStopEveryKm > 0) {
      add("Fuel stop surcharge", Math.max(p.fuelStopSurcharge, (km / p.fuelStopEveryKm) * p.fuelStopSurcharge));
    }
  }

  // Overnight expenses
  if (nights > 0) {
    add(`Motel (${nights} night${nights > 1 ? "s" : ""})`, nights * p.nightlyMotel);
    add("Meals", nights * p.nightlyMeals);
    add("Taxi / Uber", nights * p.nightlyTaxi);
  }

  // Getting the driver home
  let returnMethod: Quote["returnMethod"];
  if (km <= p.localReturnMaxKm) {
    returnMethod = "chase";
    add("Return by chase car", km * p.chaseCostPerKm + p.chaseDriverHourly * drivingHours * 2);
  } else if (km <= p.busMaxKm) {
    returnMethod = "bus";
    add("Driver return by bus", km * p.busCostPerKm + hourly * drivingHours * 0.5);
  } else if (km <= p.trainMaxKm) {
    returnMethod = "train";
    add("Driver return by train", km * p.trainCostPerKm);
  } else {
    returnMethod = "flight";
    add("Driver return flight", p.flightFlatRate);
  }

  add("Insurance, admin and overhead", km * p.fixedCostPerKm);

  const totalCost = round2(lines.reduce((s, l) => s + l.amount, 0));
  const totalKm = km + p.deadheadKm;
  let price: number;
  if (km === 0) price = 0;
  else if (totalKm <= p.shortTripKm) price = p.shortTripPrice;
  else if (totalKm <= p.mediumTripKm) price = p.mediumTripPrice;
  else price = Math.max(p.minimumTripPrice, totalCost * (1 + p.profitMarginPercent / 100));

  return {
    lines,
    totalCost,
    suggestedPrice: Math.round(price / 5) * 5,
    returnMethod,
    nights,
    drivingHours: round2(drivingHours),
  };
}
