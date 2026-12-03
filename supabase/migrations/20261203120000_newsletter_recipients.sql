-- NEWSLETTER queue (2026-12-03): recipients of an e-mail campaign. Read and
-- updated only by the email-bot edge function (service role) for the Gmail
-- mailing script; admins can read it. Applied by hand on 2026-12-03.
CREATE TABLE IF NOT EXISTS public.newsletter_recipients (
  campaign   text NOT NULL,
  email      text NOT NULL,
  source     text,
  status     text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed','skipped')),
  sent_at    timestamptz,
  error      text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (campaign, email)
);
ALTER TABLE public.newsletter_recipients ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admins read newsletter_recipients" ON public.newsletter_recipients;
CREATE POLICY "admins read newsletter_recipients" ON public.newsletter_recipients FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE INDEX IF NOT EXISTS newsletter_recipients_pending_idx ON public.newsletter_recipients (campaign, status);
