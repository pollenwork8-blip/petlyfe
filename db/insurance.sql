-- Insurance-ready claims: one row per claim, and one row per document it holds.
--
-- The app keeps claims on the device with the rest of the pet's records, and
-- this schema is the server side for them. A pet lives inside the account's
-- saved document, not in a table of its own, so `pet_id` holds the app's pet id
-- (for example "pet-1") and cannot be a foreign key. `user_id` is the account,
-- and every row is private to it.
--
-- Run this file in the Supabase SQL editor.

create table if not exists public.insurance_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  pet_id text not null,
  status text not null default 'draft' check (status in ('draft', 'ready')),
  insurer text not null default '',
  policy text not null default '',
  treatment_date date,
  symptom_date date,
  visit_type text not null default 'Illness',
  amount numeric(12, 2),
  paid_by text not null default 'owner' check (paid_by in ('owner', 'vet')),
  practice text not null default '',
  vet_reg text not null default '',
  preauth text not null default '',
  meds boolean not null default false,
  window_days int not null default 90 check (window_days > 0),
  created timestamptz not null default now(),
  updated timestamptz not null default now()
);

create index if not exists insurance_claims_user_idx
  on public.insurance_claims (user_id, pet_id, updated desc);

-- One row per checklist item. `kind` is the rule the app applied, so a rule
-- added to the app later needs no schema change.
create table if not exists public.insurance_claim_items (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.insurance_claims (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  file_name text not null default '',
  file_type text not null default '',
  file_path text not null default '',
  checked boolean not null default false,
  created timestamptz not null default now()
);

create index if not exists insurance_claim_items_claim_idx
  on public.insurance_claim_items (claim_id);

alter table public.insurance_claims enable row level security;
alter table public.insurance_claim_items enable row level security;

grant select, insert, update, delete on public.insurance_claims to authenticated;
grant select, insert, update, delete on public.insurance_claim_items to authenticated;
grant select, insert, update, delete on public.insurance_claims to service_role;
grant select, insert, update, delete on public.insurance_claim_items to service_role;

-- An account reads and writes only its own claims.
create policy "own claims" on public.insurance_claims
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "own claim items" on public.insurance_claim_items
  for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.insurance_claims claim
      where claim.id = claim_id and claim.user_id = auth.uid()
    )
  );
