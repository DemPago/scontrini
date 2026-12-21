-- Solo la data di rimborso si può cambiare su una trasferta già inviata; tutto il resto resta bloccato.
begin;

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
    -- Segnare o annullare il rimborso non modifica la nota spese inviata.
    if v_status = 'closed' and (to_jsonb(new) - 'reimbursed_at') = (to_jsonb(old) - 'reimbursed_at') then
      return new;
    end if;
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

commit;
