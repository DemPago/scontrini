-- Solo colonne nuove e facoltative: le versioni già installate dell'app non se ne accorgono.
alter table public.trips
  add column if not exists start_date    date,
  add column if not exists end_date      date,
  add column if not exists sent_at       timestamptz,
  add column if not exists reimbursed_at timestamptz;
