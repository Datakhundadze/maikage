-- Order production tracking (2026-12-09).
--
-- WHY: two paid site orders (3.12) were accepted with „მივიღე" and then sat
-- unmade for days. After „მივიღე" every order stayed "in_production" forever
-- (45 of 45 since 26.11), so a finished order and a forgotten one looked the
-- same, and nobody could tell who accepted an order or when.
--
-- This records, for every status / payment change, who made it and when, and
-- stamps the two moments the admin list needs:
--   acked_at / acked_by_email — first move to in_production („მივიღე")
--   done_at  / done_by_email  — move to delivered / shipped („მზადაა / გაცემულია")
-- A trigger does it, so every path (RPC, edge functions, SQL) is covered and
-- the admin_update_order RPC stays untouched.

alter table public.orders
  add column if not exists acked_at timestamptz,
  add column if not exists acked_by_email text,
  add column if not exists done_at timestamptz,
  add column if not exists done_by_email text;

create table if not exists public.order_status_events (
  id bigserial primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  field text not null,            -- 'status' | 'payment_status'
  old_value text,
  new_value text,
  actor_id uuid,                  -- auth.uid(); null for service-role / edge functions
  actor_email text,
  created_at timestamptz not null default now()
);
create index if not exists order_status_events_order_idx
  on public.order_status_events (order_id, created_at);

alter table public.order_status_events enable row level security;
drop policy if exists "Admins read order status events" on public.order_status_events;
create policy "Admins read order status events" on public.order_status_events
  for select to authenticated
  using (public.has_role(auth.uid(), 'admin'::public.app_role));

create or replace function public.orders_log_status_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := nullif(auth.jwt() ->> 'email', '');
begin
  if new.status is distinct from old.status then
    insert into public.order_status_events (order_id, field, old_value, new_value, actor_id, actor_email)
    values (new.id, 'status', old.status, new.status, v_uid, v_email);

    if new.status = 'in_production' then
      if new.acked_at is null then
        new.acked_at := now();
        new.acked_by_email := v_email;
      end if;
      -- Sent back to production after „მზადაა": it is open again.
      new.done_at := null;
      new.done_by_email := null;
    elsif new.status in ('delivered', 'shipped') and new.done_at is null then
      new.done_at := now();
      new.done_by_email := v_email;
    end if;
  end if;

  if new.payment_status is distinct from old.payment_status then
    insert into public.order_status_events (order_id, field, old_value, new_value, actor_id, actor_email)
    values (new.id, 'payment_status', old.payment_status, new.payment_status, v_uid, v_email);
  end if;

  return new;
end;
$$;

drop trigger if exists orders_log_status_change on public.orders;
create trigger orders_log_status_change
  before update on public.orders
  for each row execute function public.orders_log_status_change();
