
CREATE TABLE public.scans (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id TEXT NOT NULL,
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  risk_score INT NOT NULL DEFAULT 0,
  payload JSONB NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX scans_project_idx ON public.scans (project_id, scanned_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.scans TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.scans TO authenticated;
GRANT ALL ON public.scans TO service_role;

ALTER TABLE public.scans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Shared workspace read" ON public.scans FOR SELECT USING (true);
CREATE POLICY "Shared workspace insert" ON public.scans FOR INSERT WITH CHECK (true);
CREATE POLICY "Shared workspace delete" ON public.scans FOR DELETE USING (true);
