-- Showroom funnel without link-checking robots (2026-12-02).
-- David's Instagram DM test: one real visit (ios-ig, ready in 2.6 s) and, within
-- 40 s, five desktop-chrome visits that each logged autoplay "refused" and a
-- video "Format error" (code 4) — Meta's link scanners (headless Chromium has
-- no H.264). Since 29.11 they were ~290 of 336 Meta "opens". A session whose
-- video failed with a format error and never became ready is not counted.
-- (Sessions before the diagnostics of 2026-12-02 carry no error event and stay in.)
CREATE OR REPLACE FUNCTION public.admin_showroom_funnel(p_days integer DEFAULT 14)
RETURNS TABLE (day date, source text, medium text, event text, sessions bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  RETURN QUERY
    SELECT (e.created_at AT TIME ZONE 'Asia/Tbilisi')::date,
           coalesce(e.source, 'direct'), coalesce(e.medium, ''), e.event,
           count(DISTINCT e.session_id)
      FROM public.showroom_events e
     WHERE e.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 90))
       AND NOT EXISTS (
         SELECT 1 FROM public.showroom_events b
          WHERE b.session_id = e.session_id
            AND b.event = 'error' AND b.detail ILIKE '%Format error%'
            AND NOT EXISTS (SELECT 1 FROM public.showroom_events r WHERE r.session_id = e.session_id AND r.event = 'ready'))
     GROUP BY 1, 2, 3, 4;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_showroom_funnel(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_showroom_funnel(integer) TO authenticated;

-- verify:
--   SELECT prosrc LIKE '%Format error%' FROM pg_proc WHERE proname = 'admin_showroom_funnel';
