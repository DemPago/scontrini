import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const MONTHS = 6;

// Cancella gli allegati delle trasferte inviate da più di 6 mesi. Senza {"dryRun": false} conta soltanto.
Deno.serve(async (req) => {
  const secret = Deno.env.get('CLEANUP_SECRET');
  if (!secret || req.headers.get('x-cleanup-secret') !== secret) {
    return new Response('Unauthorized', { status: 401 });
  }
  const dryRun = (await req.json().catch(() => ({}))).dryRun !== false;

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - MONTHS);

  const { data: trips, error } = await admin.from('trips')
    .select('id, owner, expenses(id, receipt_path, expense_attachments(path))')
    .eq('status', 'closed').lt('sent_at', cutoff.toISOString()).is('files_removed_at', null)
    .limit(100);
  if (error) return new Response(error.message, { status: 500 });

  let files = 0;
  try {
    for (const trip of trips) {
      // receipt_path è scritto dal client: si tocca solo la cartella del proprietario.
      const paths: string[] = trip.expenses
        .flatMap((e) => [e.receipt_path, ...e.expense_attachments.map((a) => a.path)])
        .filter((p): p is string => !!p && p.startsWith(`${trip.owner}/`) && !p.includes('..'));
      // Excel salvati sul server dalle versioni precedenti.
      const folder = `${trip.owner}/${trip.id}`;
      const { data: exports, error: listError } = await admin.storage.from('exports').list(folder);
      if (listError) throw listError;
      files += paths.length + exports.length;
      if (dryRun) continue;

      if (paths.length) {
        const { error } = await admin.storage.from('receipts').remove(paths);
        if (error) throw error;
      }
      if (exports.length) {
        const { error } = await admin.storage.from('exports').remove(exports.map((f) => `${folder}/${f.name}`));
        if (error) throw error;
      }
      const ids = trip.expenses.map((e) => e.id);
      if (ids.length) {
        const cleared = await admin.from('expenses').update({ receipt_path: null }).in('id', ids);
        if (cleared.error) throw cleared.error;
        const removed = await admin.from('expense_attachments').delete().in('expense_id', ids);
        if (removed.error) throw removed.error;
      }
      const marked = await admin.from('trips').update({ files_removed_at: new Date().toISOString() }).eq('id', trip.id);
      if (marked.error) throw marked.error;
    }
  } catch (e) {
    console.error('cleanup-files', e);
    return new Response('Server error', { status: 500 });
  }

  return Response.json({ dryRun, trips: trips.length, files });
});
