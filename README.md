# Scontrini

App Android per le note spese di trasferta: scatti lo scontrino, l'AI compila i campi, a fine viaggio invii Excel e scontrini via mail.

Expo / React Native, Supabase (autenticazione Google, database, storage, Edge Functions), Gemini per la lettura degli scontrini.

## Sviluppo

```bash
npm ci
cp .env.example .env   # URL e anon key del progetto Supabase
npx expo start         # serve una development build, non Expo Go
```

Prima di aprire una PR:

```bash
npx tsc --noEmit
npm run lint
```

## Backend

- `supabase/schema.sql`: schema di riferimento, per ricreare il progetto da zero.
- `supabase/migrations/`: modifiche applicate allo schema esistente.
- `supabase/functions/`: `analyze-receipt` (richiede il secret `GEMINI_API_KEY`) e `delete-account`.

Sul piano gratuito Supabase può mettere in pausa il progetto; il workflow `keep-alive` serve a evitarlo. Se fallisce, controlla che il progetto sia attivo.

## Rilascio

Il workflow **EAS Build & Submit Android** (avvio manuale) aumenta il `versionCode`, compila e carica sul test interno di Google Play. Richiede i secret `EXPO_TOKEN` e `GOOGLE_SERVICE_ACCOUNT_JSON`.

## Licenza

MIT
