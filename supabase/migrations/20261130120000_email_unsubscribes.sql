-- EMAIL UNSUBSCRIBE (owner GO 2026-11-30): the New Year email (5–10.12) links to
-- maika.ge/unsubscribe. Visitors can only ADD their address through the
-- security-definer function below; nobody but admins can read the list.
CREATE TABLE IF NOT EXISTS public.email_unsubscribes (
  email      text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.email_unsubscribes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read email_unsubscribes" ON public.email_unsubscribes;
CREATE POLICY "Admins can read email_unsubscribes"
  ON public.email_unsubscribes FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE OR REPLACE FUNCTION public.unsubscribe_email(p_email text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE e text := lower(btrim(coalesce(p_email, '')));
BEGIN
  IF length(e) > 254 OR e !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' THEN
    RETURN false;
  END IF;
  INSERT INTO public.email_unsubscribes(email) VALUES (e) ON CONFLICT (email) DO NOTHING;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.unsubscribe_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.unsubscribe_email(text) TO anon, authenticated;

-- Verify:
--   SELECT relrowsecurity FROM pg_class WHERE relname='email_unsubscribes';
--   SELECT policyname, cmd FROM pg_policies WHERE tablename='email_unsubscribes';
--   SELECT proname, prosecdef FROM pg_proc WHERE proname='unsubscribe_email';
