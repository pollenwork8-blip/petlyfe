/**
 * Payments started through Ozow.
 *
 * The server writes every row and reads it back; no browser may touch it. The
 * table has row level security on and no policies, so only the service key can
 * use it. That keeps a customer from marking their own order paid.
 */
create table if not exists public.ozow_payments (
  reference text primary key,
  amount numeric(10, 2) not null check (amount > 0),
  /** What the customer bought, e.g. the collar colour. */
  detail text not null default '',
  /** New, Pending, Complete, Cancelled, Error or Abandoned. */
  status text not null default 'New',
  transaction_id text not null default '',
  is_test boolean not null default false,
  status_message text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.ozow_payments enable row level security;

revoke all on public.ozow_payments from anon, authenticated;
grant all on public.ozow_payments to service_role;
