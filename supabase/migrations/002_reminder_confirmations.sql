-- Reminders: a send counts only once it's confirmed (✓), and the class reminder day is a setting.
-- Safe to run whether or not reminder_log already exists.

create table if not exists public.reminder_log (
  id uuid primary key default gen_random_uuid(),
  payer_id text not null,
  sent_at timestamptz not null default now(),
  total numeric,
  message text
);

-- families without a payer are keyed 'child:<id>'
alter table public.reminder_log alter column payer_id type text;

-- 'opened' (WhatsApp opened / message copied, waiting for ✓ / ✗) | 'sent' | 'cancelled'; older rows count as sent
alter table public.reminder_log add column if not exists status text not null default 'sent';

-- day of the month a class month's reminders become due
alter table public.settings add column if not exists reminder_day integer not null default 5;
