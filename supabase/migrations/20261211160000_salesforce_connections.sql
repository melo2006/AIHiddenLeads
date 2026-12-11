-- Salesforce connections — the in-app credential store for the
-- Salesforce integration (2026-12-11, Ron's order: the connection
-- lives inside our own admin pages — visible, testable, swappable —
-- instead of only in server env vars).
--
-- One row per connected Salesforce org. The Consumer Key and Consumer
-- Secret are each AES-GCM encrypted by the salesforce-connections
-- edge function (see supabase/functions/_shared/salesforce-connections.ts);
-- only their last 4 characters are readable for display, and the
-- plaintext never leaves the server. Exactly one row may be active:
-- the voice proxy's Salesforce tool layer reads the ACTIVE row and
-- falls back to the SF_CONSUMER_KEY / SF_CONSUMER_SECRET env vars
-- only when no active row exists.
--
-- The table is service-role only: RLS is enabled with no policies, so
-- browsers never touch it directly — all access goes through the
-- salesforce-connections edge function (which enforces the RBAC
-- settings permission) or server-side readers using the service key.
--
-- NOTE for whoever ships this: function deploys usually run with
-- migrations skipped; apply this file through the deploy workflow
-- with migrations enabled (or the dashboard SQL Editor). The edge
-- function and the tool layer both degrade gracefully until it runs
-- (the function answers a clear "not set up yet" error; the tool
-- layer keeps using the env credential).

create table if not exists public.salesforce_connections (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  instance_url text not null,
  -- The External Client App's Run-As user (informational: the client
  -- credentials flow acts as this user; shown on the admin page so
  -- the connection record says whose authority it runs under).
  username text not null default '',
  key_ciphertext text not null,
  key_iv text not null,
  key_last4 text not null,
  secret_ciphertext text not null,
  secret_iv text not null,
  secret_last4 text not null,
  is_active boolean not null default false,
  last_test_at timestamptz,
  last_test_ok boolean,
  last_test_detail jsonb,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Exactly one active connection at a time.
create unique index if not exists salesforce_connections_one_active_uidx
  on public.salesforce_connections (is_active)
  where is_active;

alter table public.salesforce_connections enable row level security;
