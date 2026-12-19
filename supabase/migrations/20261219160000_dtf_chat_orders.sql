-- DTF „ჩატის შეკვეთები" (2026-12-19).
-- The operator confirms a Messenger / Instagram order with the saved reply
-- „შეკვეთა მიღებულია". The admin DTF page lists those conversations straight
-- from social_messages (admin SELECT policy already exists); this table only
-- remembers which confirmations have been handled (files queued, or dismissed)
-- so they leave the list. social_messages itself is never written.
create table if not exists public.dtf_chat_orders (
  meta_message_id text primary key,
  conversation_key text not null,
  action text not null default 'done' check (action in ('done', 'dismissed')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.dtf_chat_orders enable row level security;
drop policy if exists "Admins manage dtf chat orders" on public.dtf_chat_orders;
create policy "Admins manage dtf chat orders" on public.dtf_chat_orders for all
  using (public.has_role(auth.uid(), 'admin'::app_role))
  with check (public.has_role(auth.uid(), 'admin'::app_role));
