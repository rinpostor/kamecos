-- Dukungan pembayaran manual/dummy (transfer nomor rekening) sementara.
-- Nantinya saat integrasi payment gateway asli dipilih, skema/alur dapat
-- dirombak kembali. "manual" dipakai untuk pembayaran transfer bank dummy.
alter type public.payment_gateway add value if not exists 'manual';
