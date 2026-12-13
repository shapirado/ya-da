-- Short receipt links: ya-da.vercel.app/r/<code> forwards to the Morning document.
create table if not exists public.receipt_links (
  code text primary key,
  document_id text not null unique,
  created_at timestamptz not null default now()
);
