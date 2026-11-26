-- Usta Defteri — giriş SQL fonksiyonları.
-- Üyeliklerim, müşteri kayıtlarım, davet deneme sınırı, davet kontrolü, oturum kapatma.
-- Çalıştırma sırası: sema → guvenlik → islemler → uygulama → giris → izinler. Tekrar çalıştırılabilir.

-- =====================================================================
-- Usta: etkin üyeliklerim (dükkân adı, rol, kasa yetkisi)
-- =====================================================================
create or replace function uyeliklerim() returns jsonb
  language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'dukkanId', d.id, 'dukkanAdi', d.ad, 'rol', u.rol, 'kasaGorur', u.kasa_gorur
         ) order by d.ad, d.id), '[]'::jsonb)
    from dukkan_uyeleri u
    join dukkanlar d on d.id = u.dukkan_id
   where u.kullanici_id = auth.uid() and u.aktif
$$;

-- =====================================================================
-- Müşteri: kendi kayıtlarım (aktif ve onay bekleyen)
-- =====================================================================
create or replace function musteri_kayitlarim() returns jsonb
  language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'musteriId', m.id, 'dukkanId', d.id, 'dukkanAdi', d.ad, 'kayitDurumu', m.kayit_durumu
         ) order by d.ad, m.id), '[]'::jsonb)
    from musteriler m
    join dukkanlar d on d.id = m.dukkan_id
   where m.id in (select benim_musteri_kayitlarim() union select bekleyen_kayitlarim())
$$;
