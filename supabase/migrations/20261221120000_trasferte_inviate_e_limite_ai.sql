-- Solo aggiunte: le versioni già installate dell'app continuano a funzionare.
-- 1) Una trasferta inviata non si modifica più. 2) Limite mensile alle letture con l'AI.
begin;

-- ---------------------------------------------------------------------------
-- 1) Trasferte inviate bloccate
-- Dal client (auth.uid() valorizzato) non si possono più cambiare la trasferta, le sue spese e i loro allegati.
-- Restano possibili l'eliminazione dell'intera trasferta e gli interventi del server (pulizia dei file, eliminazione account).
-- ---------------------------------------------------------------------------
create or replace function public.block_closed_trip_changes() returns trigger
language plpgsql as $$
declare
  v_status text;
begin
  if auth.uid() is null then
    return new;
  end if;

  if tg_table_name = 'trips' then
    v_status := old.status;
  elsif tg_table_name = 'expenses' then
    select status into v_status from public.trips where id = new.trip_id;
  else
    select t.status into v_status
    from public.expenses e join public.trips t on t.id = e.trip_id
    where e.id = new.expense_id;
  end if;

  if v_status = 'closed' then
    raise exception 'La trasferta è stata inviata e non si può modificare.';
  end if;
  return new;
end;
$$;

drop trigger if exists trips_inviate_bloccate on public.trips;
create trigger trips_inviate_bloccate before update on public.trips
  for each row execute function public.block_closed_trip_changes();

drop trigger if exists expenses_inviate_bloccate on public.expenses;
create trigger expenses_inviate_bloccate before insert or update on public.expenses
  for each row execute function public.block_closed_trip_changes();

drop trigger if exists allegati_inviati_bloccati on public.expense_attachments;
create trigger allegati_inviati_bloccati before insert or update on public.expense_attachments
  for each row execute function public.block_closed_trip_changes();

-- ---------------------------------------------------------------------------
-- 2) Limite mensile alle letture con l'AI
-- Il valore sta in app_config e si cambia senza un nuovo rilascio:
--   update public.app_config set value = '300' where key = 'ai_monthly_limit';
-- ---------------------------------------------------------------------------
create table if not exists public.app_config (
  key   text primary key,
  value text not null
);
alter table public.app_config enable row level security;
create policy "Configurazione leggibile" on public.app_config for select to authenticated using (true);
insert into public.app_config (key, value) values ('ai_monthly_limit', '200') on conflict (key) do nothing;

create table if not exists public.ai_usage (
  user_id uuid    not null references auth.users(id) on delete cascade,
  month   date    not null,
  used    integer not null default 0 check (used >= 0),
  primary key (user_id, month)
);
alter table public.ai_usage enable row level security;
create policy "Proprio consumo" on public.ai_usage for select to authenticated using (user_id = auth.uid());

-- Prenota una lettura: restituisce quante ne sono state usate nel mese, o null se il limite è raggiunto.
create or replace function public.ai_quota_take(p_user uuid, p_limit integer) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_used integer;
begin
  if p_limit < 1 then
    return null;
  end if;
  insert into public.ai_usage (user_id, month, used)
  values (p_user, date_trunc('month', now() at time zone 'utc')::date, 1)
  on conflict (user_id, month) do update set used = public.ai_usage.used + 1
    where public.ai_usage.used < p_limit
  returning used into v_used;
  return v_used;
end;
$$;

-- Restituisce una lettura prenotata che poi non è riuscita.
create or replace function public.ai_quota_refund(p_user uuid) returns void
language sql security definer set search_path = public as $$
  update public.ai_usage set used = greatest(used - 1, 0)
  where user_id = p_user and month = date_trunc('month', now() at time zone 'utc')::date;
$$;

revoke all on function public.ai_quota_take(uuid, integer) from public, anon, authenticated;
revoke all on function public.ai_quota_refund(uuid) from public, anon, authenticated;
grant execute on function public.ai_quota_take(uuid, integer) to service_role;
grant execute on function public.ai_quota_refund(uuid) to service_role;

commit;
