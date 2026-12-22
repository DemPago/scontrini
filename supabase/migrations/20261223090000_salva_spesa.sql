-- Salvataggio di una spesa e dei suoi allegati in un'unica transazione.
-- Chiamandola due volte con lo stesso id (un nuovo tentativo) non si crea un doppione.
-- Solo aggiunte: le versioni precedenti dell'app continuano a funzionare.
begin;

create or replace function public.save_expense(
  p_id      uuid,
  p_trip_id uuid,
  p_row     jsonb,
  p_paths   text[]
) returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id    uuid;
  v_extra text[] := coalesce(p_paths[2:], '{}');
begin
  -- I permessi (RLS) e il blocco delle trasferte inviate valgono come per le scritture normali.
  insert into public.expenses (id, trip_id, date, amount, category, notes, receipt_path, km, km_rate)
  values (
    p_id, p_trip_id,
    (p_row->>'date')::date,
    (p_row->>'amount')::numeric,
    p_row->>'category',
    coalesce(p_row->>'notes', ''),
    p_paths[1],
    nullif(p_row->>'km', '')::numeric,
    nullif(p_row->>'km_rate', '')::numeric
  )
  on conflict (id) do update set
    date         = excluded.date,
    amount       = excluded.amount,
    category     = excluded.category,
    notes        = excluded.notes,
    receipt_path = excluded.receipt_path,
    km           = excluded.km,
    km_rate      = excluded.km_rate
  returning id into v_id;

  delete from public.expense_attachments
  where expense_id = v_id and not (path = any(v_extra));

  insert into public.expense_attachments (expense_id, path)
  select v_id, p
  from unnest(v_extra) as p
  where not exists (
    select 1 from public.expense_attachments a where a.expense_id = v_id and a.path = p
  );

  return v_id;
end;
$$;

revoke all on function public.save_expense(uuid, uuid, jsonb, text[]) from public, anon;
grant execute on function public.save_expense(uuid, uuid, jsonb, text[]) to authenticated;

commit;
