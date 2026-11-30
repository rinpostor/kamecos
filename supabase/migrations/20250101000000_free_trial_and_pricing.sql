-- Migration: Create credit_packages table, add free trial tracking, and update pricing
-- Date: 2025

-- 1. Create credit_packages table for Cosplay Lab credit pricing
CREATE TABLE IF NOT EXISTS credit_packages (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    price_rupiah INTEGER NOT NULL,
    credit_amount INTEGER NOT NULL,
    bonus_credit INTEGER DEFAULT 0,
    target_audience TEXT,
    sort_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for active packages
CREATE INDEX IF NOT EXISTS idx_credit_packages_active ON credit_packages(is_active, sort_order);

-- 2. Add free_trial_used column to profiles
ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS free_trial_used BOOLEAN DEFAULT FALSE;

COMMENT ON COLUMN profiles.free_trial_used IS 'Whether user has claimed their one-time free trial (5000 credits)';

CREATE INDEX IF NOT EXISTS idx_profiles_free_trial_used ON profiles(free_trial_used);

-- 3. Insert/Update credit packages with student-friendly pricing
INSERT INTO credit_packages (id, name, description, price_rupiah, credit_amount, bonus_credit, target_audience, sort_order, is_active, metadata) VALUES
('starter', 'Starter', 'Cocok untuk mencoba style premium 1x', 3000, 6000, 0, 'SD', 1, true, '{"popular": false}'),
('daily', 'Harian', 'Generate 1 hari penuh', 5000, 12000, 0, 'SMP', 2, true, '{"popular": false}'),
('weekly', 'Mingguan', 'Project sekolah 1 minggu', 15000, 45000, 0, 'SMP', 3, true, '{"popular": false}'),
('monthly', 'Bulanan', 'Best value untuk content creator', 30000, 110000, 0, 'SMA', 4, true, '{"popular": true, "discount_pct": 40}'),
('semester', 'Semester', 'Hemat untuk 6 bulan', 85000, 400000, 0, 'SMA', 5, true, '{"discount_pct": 43}')
ON CONFLICT (id) DO UPDATE SET
  price_rupiah = EXCLUDED.price_rupiah,
  credit_amount = EXCLUDED.credit_amount,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  target_audience = EXCLUDED.target_audience,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active,
  metadata = EXCLUDED.metadata,
  updated_at = NOW();

-- 4. Verify
SELECT 'profiles.free_trial_used' as column, column_name, data_type, column_default
FROM information_schema.columns 
WHERE table_name = 'profiles' AND column_name = 'free_trial_used';

SELECT id, name, price_rupiah, credit_amount, target_audience, is_active
FROM credit_packages
ORDER BY sort_order;
