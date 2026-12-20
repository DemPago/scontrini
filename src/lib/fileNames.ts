import { Trip } from './supabase';

// Il trattino unisce le parole di un campo; l'underscore separa i campi.
const field = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** Es: 2026-12_Roma_CodeEmotion_FerraroD — usato per Excel, allegati e oggetto della mail. */
export function reportName(trip: Trip, user: { nome: string; cognome: string }): string {
  return [
    `${trip.year}-${String(trip.month).padStart(2, '0')}`,
    field(trip.location),
    field(trip.event_name ?? ''),
    field(user.cognome) + field(user.nome).charAt(0).toUpperCase(),
  ].filter(Boolean).join('_');
}
