import "server-only";

/** Reads settings from environment variables (.env.local on your computer, or your host's settings). */
export const env = {
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, ""),
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "",
  supabaseSecretKey: process.env.SUPABASE_SECRET_KEY || "",
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "",
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || "",
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || "",
  twilioFromNumber: process.env.TWILIO_FROM_NUMBER || "",
  twilioMessagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID || "",
  resendApiKey: process.env.RESEND_API_KEY || "",
  emailFrom: process.env.EMAIL_FROM || "Velocity Transfers <onboarding@resend.dev>",
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || "",
};

export const features = {
  stripe: Boolean(env.stripeSecretKey),
  sms: Boolean(env.twilioAccountSid && env.twilioAuthToken && (env.twilioFromNumber || env.twilioMessagingServiceSid)),
  email: Boolean(env.resendApiKey),
  maps: Boolean(env.googleMapsApiKey),
};
