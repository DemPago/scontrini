-- Chiude l'accesso ai file altrui: ogni utente lavora solo in {user_id}/...
begin;

drop policy if exists "allow all receipts"               on storage.objects;
drop policy if exists "upload receipts auth"             on storage.objects;
drop policy if exists "Upload export utente autenticato" on storage.objects;
drop policy if exists "upload exports public auth"       on storage.objects;
drop policy if exists "update exports public auth"       on storage.objects;

create policy "Upload export proprio" on storage.objects for insert to authenticated
  with check (bucket_id = 'exports' and auth.uid()::text = (storage.foldername(name))[1]);

-- L'app rigenera l'Excel con upsert, quindi serve anche l'update.
create policy "Aggiorna export proprio" on storage.objects for update to authenticated
  using      (bucket_id = 'exports' and auth.uid()::text = (storage.foldername(name))[1])
  with check (bucket_id = 'exports' and auth.uid()::text = (storage.foldername(name))[1]);

commit;
