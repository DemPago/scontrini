import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  if (!req.headers.get('Authorization')) {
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
          { text: 'Analizza questo scontrino. Rispondi SOLO con JSON: {"importo":"numero es 12.50","data":"YYYY-MM-DD o null","categoria":"pranzo|cena|trasporto|hotel|altro","note":"descrizione generica del tipo di spesa es Pranzo, Cena, Biglietto treno, Taxi, Pernottamento, o null"}. Nessun testo aggiuntivo.' },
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
