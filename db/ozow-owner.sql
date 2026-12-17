-- Payments started through Ozow: add the owner and own-row read access.
--
-- Run this once in the Supabase SQL editor on the live project. The server
-- writes every payment row and needs the user_id column to record who paid and
-- to add the paid month. Billing reads only the signed-in person's own rows, so
-- the policy allows select of own rows and nothing else. Safe to run again.

alter table public.ozow_payments
  add column if not exists user_id uuid references auth.users (id) on delete set null;

create index if not exists ozow_payments_user
  on public.ozow_payments (user_id, created_at desc);

grant select on public.ozow_payments to authenticated;

drop policy if exists "read own payments" on public.ozow_payments;
create policy "read own payments" on public.ozow_payments
  for select to authenticated using (user_id = auth.uid());
