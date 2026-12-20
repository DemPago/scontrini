-- Solo aggiunte: la versione 11 dell'app continua a funzionare.
begin;

alter table public.expenses drop constraint if exists expenses_category_check;
-- "trasporto" resta per le spese già registrate e per le versioni precedenti.
alter table public.expenses add constraint expenses_category_check check (category in (
  'colazione','pranzo','cena','treno_aereo','taxi','mezzi','parcheggio','auto','hotel','altro','trasporto'));
alter table public.expenses
  add column if not exists km      numeric(8,1),
  add column if not exists km_rate numeric(6,3);

alter table public.trips
  add column if not exists manager          text,
  add column if not exists origin           text,
  add column if not exists files_removed_at timestamptz;

-- Il primo allegato resta in expenses.receipt_path; qui stanno quelli in più.
create table if not exists public.expense_attachments (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  path       text not null
);
create index if not exists expense_attachments_expense_id on public.expense_attachments (expense_id);
alter table public.expense_attachments enable row level security;
create policy "Propri allegati" on public.expense_attachments for all to authenticated
  using (exists (
    select 1 from public.expenses e join public.trips t on t.id = e.trip_id
    where e.id = expense_id and t.owner = auth.uid()::text))
  with check (
    split_part(path, '/', 1) = auth.uid()::text and exists (
    select 1 from public.expenses e join public.trips t on t.id = e.trip_id
    where e.id = expense_id and t.owner = auth.uid()::text));

create table if not exists public.user_settings (
  user_id         uuid primary key references auth.users(id) on delete cascade,
  limit_colazione numeric(8,2),
  limit_pranzo    numeric(8,2),
  limit_cena      numeric(8,2),
  limit_hotel     numeric(8,2),
  car_model       text,
  km_rate         numeric(6,3)
);
alter table public.user_settings enable row level security;
create policy "Proprie impostazioni" on public.user_settings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

commit;
