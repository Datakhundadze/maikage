-- DTF „სამუშაო დაფა" shared between computers (owner 2026-12-11):
-- the board position of each queue item is stored on the item (was per-browser
-- localStorage), and the DTF tables stream changes so a second computer sees
-- uploads / sizes / positions without a refresh. Realtime respects the existing
-- admin-only RLS policies.
alter table public.dtf_items
  add column if not exists board_x numeric,
  add column if not exists board_y numeric;

do $$
declare t text;
begin
  foreach t in array array['dtf_items', 'dtf_jobs', 'dtf_sheets'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
