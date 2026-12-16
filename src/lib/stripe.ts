import "server-only";
import Stripe from "stripe";
import { env } from "@/lib/env";

let cached: Stripe | null = null;

export function stripe(): Stripe {
  if (!env.stripeSecretKey) {
    throw new Error("Stripe is not configured. Set STRIPE_SECRET_KEY in .env.local (use a test key: sk_test_...)");
  }
  if (!cached) cached = new Stripe(env.stripeSecretKey);
  return cached;
}
