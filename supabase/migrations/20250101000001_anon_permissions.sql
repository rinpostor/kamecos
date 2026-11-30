-- Grant SELECT permissions to anon role for public read access

-- 1. cosplay_styles: allow anon to read active styles
GRANT SELECT ON cosplay_styles TO anon;
ALTER TABLE cosplay_styles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_read_active_styles" ON cosplay_styles;
CREATE POLICY "anon_read_active_styles" ON cosplay_styles
  FOR SELECT TO anon
  USING (is_active = true);

-- 2. credit_packages: allow anon to read active packages
GRANT SELECT ON credit_packages TO anon;
ALTER TABLE credit_packages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_read_active_packages" ON credit_packages;
CREATE POLICY "anon_read_active_packages" ON credit_packages
  FOR SELECT TO anon
  USING (is_active = true);

-- 3. cosplay_styles: also allow authenticated users to read all active styles
DROP POLICY IF EXISTS "authenticated_read_active_styles" ON cosplay_styles;
CREATE POLICY "authenticated_read_active_styles" ON cosplay_styles
  FOR SELECT TO authenticated
  USING (is_active = true);

-- 4. credit_packages: also allow authenticated users to read all active packages
DROP POLICY IF EXISTS "authenticated_read_active_packages" ON credit_packages;
CREATE POLICY "authenticated_read_active_packages" ON credit_packages
  FOR SELECT TO authenticated
  USING (is_active = true);

-- Verify
SELECT 'cosplay_styles policies' as table_name, policyname, cmd, roles, qual
FROM pg_policies WHERE tablename = 'cosplay_styles'
UNION ALL
SELECT 'credit_packages policies', policyname, cmd, roles, qual
FROM pg_policies WHERE tablename = 'credit_packages';
