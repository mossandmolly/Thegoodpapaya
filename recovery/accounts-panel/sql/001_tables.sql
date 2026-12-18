-- accounts-recon tables (applied 18 Dec 2026 as migration accounts_recon_tables). Service role only.
create table if not exists public.recon_settings (
  id int primary key default 1 check (id = 1),
  live boolean not null default false,           -- false = test mode: no Zoho/orders writes, no links made
  panel_pin text not null default substr(md5(random()::text), 1, 6),
  owner_key text not null default substr(md5(random()::text), 1, 12),
  include_today boolean not null default false,  -- remind for today's invoices too?
  min_age_minutes int not null default 10,       -- ignore payments younger than this (webhook gets first go)
  first_run_days int not null default 3,
  msg_template text not null default E'Hello! Kindly view and pay your invoice of *₹{amount}* on thegoodpapaya.com. Here''s the payment link:\n{link}',
  last_payment_ts bigint,
  updated_at timestamptz default now()
);
insert into public.recon_settings (id) values (1) on conflict do nothing;

create table if not exists public.recon_runs (
  id bigserial primary key, started_at timestamptz default now(), finished_at timestamptz,
  trigger text, live boolean, summary jsonb, error text
);
create table if not exists public.recon_payments (
  payment_id text primary key, paid_at timestamptz, amount numeric, vpa text, contact text, kind text, notes jsonb,
  outcome text,  -- applied | would_apply | already_paid | unmatched | no_due | error | resolved
  sales_order_ids text[], invoice_numbers text[], applied_amount numeric, note text, suggestion jsonb,
  first_run timestamptz default now(), last_run bigint, resolved_by text, updated_at timestamptz default now()
);
create index if not exists recon_payments_outcome_idx on public.recon_payments (outcome, paid_at desc);
create table if not exists public.reminder_skip (
  customer_key text primary key, customer_name text, reason text, added_by text, added_at timestamptz default now()
);
create table if not exists public.reminder_log (
  id bigserial primary key, customer_key text, customer_name text,
  action text check (action in ('sent','hold','unhold','skip','unskip','link')),
  amount numeric, invoice_numbers text[], note text, by_name text, at timestamptz default now()
);
create index if not exists reminder_log_key_idx on public.reminder_log (customer_key, at desc);
alter table public.recon_settings enable row level security;
alter table public.recon_runs enable row level security;
alter table public.recon_payments enable row level security;
alter table public.reminder_skip enable row level security;
alter table public.reminder_log enable row level security;
revoke all on public.recon_settings, public.recon_runs, public.recon_payments, public.reminder_skip, public.reminder_log from anon, authenticated;
