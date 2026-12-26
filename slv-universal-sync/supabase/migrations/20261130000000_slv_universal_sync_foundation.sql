-- SLV Universal Sync foundation.
-- Review and apply to a dedicated staging project first.
-- This migration does not modify billing_transactions, wallet_ledger, wallets,
-- employee records, balances, or any existing accounting RPC.

create table if not exists public.sync_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_type text not null check (device_type in ('pc_extension','android_companion')),
  device_label text not null,
  platform text,
  device_fingerprint text not null,
  is_active boolean not null default true,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, device_fingerprint)
);

create table if not exists public.sync_capture_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid references public.sync_devices(id) on delete set null,
  source text not null check (source in ('csc_digitalseva','phonepe_business_web','phonepe_business_android','manual_share')),
  source_domain text,
  page_path text,
  external_reference text,
  amount numeric(14,2) check (amount is null or amount > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  detected_status text not null check (detected_status in ('success_candidate','failed_candidate','pending_candidate','unknown')),
  review_status text not null default 'awaiting_review' check (review_status in ('awaiting_review','approved','rejected','duplicate')),
  event_fingerprint text not null,
  evidence_metadata jsonb not null default '{}'::jsonb,
  captured_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  unique (user_id, event_fingerprint)
);

create unique index if not exists sync_capture_events_external_ref_unique
  on public.sync_capture_events(user_id, source, external_reference)
  where external_reference is not null and external_reference <> '';

create index if not exists sync_capture_events_user_captured_idx
  on public.sync_capture_events(user_id, captured_at desc);

create index if not exists sync_capture_events_review_idx
  on public.sync_capture_events(review_status, captured_at desc);

alter table public.sync_devices enable row level security;
alter table public.sync_capture_events enable row level security;

drop policy if exists sync_devices_owner_select on public.sync_devices;
create policy sync_devices_owner_select on public.sync_devices
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

drop policy if exists sync_devices_owner_insert on public.sync_devices;
create policy sync_devices_owner_insert on public.sync_devices
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists sync_devices_owner_update on public.sync_devices;
create policy sync_devices_owner_update on public.sync_devices
  for update to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()))
  with check (user_id = (select auth.uid()) or (select private.is_admin()));

drop policy if exists sync_capture_owner_select on public.sync_capture_events;
create policy sync_capture_owner_select on public.sync_capture_events
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

drop policy if exists sync_capture_owner_insert on public.sync_capture_events;
create policy sync_capture_owner_insert on public.sync_capture_events
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists sync_capture_admin_review on public.sync_capture_events;
create policy sync_capture_admin_review on public.sync_capture_events
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

grant select, insert, update on public.sync_devices to authenticated;
grant select, insert, update on public.sync_capture_events to authenticated;

comment on table public.sync_capture_events is
  'Unverified transaction evidence only. Never use as a wallet ledger until explicitly reviewed and processed by a separate idempotent accounting workflow.';
