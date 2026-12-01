-- 2026-12-01: why the Business Suite "ბოტმა უპასუხა" label could not be set
-- (Graph API stage + status + message). Diagnostic only.
ALTER TABLE public.social_contacts ADD COLUMN IF NOT EXISTS bot_label_error text;
