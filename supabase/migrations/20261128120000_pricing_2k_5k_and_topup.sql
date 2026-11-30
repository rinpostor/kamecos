-- Harga per generate di rentang 2.000-5.000 dan dukungan topup QRIS user-facing.
-- Idempoten: aman dijalankan ulang.

-- 1) Sesuaikan semua gaya cosplay yang harganya di luar 2.000-5.000
UPDATE public.cosplay_styles
SET credit_cost = GREATEST(2000, LEAST(5000, credit_cost)),
    updated_at = now()
WHERE credit_cost < 2000 OR credit_cost > 5000;

-- Pastikan default baru juga di rentang aman
ALTER TABLE public.cosplay_styles
  ALTER COLUMN credit_cost SET DEFAULT 3000;

-- 2) Paket kredit yang masuk akal untuk harga generate 2k-5k
INSERT INTO public.credit_packages (id, name, description, price_rupiah, credit_amount, bonus_credit, target_audience, sort_order, is_active, metadata)
VALUES
  ('topup-5k',  'Top Up 5K',  '5.000 kredit, cukup untuk 1-2x generate',        5000,  5000,  0,    'all', 1, true, '{"popular": false}'),
  ('topup-10k', 'Top Up 10K', '10.000 kredit + bonus 1.000',                    10000, 10000, 1000, 'all', 2, true, '{"popular": true}'),
  ('topup-20k', 'Top Up 20K', '20.000 kredit + bonus 3.000',                    20000, 20000, 3000, 'all', 3, true, '{"popular": false}'),
  ('topup-50k', 'Top Up 50K', '50.000 kredit + bonus 10.000, paling hemat',     50000, 50000, 10000,'all', 4, true, '{"popular": false, "best_value": true}')
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  price_rupiah = EXCLUDED.price_rupiah,
  credit_amount = EXCLUDED.credit_amount,
  bonus_credit = EXCLUDED.bonus_credit,
  target_audience = EXCLUDED.target_audience,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active,
  metadata = EXCLUDED.metadata,
  updated_at = NOW();

-- Nonaktifkan paket lama yang tidak lagi relevan dengan rentang baru
UPDATE public.credit_packages
SET is_active = false, updated_at = NOW()
WHERE id IN ('starter', 'daily', 'weekly', 'monthly', 'semester')
  AND id NOT IN ('topup-5k', 'topup-10k', 'topup-20k', 'topup-50k');

-- 3) Tabel credit_topups untuk topup user via QRIS
CREATE TABLE IF NOT EXISTS public.credit_topups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  package_id text REFERENCES public.credit_packages(id) ON DELETE SET NULL,
  amount_rupiah integer NOT NULL CHECK (amount_rupiah > 0),
  credit_amount integer NOT NULL CHECK (credit_amount > 0),
  reference text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_credit_topups_reference ON public.credit_topups(reference);
CREATE INDEX IF NOT EXISTS idx_credit_topups_user_status_created ON public.credit_topups(user_id, status, created_at DESC);

ALTER TABLE public.credit_topups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "credit_topups_user_read" ON public.credit_topups;
CREATE POLICY "credit_topups_user_read" ON public.credit_topups
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "credit_topups_user_insert" ON public.credit_topups;
CREATE POLICY "credit_topups_user_insert" ON public.credit_topups
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

REVOKE ALL ON TABLE public.credit_topups FROM anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.credit_topups TO authenticated;

-- Admin/service_role mengelola status lewat service role client.
