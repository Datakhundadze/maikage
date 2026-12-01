-- E-mail bot log (2026-12-01). One row per customer e-mail the bot looked at.
-- No e-mail bodies: category, whether a draft was made, the bot's note for the
-- owner and a proposed invoice (lines only). Written by the email-bot edge
-- function with the service role; admins can read.
CREATE TABLE IF NOT EXISTS public.email_bot_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id text NOT NULL,
  message_id text NOT NULL UNIQUE,
  category text NOT NULL,
  has_reply boolean NOT NULL DEFAULT false,
  note text,
  invoice jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_bot_log_created_at_idx ON public.email_bot_log (created_at DESC);
ALTER TABLE public.email_bot_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins can read email_bot_log" ON public.email_bot_log;
CREATE POLICY "Admins can read email_bot_log" ON public.email_bot_log
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
