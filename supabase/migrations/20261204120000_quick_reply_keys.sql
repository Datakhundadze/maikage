-- QUICK REPLIES (owner 2026-12-04): conversations that get Messenger quick
-- replies (colour swatches / sizes) and are answered at any hour — the owner's
-- own chat while testing. Applied by hand on 2026-12-04.
ALTER TABLE public.social_bot_settings ADD COLUMN IF NOT EXISTS quick_reply_keys text[] NOT NULL DEFAULT '{}';
