-- LIVE BOT FACTS + UNKNOWN QUESTIONS (owner GO 2026-12-02).
-- bot_facts: owner-confirmed facts every bot reads on each message
--   (gemini-proxy botFacts.ts, cached 60 s) — no redeploy needed to teach it.
-- bot_unknown_questions: questions a bot could not answer (maika-unknown block),
--   reviewed daily; the answer becomes a bot_facts row.
-- Admin-only via RLS; the edge function uses the service role.

CREATE TABLE IF NOT EXISTS public.bot_facts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fact       text NOT NULL CHECK (char_length(fact) BETWEEN 3 AND 600),
  scope      text NOT NULL DEFAULT 'all' CHECK (scope IN ('all', 'site', 'dm', 'email')),
  active     boolean NOT NULL DEFAULT true,
  note       text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bot_unknown_questions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel    text NOT NULL CHECK (char_length(channel) <= 32),
  session_id text CHECK (char_length(session_id) <= 200),
  question   text NOT NULL CHECK (char_length(question) <= 400),
  bot_reply  text CHECK (char_length(bot_reply) <= 1200),
  status     text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'ignored')),
  fact_id    uuid REFERENCES public.bot_facts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.bot_facts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_unknown_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admins manage bot facts" ON public.bot_facts;
CREATE POLICY "admins manage bot facts" ON public.bot_facts FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "admins manage unknown questions" ON public.bot_unknown_questions;
CREATE POLICY "admins manage unknown questions" ON public.bot_unknown_questions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE INDEX IF NOT EXISTS bot_facts_active_idx ON public.bot_facts (active, created_at);
CREATE INDEX IF NOT EXISTS bot_unknown_questions_status_idx ON public.bot_unknown_questions (status, created_at DESC);

-- verify:
--   SELECT tablename, policyname FROM pg_policies WHERE tablename IN ('bot_facts','bot_unknown_questions');
--   SELECT relrowsecurity FROM pg_class WHERE relname IN ('bot_facts','bot_unknown_questions');
