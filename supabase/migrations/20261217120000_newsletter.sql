-- AI at Work newsletter (2026-12-17, Ron's go-ahead in the "Analyze new
-- business idea" chat): the free daily small-business AI use-case digest
-- ("AI at Work for Small Business") that funnels readers to the existing
-- AiHiddenLeads demo/offer.
--
-- Two tables:
--   newsletter_subscribers — one row per opted-in reader. Browsers never
--     touch this table directly: the public subscribe page writes through
--     the subscribe_to_newsletter RPC (SECURITY DEFINER, same pattern as
--     create_demo_lead). The admin Newsletter view reads it with the
--     signed-in (authenticated) session.
--   newsletter_issues — one row per sent issue, carrying the counts the
--     admin view reports (sent / opens / clicks / unsubscribes) plus the
--     attributed outcomes (demo starts / customers / revenue) and the
--     planned recipient count, so the admin table can show plan-vs-actual.
--     Rows are written by the sending process (service role) once sending
--     exists; until then the table is empty and the admin view shows an
--     honest empty state — no numbers are seeded or fabricated.
--
-- NOTE for whoever ships this: apply through the deploy workflow with
-- migrations enabled (or the dashboard SQL Editor), like the other
-- recent migrations. Nothing in this migration sends email.

create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  full_name text,
  business_name text,
  trade text,
  source text not null default 'ai-at-work-page',
  utm_source text,
  utm_medium text,
  utm_campaign text,
  status text not null default 'subscribed' check (status in ('subscribed', 'unsubscribed')),
  subscribed_at timestamptz not null default now(),
  unsubscribed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists newsletter_subscribers_status_idx
  on public.newsletter_subscribers (status, subscribed_at);

create table if not exists public.newsletter_issues (
  id uuid primary key default gen_random_uuid(),
  subject text not null,
  sent_at timestamptz not null default now(),
  planned_recipients integer,
  sent_count integer not null default 0,
  opens integer not null default 0,
  clicks integer not null default 0,
  unsubscribes integer not null default 0,
  demo_starts integer not null default 0,
  customers integer not null default 0,
  revenue numeric(10, 2) not null default 0,
  created_at timestamptz not null default now()
);

alter table public.newsletter_subscribers enable row level security;
alter table public.newsletter_issues enable row level security;

-- Admin app access (signed-in session), mirroring the leads grants.
grant select, insert, update, delete on public.newsletter_subscribers to authenticated;
grant select, insert, update, delete on public.newsletter_issues to authenticated;
grant all on public.newsletter_subscribers to service_role;
grant all on public.newsletter_issues to service_role;

create policy "Admins can manage newsletter subscribers"
  on public.newsletter_subscribers
  for all
  to authenticated
  using (true)
  with check (true);

create policy "Admins can manage newsletter issues"
  on public.newsletter_issues
  for all
  to authenticated
  using (true)
  with check (true);

-- Public subscribe path: the ONLY anonymous write, through this RPC.
-- Normalizes the email, rejects malformed addresses, and re-subscribing
-- an unsubscribed address flips it back to subscribed.
create or replace function public.subscribe_to_newsletter(
  _email text,
  _full_name text default null,
  _business_name text default null,
  _trade text default null,
  _source text default 'ai-at-work-page',
  _utm_source text default null,
  _utm_medium text default null,
  _utm_campaign text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  _subscriber_id uuid;
  _normalized text := lower(btrim(coalesce(_email, '')));
begin
  if _normalized !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'A valid email address is required';
  end if;

  insert into public.newsletter_subscribers (
    email, full_name, business_name, trade, source,
    utm_source, utm_medium, utm_campaign, status, subscribed_at, unsubscribed_at
  ) values (
    _normalized,
    nullif(btrim(coalesce(_full_name, '')), ''),
    nullif(btrim(coalesce(_business_name, '')), ''),
    nullif(btrim(coalesce(_trade, '')), ''),
    coalesce(nullif(btrim(coalesce(_source, '')), ''), 'ai-at-work-page'),
    nullif(btrim(coalesce(_utm_source, '')), ''),
    nullif(btrim(coalesce(_utm_medium, '')), ''),
    nullif(btrim(coalesce(_utm_campaign, '')), ''),
    'subscribed', now(), null
  )
  on conflict (email) do update set
    full_name = coalesce(excluded.full_name, public.newsletter_subscribers.full_name),
    business_name = coalesce(excluded.business_name, public.newsletter_subscribers.business_name),
    trade = coalesce(excluded.trade, public.newsletter_subscribers.trade),
    status = 'subscribed',
    subscribed_at = now(),
    unsubscribed_at = null,
    updated_at = now()
  returning id into _subscriber_id;

  return _subscriber_id;
end;
$$;

revoke all on function public.subscribe_to_newsletter(text, text, text, text, text, text, text, text) from public;
grant execute on function public.subscribe_to_newsletter(text, text, text, text, text, text, text, text) to anon;
grant execute on function public.subscribe_to_newsletter(text, text, text, text, text, text, text, text) to authenticated;
grant execute on function public.subscribe_to_newsletter(text, text, text, text, text, text, text, text) to service_role;
