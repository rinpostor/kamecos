-- Samakan satuan harga paket promosi cosplayer dengan kameko: price_cents dalam sen.
-- Nilai lama 5000/10000/20000 adalah rupiah, sehingga hanya dikonversi bila
-- masih persis bernilai demikian agar migrasi aman dijalankan ulang.
update public.cosplayer_promotion_plans set price_cents = 500000
where id = 'basic' and price_cents = 5000;
update public.cosplayer_promotion_plans set price_cents = 1000000
where id = 'standard' and price_cents = 10000;
update public.cosplayer_promotion_plans set price_cents = 2000000
where id = 'premium' and price_cents = 20000;
