import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const PAGE = 100;

// Elenca ricorsivamente i file sotto un prefisso (le cartelle hanno id null).
async function listFiles(admin: SupabaseClient, bucket: string, prefix: string): Promise<string[]> {
  const files: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: PAGE, offset });
    if (error) throw error;
    for (const item of data) {
      const path = `${prefix}/${item.name}`;
      if (item.id) files.push(path);
      else files.push(...await listFiles(admin, bucket, path));
    }
    if (data.length < PAGE) return files;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: CORS });

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // L'utente da eliminare è solo quello del token, mai un id passato dal client.
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '');
  const { data: { user }, error: authError } = await admin.auth.getUser(token ?? '');
  if (!token || authError || !user) return new Response('Unauthorized', { status: 401, headers: CORS });

  try {
    for (const bucket of ['receipts', 'exports']) {
      const files = await listFiles(admin, bucket, user.id);
      for (let i = 0; i < files.length; i += PAGE) {
        const { error } = await admin.storage.from(bucket).remove(files.slice(i, i + PAGE));
        if (error) throw error;
      }
    }
    // Le spese si eliminano in cascata con le trasferte, il profilo con l'utente.
    const { error: tripsError } = await admin.from('trips').delete()
      // user_id è una colonna non usata dall'app, ma ha una FK su auth.users.
      .or(`owner.eq.${user.id},user_id.eq.${user.id}`);
    if (tripsError) throw tripsError;
    const { error: userError } = await admin.auth.admin.deleteUser(user.id);
    if (userError) throw userError;
  } catch (error) {
    console.error('delete-account', error);
    return new Response('Server error', { status: 500, headers: CORS });
  }

  return new Response(null, { status: 204, headers: CORS });
});
