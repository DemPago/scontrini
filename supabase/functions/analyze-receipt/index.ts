import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  // Solo utenti loggati: la anon key è dentro l'app e non basta.
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '');
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
  const { data: { user } } = await supabase.auth.getUser(token ?? '');
  if (!token || !user) {
    return new Response('Unauthorized', { status: 401, headers: CORS });
  }

  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) return new Response('Server error', { status: 500, headers: CORS });

  const { base64, mimeType } = await req.json();

  const geminiRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [
          { inline_data: { mime_type: mimeType ?? 'image/jpeg', data: base64 } },
          { text: 'Analizza questo scontrino. Rispondi SOLO con JSON: {"importo":"numero es 12.50","data":"YYYY-MM-DD o null","categoria":"colazione|pranzo|cena|treno_aereo|taxi|mezzi|parcheggio|hotel|altro","note":"descrizione generica del tipo di spesa es Pranzo, Cena, Biglietto treno, Taxi, Pernottamento, o null"}. Nessun testo aggiuntivo.' },
        ]}],
        generationConfig: { temperature: 0.1 },
      }),
    }
  );

  const body = await geminiRes.text();
  return new Response(body, {
    status: geminiRes.status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
});
