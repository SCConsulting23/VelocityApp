-- =====================================================================
-- Velocity Transfer App - initial database schema
-- Run this once in the Supabase SQL editor (or with `supabase db push`).
-- Every table has Row Level Security (RLS) turned on. Browsers can only
-- READ what the policies below allow. Every WRITE that changes money,
-- job status or approvals goes through server code that checks the
-- user's role first, using the secret (service role) key.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------- Enums ----------
create type public.user_role as enum ('customer', 'driver', 'admin');

create type public.company_type as enum (
  'logistics', 'trucking', 'utilities', 'car_dealer', 'private', 'other'
);

create type public.driver_status as enum (
  'pending_registration', -- signed up, has not finished the full registration form
  'pending_review',       -- submitted registration, waiting for admin
  'approved',             -- can bid on jobs
  'rejected',
  'suspended'
);

create type public.job_status as enum (
  'open',           -- accepting sealed bids
  'awaiting_payment', -- customer picked a bid, checkout not finished
  'assigned',       -- paid (funds held), driver assigned
  'in_transit',     -- driver submitted pickup inspection
  'delivered',      -- driver submitted drop-off inspection, waiting for admin
  'completed',      -- admin confirmed delivery, driver paid out
  'disputed',
  'cancelled'
);

create type public.bid_status as enum ('active', 'withdrawn', 'accepted', 'rejected');
create type public.payment_status as enum ('pending', 'held', 'released', 'refunded', 'partially_refunded', 'failed');
create type public.inspection_kind as enum ('pickup', 'dropoff');
create type public.dispute_status as enum ('open', 'resolved');

-- ---------- Profiles (one per login) ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'customer',
  full_name text not null default '',
  email text not null default '',
  phone text not null default '',
  sms_opt_in boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- Companies (customers; a private person is a company of type 'private') ----------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles (id) on delete cascade,
  name text not null,
  company_type public.company_type not null default 'other',
  billing_email text not null default '',
  pickup_confirmation_email text not null default '',
  phone text not null default '',
  address text not null default '',
  city text not null default '',
  province text not null default 'ON',
  postal_code text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- ---------- Drivers ----------
create table public.drivers (
  id uuid primary key references public.profiles (id) on delete cascade,
  driver_number serial unique,
  status public.driver_status not null default 'pending_registration',
  registration_token uuid default gen_random_uuid(),
  registration_token_expires_at timestamptz default (now() + interval '14 days'),
  registration_email_sent_at timestamptz,
  home_city text not null default '',
  province text not null default 'ON',
  address text not null default '',
  postal_code text not null default '',
  date_of_birth date,
  licence_class text not null default '',
  licence_number text not null default '',
  licence_province text not null default '',
  licence_expiry date,
  years_experience int not null default 0,
  vehicle_tiers int[] not null default '{}', -- 1 = heavy, 2 = medium/heavy, 3 = light
  willing_long_distance boolean not null default false,
  has_air_brake_endorsement boolean not null default false,
  emergency_contact_name text not null default '',
  emergency_contact_phone text not null default '',
  licence_front_path text,
  licence_back_path text,
  abstract_path text,
  background_check_consent boolean not null default false,
  registration_submitted_at timestamptz,
  stripe_account_id text,
  stripe_payouts_enabled boolean not null default false,
  admin_notes text not null default '',
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- Jobs (transfer requests) ----------
create sequence public.job_number_seq start 20000;

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  job_number int not null unique default nextval('public.job_number_seq'),
  company_id uuid not null references public.companies (id) on delete restrict,
  customer_id uuid not null references public.profiles (id) on delete restrict,
  status public.job_status not null default 'open',

  -- pickup
  pickup_address text not null,
  pickup_city text not null,
  pickup_province text not null,
  pickup_postal_code text not null default '',
  pickup_contact_name text not null default '',
  pickup_contact_phone text not null default '',
  pickup_date date not null,
  pickup_time_window text not null default '',

  -- drop-off
  dropoff_address text not null,
  dropoff_city text not null,
  dropoff_province text not null,
  dropoff_postal_code text not null default '',
  dropoff_contact_name text not null default '',
  dropoff_contact_phone text not null default '',
  deliver_by date,

  -- vehicle
  vin text not null default '',
  unit_number text not null default '',
  plate text not null default '',
  vehicle_year int,
  vehicle_make text not null default '',
  vehicle_model text not null default '',
  vehicle_tier int not null default 3 check (vehicle_tier in (1, 2, 3)),
  required_licence_class text not null default '',
  po_number text not null default '',
  notes text not null default '',

  -- pricing
  distance_km numeric(10, 1) not null check (distance_km > 0),
  suggested_price_cents int not null default 0,
  reserve_price_cents int,      -- most the customer will pay; bids above are refused
  bidding_closes_at timestamptz not null,

  -- award
  accepted_bid_id uuid,
  assigned_driver_id uuid references public.drivers (id),
  platform_fee_percent numeric(5, 2), -- copied from settings when the bid is accepted
  fee_paid_by text,                   -- 'customer' or 'driver', copied from settings

  picked_up_at timestamptz,
  delivered_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  admin_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index jobs_status_idx on public.jobs (status);
create index jobs_customer_idx on public.jobs (customer_id);
create index jobs_driver_idx on public.jobs (assigned_driver_id);

-- ---------- Bids (sealed) ----------
create table public.bids (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  driver_id uuid not null references public.drivers (id) on delete cascade,
  amount_cents int not null check (amount_cents > 0),
  message text not null default '',
  available_date date,
  status public.bid_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (job_id, driver_id)
);
create index bids_job_idx on public.bids (job_id);

alter table public.jobs
  add constraint jobs_accepted_bid_fk foreign key (accepted_bid_id) references public.bids (id);

-- ---------- Payments (escrow) ----------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null unique references public.jobs (id) on delete restrict,
  bid_id uuid not null references public.bids (id),
  customer_total_cents int not null,  -- what the customer is charged
  driver_payout_cents int not null,   -- what the driver receives
  platform_fee_cents int not null,    -- what Velocity keeps
  currency text not null default 'cad',
  status public.payment_status not null default 'pending',
  stripe_checkout_session_id text,
  stripe_payment_intent_id text,
  stripe_charge_id text,
  stripe_transfer_id text,
  refunded_cents int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Inspections (pickup / drop-off) ----------
create table public.inspections (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  driver_id uuid not null references public.drivers (id),
  kind public.inspection_kind not null,
  odometer_km int,
  fuel_level text not null default '',
  checklist jsonb not null default '{}'::jsonb, -- { "Brake System": true, ... }
  damage_notes text not null default '',
  notes text not null default '',
  photo_paths text[] not null default '{}',
  odometer_photo_path text,
  receiver_name text not null default '',   -- drop-off only
  latitude double precision,
  longitude double precision,
  created_at timestamptz not null default now(),
  unique (job_id, kind)
);

-- ---------- Disputes ----------
create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  opened_by uuid not null references public.profiles (id),
  reason text not null,
  status public.dispute_status not null default 'open',
  resolution text not null default '',
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- ---------- Platform settings (single row, edited by admin) ----------
create table public.platform_settings (
  id int primary key default 1 check (id = 1),
  platform_fee_percent numeric(5, 2) not null default 15.00,
  fee_paid_by text not null default 'customer' check (fee_paid_by in ('customer', 'driver')),
  show_suggested_price_to_customers boolean not null default true,
  show_suggested_price_to_drivers boolean not null default true,
  reserve_price_multiplier numeric(5, 2) not null default 1.25, -- default reserve = suggested x this
  require_reserve_price boolean not null default false,
  default_bidding_hours int not null default 48,
  admin_phone text not null default '',
  admin_email text not null default '',
  sms_events jsonb not null default '{}'::jsonb,
  pricing jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.platform_settings (id) values (1);

-- ---------- SMS / email log ----------
create table public.notification_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  event text not null,
  channel text not null default 'sms',
  recipient text not null default '',
  body text not null default '',
  status text not null default 'sent', -- sent | skipped | failed
  error text,
  created_at timestamptz not null default now()
);

-- =====================================================================
-- Helper functions
-- =====================================================================
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.is_approved_driver() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.drivers where id = auth.uid() and status = 'approved');
$$;

-- Create a profile (and a driver row for drivers) whenever someone signs up.
-- The role comes from sign-up metadata, but 'admin' can NEVER be chosen here.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  requested text := coalesce(new.raw_user_meta_data ->> 'role', 'customer');
  final_role public.user_role := case when requested = 'driver' then 'driver'::public.user_role
                                      else 'customer'::public.user_role end;
begin
  insert into public.profiles (id, role, full_name, email, phone)
  values (
    new.id,
    final_role,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'phone', '')
  );
  if final_role = 'driver' then
    insert into public.drivers (id, home_city, province)
    values (
      new.id,
      coalesce(new.raw_user_meta_data ->> 'city', ''),
      coalesce(nullif(new.raw_user_meta_data ->> 'province', ''), 'ON')
    );
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end; $$;

create trigger jobs_touch before update on public.jobs for each row execute function public.touch_updated_at();
create trigger bids_touch before update on public.bids for each row execute function public.touch_updated_at();
create trigger payments_touch before update on public.payments for each row execute function public.touch_updated_at();

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.companies enable row level security;
alter table public.drivers enable row level security;
alter table public.jobs enable row level security;
alter table public.bids enable row level security;
alter table public.payments enable row level security;
alter table public.inspections enable row level security;
alter table public.disputes enable row level security;
alter table public.platform_settings enable row level security;
alter table public.notification_log enable row level security;

-- Security model (simple and strict):
--   * RLS is ON for every table and there are NO policies, so the public
--     (anon / logged-in) API keys can't read or write any table directly.
--   * We also remove table privileges from those roles as a second lock.
--   * The app's server code reads and writes with the secret key, and
--     checks who the user is and what role they have on every request
--     (see src/lib/auth.ts). Sealed bids, private contact details and
--     payment data therefore never reach a browser unless the server
--     decides that user may see them.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

-- =====================================================================
-- Storage buckets (private). Files are stored under "<user id>/..." and
-- only shown to others through short-lived signed links made on the server.
-- =====================================================================
insert into storage.buckets (id, name, public) values ('driver-docs', 'driver-docs', false)
  on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('inspections', 'inspections', false)
  on conflict (id) do nothing;

create policy "driver-docs: upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'driver-docs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "driver-docs: read own" on storage.objects for select to authenticated
  using (bucket_id = 'driver-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

create policy "inspections: upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'inspections' and (storage.foldername(name))[1] = auth.uid()::text
              and public.is_approved_driver());
create policy "inspections: read own" on storage.objects for select to authenticated
  using (bucket_id = 'inspections' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
