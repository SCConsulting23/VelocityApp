# Velocity Transfer App

A web app (works on desktop and phones) where companies post vehicle transfer jobs anywhere in Canada, approved drivers send **sealed bids**, the customer picks a bid and pays by card, and Velocity holds the money until an admin confirms delivery and pays the driver.

## What's in it

| Who | What they can do |
| --- | --- |
| **Customers** (logistics, trucking, utilities, car dealers, private one-off moves) | Sign up with their company, post jobs (pickup, drop-off, VIN/unit, dates, vehicle class), see a suggested price, set an optional maximum, review sealed bids, accept & pay, watch pickup/drop-off inspection photos, open a dispute |
| **Drivers** | Quick sign-up, then get an **emailed link to a separate full registration** (licence, abstract, experience, vehicle classes). After admin approval they set up Stripe payouts, browse open jobs across Canada, bid privately, and complete pickup and drop-off inspections with photos in the app |
| **Admins** | Approve/reject/suspend drivers and view their documents, see every job, confirm delivery (pays the driver), cancel & refund, resolve disputes with partial refunds, and change all settings: platform fee %, who pays the fee, suggested/reserve price rules, which events send texts, and every pricing-tool variable |

How the money works (Stripe "separate charges and transfers"):

1. Customer accepts a bid → pays on a Stripe Checkout page. The money sits in Velocity's Stripe balance.
2. Driver does the pickup inspection → job is **In transit**. Drop-off inspection → **Delivered**.
3. Admin clicks **Confirm delivery & pay driver** → Stripe transfers the driver's share to their Stripe Express account. Velocity keeps the fee.
4. If something goes wrong, the customer opens a dispute; the admin decides how much to refund and how much to pay the driver.

The suggested price comes from `src/lib/pricing.ts`, a simplified version of the *Velocity Pricing Tool Scarborough* spreadsheet (driver wages, fuel, DEF, fuel stops, overnight costs, driver's return trip, overhead, 30% margin, $119 minimum, short-trip flat rates). Admins can change every number in **Admin → Settings**.

## Tech (all well documented and beginner friendly)

- **Next.js 16** (React, TypeScript) – the website and server code
- **Supabase** – logins, Postgres database, private file storage for documents and photos
- **Stripe Connect** – card payments, holding funds, driver payouts
- **Twilio** – text messages; **Resend** – emails
- **Tailwind CSS** – styling

### Security model

- Every database table has Row Level Security on with **no** public policies, and table access is revoked from the public keys. Browsers can't read or write the database directly.
- All reads and writes happen in server code (`src/app/**/actions.ts` and pages), which checks who is logged in and their role with `requireRole()` in `src/lib/auth.ts`.
- Bids are sealed: drivers only ever get their own bid back from the server.
- Nobody can sign up as an admin. You make someone an admin with one SQL line (below).
- Documents and photos are in private storage buckets. Users upload into their own folder only; others see them through 1-hour signed links that the server creates after checking access.
- The Stripe webhook checks Stripe's signature before doing anything.

---

## Set it up (about 45 minutes the first time)

You need [Node.js 20+](https://nodejs.org) and a free account on each service.

### 1. Get the code running on your computer

```bash
git clone https://github.com/SCConsulting23/VelocityApp.git
cd VelocityApp
npm install
cp .env.example .env.local
```

### 2. Supabase (database + logins)

1. Create a project at [supabase.com](https://supabase.com) (pick the Canada region if offered).
2. Open **SQL Editor → New query**, paste everything in `supabase/migrations/0001_init.sql`, and click **Run**.
3. **Project Settings → API Keys**: copy the URL, the *publishable* key and the *secret* key into `.env.local`.
4. **Authentication → URL Configuration**: set *Site URL* to your app's address and add `http://localhost:3000/**` and `https://YOUR-DOMAIN/**` to *Redirect URLs*.
5. (Recommended) **Authentication → Emails → SMTP**: connect your own email sender (Resend works) so sign-up emails come from your domain.

### 3. Make yourself an admin

Sign up on the app as a customer with your email, then run this in the Supabase SQL Editor:

```sql
update public.profiles set role = 'admin' where email = 'you@yourcompany.com';
```

Log out and back in. You'll land on the admin pages. Open **Settings** and set the fee, your admin mobile number and which texts to send.

### 4. Stripe (payments) – use TEST mode first

1. In the [Stripe dashboard](https://dashboard.stripe.com), turn on **Test mode**.
2. **Connect → Get started** and choose a platform/marketplace setup. Your connected accounts will be **Express** accounts in Canada.
3. **Developers → API keys**: copy the *Secret key* (`sk_test_...`) into `STRIPE_SECRET_KEY`.
4. **Developers → Webhooks → Add endpoint**:
   - URL: `https://YOUR-DOMAIN/api/stripe/webhook`
   - Listen to events on **Your account**: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`
   - Add a second endpoint (same URL) for events on **Connected accounts**: `account.updated`
   - Copy the *Signing secret* (`whsec_...`) into `STRIPE_WEBHOOK_SECRET`. (Both endpoints have their own secret; if you use two, put the main one here and the payouts page will still refresh driver status on its own.)
   - For local testing, install the [Stripe CLI](https://docs.stripe.com/stripe-cli) and run `stripe listen --forward-to localhost:3000/api/stripe/webhook --forward-connect-to localhost:3000/api/stripe/webhook`; it prints a `whsec_` secret to use.
5. Test card: `4242 4242 4242 4242`, any future date, any CVC.

Stripe can hold funds for up to 90 days before they must be transferred, so confirm deliveries promptly.

### 5. Twilio (texts)

1. Create an account at [twilio.com](https://www.twilio.com), buy a Canadian phone number (or create a Messaging Service).
2. Copy *Account SID*, *Auth Token* and the number into `.env.local`.
3. Every text is listed in **Admin → Texts** (sent, skipped or failed). Without Twilio keys, texts are logged as "skipped" so you can test safely.

### 6. Resend (driver registration emails)

1. Create an account at [resend.com](https://resend.com), verify your domain, create an API key.
2. Put it in `RESEND_API_KEY` and set `EMAIL_FROM`.
Without a key, the registration link is printed in the server log, and admins can always get a fresh link from the driver's page in the admin area.

### 7. (Optional) Google Maps distance

Enable the **Distance Matrix API** in Google Cloud, create a key and set `GOOGLE_MAPS_API_KEY`. Customers then get a **Calculate** button for the km. Without it, they type the approximate distance.

### 8. Run it

```bash
npm run dev       # open http://localhost:3000
npm test          # pricing and fee tests
npm run build     # check everything compiles
```

### 9. Put it online (Vercel)

1. Sign in to [vercel.com](https://vercel.com) with GitHub and import this repo.
2. Add every variable from `.env.local` under **Settings → Environment Variables**, with `NEXT_PUBLIC_SITE_URL` set to your real domain.
3. Deploy. Then update the Supabase redirect URLs and the Stripe webhook URL to the real domain.
4. When you're ready for real money, switch Stripe to live mode and replace the test keys.

---

## Local development with a local database (optional)

If you have Docker, you can run Supabase on your computer instead of the cloud:

```bash
npx supabase start     # prints a local URL and keys; put them in .env.local
npx supabase db reset  # re-applies supabase/migrations from scratch
```

## Where things are

```
supabase/migrations/0001_init.sql   database tables, security, storage buckets
src/lib/pricing.ts                  suggested price calculator (from the spreadsheet)
src/lib/fees.ts                     platform fee split
src/lib/payments.ts                 Stripe hold / release / refund
src/lib/notify.ts                   Twilio texts and Resend emails
src/app/customer/                   customer pages + actions
src/app/driver/                     driver pages, registration, inspections
src/app/admin/                      admin pages + actions
src/app/api/stripe/                 Stripe webhook and payout onboarding
```

## Not built yet (good next steps)

- Importing existing Airtable clients and drivers
- PDF run sheets emailed to the customer after delivery
- Customer invoices / monthly statements, and company accounts with multiple users
- Driver ratings, live GPS tracking, French language
