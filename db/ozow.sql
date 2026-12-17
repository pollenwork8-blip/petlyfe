/**
 * Payments started through Ozow.
 *
 * The server writes every row. A signed-in person may read only their own rows,
 * so Billing can show their payments; nobody can mark their own payment paid.
 * Run this file in the Supabase SQL editor.
 */
create table if not exists public.ozow_payments (
  reference text primary key,
  user_id uuid references auth.users (id) on delete set null,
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

-- A table made by an older version of this file has no owner column yet.
alter table public.ozow_payments
  add column if not exists user_id uuid references auth.users (id) on delete set null;
create index if not exists ozow_payments_user
  on public.ozow_payments (user_id, created_at desc);

alter table public.ozow_payments enable row level security;

revoke all on public.ozow_payments from anon, authenticated;
grant select on public.ozow_payments to authenticated;
grant all on public.ozow_payments to service_role;

drop policy if exists "read own payments" on public.ozow_payments;
create policy "read own payments" on public.ozow_payments
  for select to authenticated using (user_id = auth.uid());
