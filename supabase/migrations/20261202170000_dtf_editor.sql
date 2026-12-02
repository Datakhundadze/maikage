-- DTF editor ("მინი ქორელი"): print queue + 28 cm sheets + private files bucket.
--
-- ⚠️ APPLY MANUALLY in the Lovable SQL Editor — Lovable does NOT auto-apply
-- migrations; this file is the repo record.
--
-- WHAT
--   dtf_items   one print file in the DTF queue (site order side, manual upload,
--               or a photo from the social inbox), with its print size in cm.
--   dtf_sheets  one 28 cm-wide sheet laid out in the admin editor; layout jsonb
--               = [{ item_id, x_cm, y_cm, w_cm, h_cm, rotation, copy }]. When an
--               admin presses "send to print" status -> 'ready'; the shop PC
--               agent renders it (TIFF for MainTop now, PRN for PrintExp later)
--               and sets 'done' / 'error'.
--   dtf_agent_keys  SHA-256 hashes of the shop-PC agent's API key. No policy:
--               only the service role (the dtf-agent edge function) reads it.
--   bucket dtf  PRIVATE. Admins read/write through the client; the agent gets
--               signed URLs from the dtf-agent edge function.
--
-- WHO: admins only (has_role(auth.uid(),'admin')). No anon access anywhere.

CREATE TABLE IF NOT EXISTS public.dtf_sheets (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  created_by    uuid DEFAULT auth.uid(),
  name          text,
  width_cm      numeric(6,2) NOT NULL DEFAULT 28,
  length_cm     numeric(7,2) NOT NULL DEFAULT 100,
  gap_mm        numeric(5,2) NOT NULL DEFAULT 5,
  layout        jsonb NOT NULL DEFAULT '[]'::jsonb,
  status        text NOT NULL DEFAULT 'draft'
                CHECK (status IN ('draft','ready','processing','done','error')),
  output_format text NOT NULL DEFAULT 'tiff' CHECK (output_format IN ('tiff','prn')),
  output_name   text,
  error         text,
  sent_at       timestamptz,
  processed_at  timestamptz
);

CREATE TABLE IF NOT EXISTS public.dtf_items (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  created_by  uuid DEFAULT auth.uid(),
  source      text NOT NULL CHECK (source IN ('order','upload','social')),
  order_id    uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  side        text CHECK (side IN ('front','back')),
  label       text,
  file_path   text NOT NULL,
  width_px    integer,
  height_px   integer,
  width_cm    numeric(6,2) NOT NULL CHECK (width_cm > 0 AND width_cm <= 28),
  height_cm   numeric(7,2) NOT NULL CHECK (height_cm > 0 AND height_cm <= 100),
  rotation    smallint NOT NULL DEFAULT 0 CHECK (rotation IN (0,90,180,270)),
  qty         integer NOT NULL DEFAULT 1 CHECK (qty BETWEEN 1 AND 500),
  status      text NOT NULL DEFAULT 'queued'
              CHECK (status IN ('queued','placed','printed','archived')),
  sheet_id    uuid REFERENCES public.dtf_sheets(id) ON DELETE SET NULL,
  notes       text
);

-- one queue entry per order side (re-adding the same order is a no-op)
CREATE UNIQUE INDEX IF NOT EXISTS dtf_items_order_side_uniq
  ON public.dtf_items (order_id, side) WHERE source = 'order' AND order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS dtf_items_status_idx ON public.dtf_items (status, created_at DESC);
CREATE INDEX IF NOT EXISTS dtf_sheets_status_idx ON public.dtf_sheets (status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.dtf_agent_keys (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at   timestamptz NOT NULL DEFAULT now(),
  label        text NOT NULL,
  key_sha256   text NOT NULL UNIQUE,
  revoked      boolean NOT NULL DEFAULT false,
  last_used_at timestamptz
);

DROP TRIGGER IF EXISTS dtf_items_updated_at ON public.dtf_items;
CREATE TRIGGER dtf_items_updated_at BEFORE UPDATE ON public.dtf_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
DROP TRIGGER IF EXISTS dtf_sheets_updated_at ON public.dtf_sheets;
CREATE TRIGGER dtf_sheets_updated_at BEFORE UPDATE ON public.dtf_sheets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.dtf_items      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dtf_sheets     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dtf_agent_keys ENABLE ROW LEVEL SECURITY;   -- no policies: service role only

DROP POLICY IF EXISTS "Admins manage dtf items" ON public.dtf_items;
CREATE POLICY "Admins manage dtf items" ON public.dtf_items
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "Admins manage dtf sheets" ON public.dtf_sheets;
CREATE POLICY "Admins manage dtf sheets" ON public.dtf_sheets
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('dtf', 'dtf', false, 104857600, ARRAY['image/png'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Admins read dtf files" ON storage.objects;
CREATE POLICY "Admins read dtf files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'dtf' AND public.has_role(auth.uid(), 'admin'::public.app_role));
DROP POLICY IF EXISTS "Admins upload dtf files" ON storage.objects;
CREATE POLICY "Admins upload dtf files" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'dtf' AND public.has_role(auth.uid(), 'admin'::public.app_role));
DROP POLICY IF EXISTS "Admins update dtf files" ON storage.objects;
CREATE POLICY "Admins update dtf files" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'dtf' AND public.has_role(auth.uid(), 'admin'::public.app_role));
DROP POLICY IF EXISTS "Admins delete dtf files" ON storage.objects;
CREATE POLICY "Admins delete dtf files" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'dtf' AND public.has_role(auth.uid(), 'admin'::public.app_role));

-- VERIFY (as owner):
--   SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name LIKE 'dtf%';
--     -> dtf_agent_keys, dtf_items, dtf_sheets
--   SELECT tablename, policyname, cmd FROM pg_policies WHERE tablename IN ('dtf_items','dtf_sheets','dtf_agent_keys');
--     -> 2 rows (ALL on items, ALL on sheets); none on dtf_agent_keys
--   SELECT id, public, file_size_limit FROM storage.buckets WHERE id='dtf';  -> dtf | false | 104857600
--   SELECT policyname, cmd FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
--     AND coalesce(qual,'')||coalesce(with_check,'') ILIKE '%''dtf''%';      -> 4 rows
