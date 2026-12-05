-- DTF sketch jobs (2026-12-05): one card per order read from Keti's sketch PDF
-- (walk-in / Messenger orders). Print files (dtf_items) link back via job_id so
-- the press operator sees which garment / colour / size each print goes on.
create table if not exists public.dtf_jobs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  source_name text,
  page int,
  sketch_path text,                 -- PNG crop of the card, bucket "dtf"
  product text,                     -- tshirt | hoodie | sweatshirt | longsleeve | kit | cap | other
  color text,
  quality text,                     -- model / brand / fabric as written on the sketch
  sizes jsonb not null default '[]',  -- [{size:"L", qty:12}, …]
  total_qty int,
  sides jsonb not null default '[]',  -- [{side:"front"|"back"|"sleeve", placement:"full"|"chest"|"neck"|"small"|"other", width_fraction?:number, note?:string}]
  client text,
  notes text,
  status text not null default 'open' check (status in ('open','done','archived')),
  ai jsonb                          -- raw AI reading, for debugging
);
alter table public.dtf_jobs enable row level security;
drop policy if exists "Admins manage dtf jobs" on public.dtf_jobs;
create policy "Admins manage dtf jobs" on public.dtf_jobs for all
  using (public.has_role(auth.uid(), 'admin'::app_role))
  with check (public.has_role(auth.uid(), 'admin'::app_role));
drop trigger if exists update_dtf_jobs_updated_at on public.dtf_jobs;
create trigger update_dtf_jobs_updated_at before update on public.dtf_jobs
  for each row execute function public.update_updated_at_column();
create index if not exists dtf_jobs_status_idx on public.dtf_jobs (status, created_at desc);

alter table public.dtf_items add column if not exists job_id uuid references public.dtf_jobs(id) on delete set null;
create index if not exists dtf_items_job_idx on public.dtf_items (job_id);
-- which side / size group of the job this print is ("<side index>:<group key>")
alter table public.dtf_items add column if not exists job_part text;
