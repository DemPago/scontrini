-- Schema di produzione, rilevato dal database il 19/12/2026.
-- Serve a ricreare il progetto da zero; su un database esistente usare supabase/migrations/.
-- Restano alcune policy doppie e la colonna trips.user_id, non usata dall'app.

create table public.profiles (
  id uuid not null,
  email text not null,
  nome text not null,
  cognome text not null,
  created_at timestamp with time zone not null default now(),
  azienda text,
  constraint profiles_pkey PRIMARY KEY (id),
  constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE
);
alter table public.profiles enable row level security;

create table public.trips (
  id uuid not null default gen_random_uuid(),
  created_at timestamp with time zone not null default now(),
  name text not null,
  slug text not null,
  location text,
  year smallint,
  month smallint,
  event_name text,
  status text not null default 'open'::text,
  excel_url text,
  user_id uuid,
  owner text not null default 'demetrio'::text,
  start_date date,
  end_date date,
  sent_at timestamp with time zone,
  reimbursed_at timestamp with time zone,
  constraint trips_slug_key UNIQUE (slug),
  constraint trips_pkey PRIMARY KEY (id),
  constraint trips_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id),
  constraint trips_status_check CHECK ((status = ANY (ARRAY['open'::text, 'closed'::text])))
);
alter table public.trips enable row level security;

create table public.expenses (
  id uuid not null default gen_random_uuid(),
  created_at timestamp with time zone not null default now(),
  date date not null,
  amount numeric(10,2) not null,
  category text not null,
  notes text not null default ''::text,
  receipt_url text,
  receipt_path text,
  trip_id uuid,
  constraint expenses_pkey PRIMARY KEY (id),
  constraint expenses_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE,
  constraint expenses_category_check CHECK ((category = ANY (ARRAY['pranzo'::text, 'cena'::text, 'trasporto'::text, 'hotel'::text, 'altro'::text])))
);
alter table public.expenses enable row level security;

insert into storage.buckets (id, name, public) values ('exports', 'exports', 'f') on conflict do nothing;
insert into storage.buckets (id, name, public) values ('receipts', 'receipts', 'f') on conflict do nothing;

create policy "Aggiorna proprie spese" on public.expenses as permissive for update to public
  using ((trip_id IN ( SELECT trips.id
   FROM trips
  WHERE (trips.owner = (auth.uid())::text))));
create policy "Crea proprie spese" on public.expenses as permissive for insert to public
  with check ((trip_id IN ( SELECT trips.id
   FROM trips
  WHERE (trips.owner = (auth.uid())::text))));
create policy "Elimina proprie spese" on public.expenses as permissive for delete to public
  using ((trip_id IN ( SELECT trips.id
   FROM trips
  WHERE (trips.owner = (auth.uid())::text))));
create policy "Vedi proprie spese" on public.expenses as permissive for select to public
  using ((trip_id IN ( SELECT trips.id
   FROM trips
  WHERE (trips.owner = (auth.uid())::text))));
create policy "delete own expenses" on public.expenses as permissive for delete to public
  using ((EXISTS ( SELECT 1
   FROM trips
  WHERE ((trips.id = expenses.trip_id) AND (trips.user_id = auth.uid())))));
create policy "insert own expenses" on public.expenses as permissive for insert to public
  with check ((EXISTS ( SELECT 1
   FROM trips
  WHERE ((trips.id = expenses.trip_id) AND (trips.user_id = auth.uid())))));
create policy own_expenses on public.expenses as permissive for all to public
  using ((trip_id IN ( SELECT trips.id
   FROM trips
  WHERE (trips.owner = (auth.uid())::text))))
  with check ((trip_id IN ( SELECT trips.id
   FROM trips
  WHERE (trips.owner = (auth.uid())::text))));
create policy "select own expenses" on public.expenses as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM trips
  WHERE ((trips.id = expenses.trip_id) AND (trips.user_id = auth.uid())))));
create policy "update own expenses" on public.expenses as permissive for update to public
  using ((EXISTS ( SELECT 1
   FROM trips
  WHERE ((trips.id = expenses.trip_id) AND (trips.user_id = auth.uid())))));
create policy "Aggiorna proprio profilo" on public.profiles as permissive for update to public
  using ((auth.uid() = id));
create policy "Crea proprio profilo" on public.profiles as permissive for insert to public
  with check ((auth.uid() = id));
create policy "Vedi proprio profilo" on public.profiles as permissive for select to public
  using ((auth.uid() = id));
create policy "insert own" on public.profiles as permissive for insert to public
  with check ((auth.uid() = id));
create policy own_profile on public.profiles as permissive for all to public
  using ((id = auth.uid()))
  with check ((id = auth.uid()));
create policy "select own" on public.profiles as permissive for select to public
  using ((auth.uid() = id));
create policy "update own" on public.profiles as permissive for update to public
  using ((auth.uid() = id));
create policy "Aggiorna proprie trasferte" on public.trips as permissive for update to public
  using ((owner = (auth.uid())::text));
create policy "Crea proprie trasferte" on public.trips as permissive for insert to public
  with check ((owner = (auth.uid())::text));
create policy "Elimina proprie trasferte" on public.trips as permissive for delete to public
  using ((owner = (auth.uid())::text));
create policy "Vedi proprie trasferte" on public.trips as permissive for select to public
  using ((owner = (auth.uid())::text));
create policy "delete own trips" on public.trips as permissive for delete to public
  using ((auth.uid() = user_id));
create policy "insert own trips" on public.trips as permissive for insert to public
  with check ((auth.uid() = user_id));
create policy own_trips on public.trips as permissive for all to public
  using ((owner = (auth.uid())::text))
  with check ((owner = (auth.uid())::text));
create policy "select own trips" on public.trips as permissive for select to public
  using ((auth.uid() = user_id));
create policy "update own trips" on public.trips as permissive for update to public
  using ((auth.uid() = user_id));
create policy "Aggiorna export proprio" on storage.objects as permissive for update to authenticated
  using (((bucket_id = 'exports'::text) AND ((auth.uid())::text = (storage.foldername(name))[1])))
  with check (((bucket_id = 'exports'::text) AND ((auth.uid())::text = (storage.foldername(name))[1])));
create policy "Eliminazione scontrini propri" on storage.objects as permissive for delete to authenticated
  using (((bucket_id = 'receipts'::text) AND ((auth.uid())::text = (storage.foldername(name))[1])));
create policy "Lettura export proprio" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'exports'::text) AND ((auth.uid())::text = (storage.foldername(name))[1])));
create policy "Lettura scontrini propri" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'receipts'::text) AND ((auth.uid())::text = (storage.foldername(name))[1])));
create policy "Upload export proprio" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'exports'::text) AND ((auth.uid())::text = (storage.foldername(name))[1])));
create policy "Upload scontrini propri" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'receipts'::text) AND ((auth.uid())::text = (storage.foldername(name))[1])));
