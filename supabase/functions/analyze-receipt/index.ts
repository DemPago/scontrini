import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const CATEGORIES = ['colazione', 'pranzo', 'cena', 'treno_aereo', 'taxi', 'mezzi', 'parcheggio', 'hotel', 'altro'];
const MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'];
const MAX_BASE64 = 12_000_000; // circa 9 MB di file
const GEMINI_TIMEOUT_MS = 25_000;
const DEFAULT_MONTHLY_LIMIT = 200;

const PROMPT = `Analizza questo scontrino o ricevuta. Rispondi SOLO con JSON: {"importo":"numero es 12.50","data":"YYYY-MM-DD o null","categoria":"${CATEGORIES.join('|')}","note":"descrizione generica del tipo di spesa es Pranzo, Cena, Biglietto treno, Taxi, Pernottamento, o null"}. Nessun testo aggiuntivo.`;

const reply = (body: BodyInit | null, status: number) => new Response(body, { status, headers: CORS });

/** Tiene solo i campi attesi e li controlla: la risposta di Gemini non si inoltra così com'è. */
function sanitize(text: string): Record<string, string> | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  let raw: Record<string, unknown>;
  try { raw = JSON.parse(match[0]); } catch { return null; }

  const out: Record<string, string> = {};
  const amount = Number(String(raw.importo ?? '').replace(',', '.'));
  if (Number.isFinite(amount) && amount > 0 && amount < 100_000) out.importo = amount.toFixed(2);

  const date = String(raw.data ?? '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date))) out.data = date;

  const category = String(raw.categoria ?? '');
  out.categoria = CATEGORIES.includes(category) ? category : 'altro';

  const note = String(raw.note ?? '').trim().slice(0, 80);
  if (note && note !== 'null') out.note = note;

  return out.importo || out.data ? out : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  // Solo utenti loggati: la anon key è dentro l'app e non basta.
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '');
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: { user } } = await admin.auth.getUser(token ?? '');
  if (!token || !user) return reply('Unauthorized', 401);

  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) return reply('Server error', 500);

  const body = await req.json().catch(() => null);
  const base64 = typeof body?.base64 === 'string' ? body.base64 : '';
  const mimeType = typeof body?.mimeType === 'string' ? body.mimeType : 'image/jpeg';
  if (!base64 || base64.length > MAX_BASE64 || !MIME_TYPES.includes(mimeType)) return reply('Bad request', 400);

  // Limite mensile per utente; il valore si cambia in app_config senza un nuovo rilascio.
  const { data: config } = await admin.from('app_config').select('value').eq('key', 'ai_monthly_limit').maybeSingle();
  const limit = Number(config?.value) || DEFAULT_MONTHLY_LIMIT;
  const { data: used, error: quotaError } = await admin.rpc('ai_quota_take', { p_user: user.id, p_limit: limit });
  if (quotaError) { console.error('ai_quota_take', quotaError); return reply('Server error', 500); }
  if (used === null) return reply('Too Many Requests', 429);

  // Google conta ogni richiesta, anche se lo scontrino è illeggibile: si restituisce la lettura
  // solo se l'errore è dei loro server (5xx) o il tempo è scaduto, cioè nulla che l'utente possa provocare.
  const fail = async (status: number, refund = false) => {
    if (refund) await admin.rpc('ai_quota_refund', { p_user: user.id });
    return reply('Reading failed', status);
  };

  let geminiRes: Response;
  try {
    geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
        body: JSON.stringify({
          contents: [{ parts: [{ inline_data: { mime_type: mimeType, data: base64 } }, { text: PROMPT }] }],
          generationConfig: { temperature: 0.1 },
        }),
      },
    );
  } catch (error) {
    console.error('gemini fetch', error);
    return fail(504, true);
  }
  if (!geminiRes.ok) {
    console.error('gemini status', geminiRes.status);
    return fail(502, geminiRes.status >= 500);
  }

  const data = await geminiRes.json().catch(() => null);
  const reading = sanitize(data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '');
  if (!reading) return fail(502);

  // Stessa forma della risposta di Gemini: le versioni dell'app già installate la leggono così.
  return Response.json(
    { candidates: [{ content: { parts: [{ text: JSON.stringify(reading) }] } }] },
    { headers: CORS },
  );
});
