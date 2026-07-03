DROP POLICY IF EXISTS "Shared workspace insert" ON public.scans;
DROP POLICY IF EXISTS "Shared workspace delete" ON public.scans;
CREATE POLICY "Authenticated can insert scans" ON public.scans FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Authenticated can delete scans" ON public.scans FOR DELETE TO authenticated USING (auth.uid() IS NOT NULL);