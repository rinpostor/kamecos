-- Koreksi harga rencana promosi KAMEKO yang tadinya tersimpan 100x lebih kecil.
--
-- Konteks: form admin lama memasukkan harga dalam RUPIAH (mis. 15000) tetapi
-- nilainya disimpan apa adanya ke kolom price_cents (sen). Akibatnya harga
-- kameko tampil 1/100 dari seharusnya (Rp 150 alih-alih Rp 15.000).
-- Harga cosplayer sudah benar dan tidak disentuh di sini.
--
-- Target (price_cents adalah sen):
--   basic    15000  -> 1500000  (Rp 15.000)
--   standard 25000  -> 2500000  (Rp 25.000)
--   premium  45000  -> 4500000  (Rp 45.000)

update public.promotion_plans set price_cents = 1500000 where id = 'basic';
update public.promotion_plans set price_cents = 2500000 where id = 'standard';
update public.promotion_plans set price_cents = 4500000 where id = 'premium';
