import * as Sentry from '@sentry/react-native';

// Il DSN non è un segreto: identifica solo dove inviare le segnalazioni (regione UE).
const DSN = 'https://2468579d5fb5a4931c3e62351cae1ad3@o4512646921846785.ingest.de.sentry.io/4512646927876176';

/**
 * Segnalazione dei crash. Solo errori: niente dati personali, tracce, registrazioni
 * dello schermo o contenuto di scontrini e spese.
 */
Sentry.init({
  dsn: DSN,
  enabled: !__DEV__,
  sendDefaultPii: false,
  tracesSampleRate: 0,
  attachScreenshot: false,
  attachViewHierarchy: false,
  beforeSend(event) {
    // Nessun utente, indirizzo IP o dati delle richieste: solo l'errore e il telefono.
    delete event.user;
    delete event.request;
    return event;
  },
  beforeBreadcrumb(breadcrumb) {
    // Le richieste di rete e i testi digitati non servono e possono contenere dati.
    if (breadcrumb.category === 'xhr' || breadcrumb.category === 'fetch' || breadcrumb.category === 'ui.input') return null;
    return breadcrumb;
  },
});
