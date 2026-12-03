-- Usta Defteri: SECURITY DEFINER iş fonksiyonları.

-- =====================================================================
-- Davet ve müşteri hesabı
-- =====================================================================
create or replace function davet_kod_ozeti(p_musteri uuid, p_kod text) returns text
  language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest(p_musteri::text || ':' || p_kod, 'sha256'), 'hex')
$$;

-- Üye çağırır: 6 haneli kod üretir, eski kullanılmamış davetleri kapatır, kodu döner (bir kez gösterilir)
create or replace function davet_olustur(p_musteri uuid) returns text
  language plpgsql security definer set search_path = public, extensions as $$
declare v_dukkan uuid; v_kod text;
begin
  -- Müşteri satırını kilitle: paralel davet üretimi tek geçerli kod bırakır
  select dukkan_id into v_dukkan from musteriler where id = p_musteri for update;
  if v_dukkan is null or not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  update davetler set son_kullanma = least(son_kullanma, now())
    where musteri_id = p_musteri and kullanildi is null and son_kullanma > now();
  v_kod := lpad((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0');
  insert into davetler (dukkan_id, musteri_id, kod_ozeti, olusturan)
    values (v_dukkan, p_musteri, davet_kod_ozeti(p_musteri, v_kod), auth.uid());
  return v_kod;
end $$;

-- Davet eşleşme kuralı (tek yerde): telefon + kod için geçerli (kullanılmamış, süresi dolmamış) en yeni davet.
-- davet_kullan (tüketir) ve davet_kontrol (giris.sql, tüketmez) bunu kullanır. Yalnız iç yardımcı.
create or replace function davet_eslesen(p_telefon text, p_kod text) returns uuid
  language sql stable set search_path = public, extensions as $$
  select d2.id from davetler d2 join musteriler m on m.id = d2.musteri_id
   where m.telefon = p_telefon and m.kayit_durumu = 'aktif'
     and d2.kullanildi is null and d2.son_kullanma > now()
     and d2.kod_ozeti = davet_kod_ozeti(d2.musteri_id, p_kod)
   order by d2.olusturma desc limit 1
$$;

-- Yalnız service_role (Edge Function): telefon + kod doğruysa müşteri kaydını hesaba bağlar
create or replace function davet_kullan(p_telefon text, p_kod text, p_kullanici uuid) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_musteri uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'yetki_yok'; end if;
  -- Aynı hesaba bağlama ve kurtarma (giris.sql davet_kullan_kurtarma) sırayla çalışır
  perform pg_advisory_xact_lock(hashtextextended('hesap:' || p_kullanici::text, 0));
  -- Tüketim tek ve koşullu UPDATE: aynı kod iki eşzamanlı istekte yalnız bir kez başarılı olur
  update davetler d set kullanildi = now()
   where d.id = davet_eslesen(p_telefon, p_kod)
     and d.kullanildi is null and d.son_kullanma > now()
  returning d.musteri_id into v_musteri;
  if v_musteri is null then raise exception 'davet_gecersiz'; end if;
  update musteriler set hesap_id = p_kullanici, guncelleme = now() where id = v_musteri;
  return v_musteri;
end $$;

-- Giriş yapmış kullanıcı, dükkân koduyla kendini kaydeder (usta onaylayana kadar bekler)
create or replace function kendi_kaydini_olustur(p_dukkan_kodu text, p_ad text, p_telefon text,
                                                 p_plaka text, p_marka text, p_model text) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid; v_musteri uuid; v_arac uuid; v_plaka text := upper(regexp_replace(coalesce(p_plaka, ''), '\s', '', 'g'));
begin
  if auth.uid() is null then raise exception 'giris_gerekli'; end if;
  select id into v_dukkan from dukkanlar where kod = upper(p_dukkan_kodu);
  if v_dukkan is null then raise exception 'dukkan_bulunamadi'; end if;
  select id into v_musteri from musteriler where dukkan_id = v_dukkan and hesap_id = auth.uid() and kayit_durumu = 'onay_bekliyor';
  if v_musteri is not null then return v_musteri; end if;
  insert into musteriler (dukkan_id, ad, telefon, hesap_id, kayit_durumu)
    values (v_dukkan, p_ad, p_telefon, auth.uid(), 'onay_bekliyor') returning id into v_musteri;
  if v_plaka <> '' then
    if exists (select 1 from araclar where dukkan_id = v_dukkan and plaka = v_plaka) then
      -- Plaka dükkânda kayıtlı: araca erişim verilmez, usta birleştirirken görür
      update musteriler set not_metni = 'Kayıtta belirtilen plaka: ' || v_plaka || ' (dükkânda kayıtlı araç)' where id = v_musteri;
    else
      insert into araclar (dukkan_id, plaka, marka, model, guncel_sahip_id)
        values (v_dukkan, v_plaka, p_marka, p_model, v_musteri) returning id into v_arac;
      insert into arac_sahiplikleri (dukkan_id, arac_id, musteri_id) values (v_dukkan, v_arac, v_musteri);
    end if;
  end if;
  return v_musteri;
end $$;

-- Üye çağırır: bekleyen kaydı aktifleştirir ya da mevcut bir kayıtla birleştirir
create or replace function kaydi_onayla(p_bekleyen uuid, p_birlestir uuid default null) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid; v_hesap uuid;
begin
  select dukkan_id, hesap_id into v_dukkan, v_hesap from musteriler where id = p_bekleyen and kayit_durumu = 'onay_bekliyor';
  if v_dukkan is null or not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  if p_birlestir is null then
    update musteriler set kayit_durumu = 'aktif', guncelleme = now() where id = p_bekleyen;
    return p_bekleyen;
  end if;
  if not exists (select 1 from musteriler where id = p_birlestir and dukkan_id = v_dukkan and kayit_durumu = 'aktif') then
    raise exception 'birlestirilecek_kayit_yok';
  end if;
  update arac_sahiplikleri set musteri_id = p_birlestir where musteri_id = p_bekleyen;
  update araclar set guncel_sahip_id = p_birlestir where guncel_sahip_id = p_bekleyen;
  perform kayit_birlestir_ek(p_bekleyen, p_birlestir); -- sonraki tablolar (talepler vb.) burada taşınır
  delete from musteriler where id = p_bekleyen;
  update musteriler set hesap_id = v_hesap, guncelleme = now() where id = p_birlestir;
  return p_birlestir;
end $$;


-- =====================================================================
-- Defter işlemleri
-- =====================================================================
-- Çalışanın da görebileceği, maliyetsiz stok miktarları
create or replace function stok_miktarlari(p_dukkan uuid) returns table (stok_karti_id uuid, miktar numeric)
  language plpgsql stable security definer set search_path = public as $$
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  return query
    select k.id, coalesce(sum(h.degisim), 0)
      from stok_kartlari k left join stok_hareketleri h on h.stok_karti_id = k.id
     where k.dukkan_id = p_dukkan
     group by k.id;
end $$;

-- Müşteri ödemesi: cari + kasa aynı işlemde
create or replace function tahsilat_kaydet(p_musteri uuid, p_tutar bigint, p_yontem text,
                                           p_is_emri uuid default null, p_not text default null) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid; v_cari uuid;
begin
  select dukkan_id into v_dukkan from musteriler where id = p_musteri;
  if v_dukkan is null or not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  if coalesce(p_tutar, 0) <= 0 then raise exception 'tutar_gecersiz'; end if;
  insert into cari_hareketler (dukkan_id, musteri_id, is_emri_id, tur, tutar, yontem, not_metni)
    values (v_dukkan, p_musteri, p_is_emri, 'odeme', p_tutar, p_yontem, p_not) returning id into v_cari;
  insert into kasa_hareketleri (dukkan_id, yon, tutar, yontem, kategori, aciklama, cari_hareket_id, is_emri_id)
    values (v_dukkan, 'giris', p_tutar, p_yontem, 'tahsilat', coalesce(p_not, 'Tahsilat'), v_cari, p_is_emri);
  return v_cari;
end $$;

-- Girişsiz takip sayfası (anon). Maliyet ve müşteri telefonu dönmez.
create or replace function takip_goruntule(p_token text) returns jsonb
  language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'dukkan_adi', d.ad,
    'dukkan_telefonu', d.telefon,
    'plaka', a.plaka,
    'marka', a.marka,
    'model', a.model,
    'is_emri_no', i.no,
    'durum', i.durum,
    'cizelge', coalesce((select jsonb_agg(jsonb_build_object('durum', g.durum, 'zaman', g.degisim) order by g.degisim)
                           from is_emri_durum_gecmisi g where g.is_emri_id = i.id), '[]'::jsonb),
    'bekleyen_teklif', (select jsonb_agg(jsonb_build_object('id', k.id, 'aciklama', k.aciklama, 'adet', k.adet,
                                                          'birim_fiyat', k.birim_fiyat, 'kdv_orani', k.kdv_orani))
                          from teklifler t join is_emri_kalemleri k on k.id = any (t.kalem_idler) and k.is_emri_id = t.is_emri_id
                         where t.is_emri_id = i.id and t.durum = 'bekliyor'))
  from takip_linkleri l
  join is_emirleri i on i.id = l.is_emri_id and i.dukkan_id = l.dukkan_id
  join araclar a on a.id = i.arac_id and a.dukkan_id = i.dukkan_id
  join dukkanlar d on d.id = i.dukkan_id
  where l.token = p_token and l.iptal is null and (l.son_kullanma is null or l.son_kullanma > now())
$$;

-- =====================================================================
-- Talep işlemleri
-- =====================================================================
-- Kuruşu "2.400,00 ₺" biçiminde yazar (onay metinleri için)
create or replace function tl_bicim(p_kurus bigint) returns text language sql immutable as $$
  select regexp_replace((p_kurus / 100)::text, '(\d)(?=(\d{3})+$)', '\1.', 'g')
         || ',' || lpad((p_kurus % 100)::text, 2, '0') || ' ₺'
$$;

-- Çağıranın o dükkândaki müşteri kaydı (önce aktif, yoksa bekleyen)
create or replace function benim_kaydim(p_dukkan uuid) returns uuid
  language sql stable security definer set search_path = public as $$
  select id from musteriler where dukkan_id = p_dukkan and hesap_id = auth.uid()
   order by (kayit_durumu = 'aktif') desc limit 1
$$;

-- Talebin sahibi müşteri kaydı çağırana mı ait (aktif ya da bekleyen)
create or replace function talep_benim_mi(p_talep uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from talepler t join musteriler m on m.id = t.musteri_id
                  where t.id = p_talep and m.hesap_id = auth.uid())
$$;

create or replace function talep_olustur(p_dukkan uuid, p_arac uuid, p_tur text, p_aciklama text) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_musteri uuid := benim_kaydim(p_dukkan); v_id uuid;
begin
  if v_musteri is null then raise exception 'musteri_kaydi_yok'; end if;
  if length(btrim(coalesce(p_aciklama, ''))) not between 1 and 2000 then raise exception 'gecersiz_bilgi'; end if;
  if p_arac is not null and not exists (select 1 from arac_sahiplikleri
       where arac_id = p_arac and musteri_id = v_musteri and bitis is null) then
    raise exception 'arac_size_ait_degil';
  end if;
  insert into talepler (dukkan_id, musteri_id, arac_id, tur, aciklama)
    values (p_dukkan, v_musteri, p_arac, p_tur, p_aciklama) returning id into v_id;
  return v_id;
end $$;

create or replace function talep_medya_ekle(p_talep uuid, p_tur text, p_yol text) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid; v_id uuid; v_sayi int;
begin
  -- Talep satırı kilitlenir: aynı anda gelen iki yükleme sınırı aşamaz
  select dukkan_id into v_dukkan from talepler where id = p_talep for update;
  -- Müşteri kendi talebine, dükkân üyesi (telefonla gelen talep) kendi dükkânının talebine ekler (Plan 4)
  if v_dukkan is null or not (talep_benim_mi(p_talep) or dukkan_uyesi_mi(v_dukkan)) then raise exception 'yetki_yok'; end if;
  -- Müşterinin yazışması pasifte de açık; dükkân üyesi pasifte eklemez (Storage politikasıyla aynı kural)
  if not talep_benim_mi(p_talep) and not dukkan_aktif_mi(v_dukkan) then raise exception 'abonelik_pasif'; end if;
  -- Dosya Storage'da talebin klasöründe olmalı: <dukkan_id>/<talep_id>/<dosya>
  if p_tur not in ('foto', 'video') or p_yol is null
     or left(p_yol, length(v_dukkan::text || '/' || p_talep::text || '/')) <> v_dukkan::text || '/' || p_talep::text || '/'
     or length(p_yol) <= length(v_dukkan::text || '/' || p_talep::text || '/') or strpos(p_yol, '..') > 0 then
    raise exception 'gecersiz_bilgi';
  end if;
  -- Tekrar çağrılabilir: yanıtı kaybolan istek yeniden gelirse aynı kayıt döner (kopya ve sınır hatası yok)
  select id into v_id from talep_medyalari where talep_id = p_talep and yol = p_yol;
  if v_id is not null then return v_id; end if;
  select count(*) into v_sayi from talep_medyalari where talep_id = p_talep and tur = p_tur;
  if (p_tur = 'foto' and v_sayi >= 4) or (p_tur = 'video' and v_sayi >= 1) then raise exception 'medya_siniri'; end if;
  insert into talep_medyalari (dukkan_id, talep_id, tur, yol) values (v_dukkan, p_talep, p_tur, p_yol) returning id into v_id;
  return v_id;
end $$;

create or replace function talep_cevapla(p_talep uuid, p_tur text, p_tutar bigint, p_alt bigint, p_ust bigint,
                                         p_not text, p_gun date, p_aralik text) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid; v_id uuid;
begin
  -- Talep kilitlenir: kabul, iptal ve iş emrine dönüşümle aynı sırada (durum kilitten sonra okunur)
  select dukkan_id into v_dukkan from talepler where id = p_talep and durum in ('yeni', 'cevaplandi') for update;
  if v_dukkan is null or not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  insert into talep_cevaplari (dukkan_id, talep_id, tur, tutar, alt_tutar, ust_tutar, not_metni, onerilen_gun, onerilen_aralik, cevaplayan)
    values (v_dukkan, p_talep, p_tur, p_tutar, p_alt, p_ust, p_not, p_gun, p_aralik, auth.uid()) returning id into v_id;
  update talepler set durum = 'cevaplandi', guncelleme = now() where id = p_talep;
  return v_id;
end $$;

-- Müşteri cevabı kabul eder; gördüğü metin sunucuda üretilip kanıt olarak saklanır
create or replace function talep_cevabini_kabul_et(p_cevap uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare c record;
begin
  select tc.*, t.aciklama, a.plaka into c
    from talep_cevaplari tc join talepler t on t.id = tc.talep_id left join araclar a on a.id = t.arac_id
   where tc.id = p_cevap;
  if c.id is null or not talep_benim_mi(c.talep_id) then raise exception 'yetki_yok'; end if;
  -- Talep kilitlenir: araya yeni cevap giremez (talep_cevapla aynı kilidi alır)
  perform 1 from talepler where id = c.talep_id for update;
  if exists (select 1 from talep_cevaplari x where x.id = p_cevap and x.kabul_tarihi is not null) then return; end if;
  -- Geçerli cevap en son cevaptır: dükkân yeni cevap yazdıysa eskisi kabul edilemez (Plan 4)
  if exists (select 1 from talep_cevaplari x where x.talep_id = c.talep_id and (x.olusturma, x.id) > (c.olusturma, c.id)) then
    raise exception 'cevap_eskidi';
  end if;
  update talep_cevaplari set kabul_tarihi = now(), kabul_metni =
    coalesce(c.plaka, '-') || ' — ' || c.aciklama || ' — ' ||
    case c.tur
      when 'net' then 'Fiyat: ' || tl_bicim(c.tutar) || ' (KDV dahil)'
      when 'yaklasik' then 'Fiyat: yaklaşık ' || tl_bicim(c.alt_tutar) || ' – ' || tl_bicim(c.ust_tutar) || ' (KDV dahil; araç görülünce netleşir)'
      else 'Fiyat: araç görüldükten sonra verilecek'
    end
  where id = p_cevap;
end $$;

create or replace function talep_mesaj_yaz(p_talep uuid, p_metin text) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid; v_tur text; v_id uuid;
begin
  select dukkan_id into v_dukkan from talepler where id = p_talep;
  if v_dukkan is null then raise exception 'yetki_yok'; end if;
  if length(btrim(coalesce(p_metin, ''))) not between 1 and 2000 then raise exception 'gecersiz_bilgi'; end if;
  if dukkan_uyesi_mi(v_dukkan) then v_tur := 'dukkan';
  elsif talep_benim_mi(p_talep) then v_tur := 'musteri';
  else raise exception 'yetki_yok'; end if;
  insert into talep_mesajlari (dukkan_id, talep_id, gonderen_tur, gonderen, metin)
    values (v_dukkan, p_talep, v_tur, auth.uid(), p_metin) returning id into v_id;
  update talepler set guncelleme = now() where id = p_talep;
  return v_id;
end $$;

create or replace function talep_iptal(p_talep uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid; v_durum text;
begin
  select dukkan_id, durum into v_dukkan, v_durum from talepler where id = p_talep for update;
  if v_dukkan is null or not (dukkan_uyesi_mi(v_dukkan) or talep_benim_mi(p_talep)) then raise exception 'yetki_yok'; end if;
  if v_durum = 'is_emrine_dondu' then raise exception 'talep_kapatilamaz'; end if;
  update talepler set durum = 'iptal', guncelleme = now() where id = p_talep;
end $$;

-- Kayıt birleştirmede talepler de taşınır
create or replace function kayit_birlestir_ek(p_eski uuid, p_yeni uuid) returns void
  language plpgsql security definer set search_path = public as $$
begin
  update talepler set musteri_id = p_yeni where musteri_id = p_eski;
  update randevular set musteri_id = p_yeni where musteri_id = p_eski;
end $$;

-- =====================================================================
-- Randevu işlemleri. Kapasiteden yalnız ONAYLANMIŞ randevular düşer (tasarım §11).
-- =====================================================================
create or replace function bugun_istanbul() returns date language sql stable as $$
  select (now() at time zone 'Europe/Istanbul')::date
$$;

-- Bir aralık kapalı ya da dolu mu (p_haric: sayıma girmeyecek randevu)
create or replace function aralik_dolu_mu(p_dukkan uuid, p_gun date, p_aralik text, p_haric uuid default null) returns boolean
  language sql stable security definer set search_path = public as $$
  select p_gun < bugun_istanbul()
      or extract(dow from p_gun)::int = any (a.kapali_gunler)
      or p_gun = any (a.kapali_tarihler)
      or (select count(*) from randevular r
           where r.dukkan_id = p_dukkan and r.gun = p_gun and r.aralik = p_aralik and r.durum = 'onaylandi'
             and r.id is distinct from p_haric)
         >= case p_aralik when 'sabah' then a.randevu_sabah_kapasite else a.randevu_ogle_kapasite end
  from dukkan_ayarlari a where a.dukkan_id = p_dukkan
$$;

create or replace function randevu_doluluk(p_dukkan uuid, p_baslangic date, p_bitis date)
  returns table (gun date, aralik text, dolu boolean)
  language plpgsql stable security definer set search_path = public as $$
begin
  if not (dukkan_uyesi_mi(p_dukkan) or benim_kaydim(p_dukkan) is not null) then raise exception 'yetki_yok'; end if;
  return query
    select d::date, x.a, aralik_dolu_mu(p_dukkan, d::date, x.a)
      from generate_series(p_baslangic, least(p_bitis, p_baslangic + 62), '1 day') d
     cross join (values ('sabah'), ('ogle')) as x(a)
     order by 1, 2 desc;
end $$;

create or replace function randevu_iste(p_dukkan uuid, p_arac uuid, p_gun date, p_aralik text,
                                        p_talep uuid default null, p_not text default null) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_musteri uuid; v_id uuid;
begin
  -- Yalnız onaylanmış (aktif) müşteri randevu ister; bekleyen kayıt önce usta onayı bekler (§8.1)
  select id into v_musteri from musteriler where dukkan_id = p_dukkan and id in (select benim_musteri_kayitlarim());
  if v_musteri is null then raise exception 'musteri_kaydi_yok'; end if;
  if not exists (select 1 from arac_sahiplikleri where arac_id = p_arac and musteri_id = v_musteri and bitis is null) then
    raise exception 'arac_size_ait_degil';
  end if;
  if p_talep is not null and not exists (select 1 from talepler where id = p_talep and musteri_id = v_musteri) then
    raise exception 'yetki_yok';
  end if;
  if coalesce(aralik_dolu_mu(p_dukkan, p_gun, p_aralik), true) then raise exception 'aralik_uygun_degil'; end if;
  insert into randevular (dukkan_id, musteri_id, arac_id, talep_id, gun, aralik, not_metni)
    values (p_dukkan, v_musteri, p_arac, p_talep, p_gun, p_aralik, p_not) returning id into v_id;
  if p_talep is not null then
    update talepler set durum = 'randevu_alindi', guncelleme = now() where id = p_talep and durum in ('yeni', 'cevaplandi');
  end if;
  return v_id;
end $$;

-- Randevuyu ve dükkânı kilitler, yetkiyi denetler (üye işlemleri için)
create or replace function randevu_uye_kilitle(p_randevu uuid) returns randevular
  language plpgsql security definer set search_path = public as $$
declare r randevular;
begin
  select * into r from randevular where id = p_randevu for update;
  if r.id is null or not dukkan_uyesi_mi(r.dukkan_id) then raise exception 'yetki_yok'; end if;
  perform 1 from dukkan_ayarlari where dukkan_id = r.dukkan_id for update; -- eşzamanlı onayları sıraya sokar
  return r;
end $$;

create or replace function randevu_onayla(p_randevu uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare r randevular := randevu_uye_kilitle(p_randevu);
begin
  if r.durum <> 'istendi' then raise exception 'randevu_durumu_uygun_degil'; end if;
  if coalesce(aralik_dolu_mu(r.dukkan_id, r.gun, r.aralik, r.id), true) then raise exception 'aralik_dolu'; end if;
  update randevular set durum = 'onaylandi', guncelleme = now() where id = r.id;
end $$;

create or replace function randevu_baska_zaman_oner(p_randevu uuid, p_gun date, p_aralik text) returns void
  language plpgsql security definer set search_path = public as $$
declare r randevular := randevu_uye_kilitle(p_randevu);
begin
  if r.durum not in ('istendi', 'onaylandi') then raise exception 'randevu_durumu_uygun_degil'; end if;
  if coalesce(aralik_dolu_mu(r.dukkan_id, p_gun, p_aralik, r.id), true) then raise exception 'aralik_uygun_degil'; end if;
  update randevular set durum = 'baska_zaman_onerildi', onerilen_gun = p_gun, onerilen_aralik = p_aralik, guncelleme = now()
   where id = r.id;
end $$;

create or replace function randevu_oneriyi_kabul_et(p_randevu uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare r randevular;
begin
  select * into r from randevular where id = p_randevu for update;
  if r.id is null or r.musteri_id not in (select id from musteriler where hesap_id = auth.uid()) then raise exception 'yetki_yok'; end if;
  if r.durum <> 'baska_zaman_onerildi' then raise exception 'randevu_durumu_uygun_degil'; end if;
  perform 1 from dukkan_ayarlari where dukkan_id = r.dukkan_id for update;
  if coalesce(aralik_dolu_mu(r.dukkan_id, r.onerilen_gun, r.onerilen_aralik, r.id), true) then raise exception 'aralik_dolu'; end if;
  update randevular set gun = r.onerilen_gun, aralik = r.onerilen_aralik, onerilen_gun = null, onerilen_aralik = null,
                        durum = 'onaylandi', guncelleme = now()
   where id = r.id;
end $$;

create or replace function randevu_iptal(p_randevu uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare r randevular;
begin
  select * into r from randevular where id = p_randevu for update;
  if r.id is null or not (dukkan_uyesi_mi(r.dukkan_id) or r.musteri_id in (select id from musteriler where hesap_id = auth.uid())) then
    raise exception 'yetki_yok';
  end if;
  update randevular set durum = 'iptal', guncelleme = now() where id = r.id and durum not in ('geldi', 'gelmedi');
  if not found then raise exception 'randevu_durumu_uygun_degil'; end if;
end $$;

create or replace function randevu_gelmedi(p_randevu uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare r randevular := randevu_uye_kilitle(p_randevu);
begin
  if r.durum <> 'onaylandi' then raise exception 'randevu_durumu_uygun_degil'; end if;
  update randevular set durum = 'gelmedi', guncelleme = now() where id = r.id;
end $$;

-- Dükkânın sıradaki iş emri numarası ("YYYY-NNNN"; yıl dönünce 1'den başlar)
create or replace function sonraki_is_emri_no(p_dukkan uuid) returns text
  language plpgsql security definer set search_path = public as $$
declare v_yil int; v_sayac int;
begin
  perform 1 from dukkanlar where id = p_dukkan for update;
  v_yil := extract(year from (clock_timestamp() at time zone 'Europe/Istanbul'))::int; -- kilitten sonra hesaplanır
  update dukkanlar set
    is_emri_sayaci = case when is_emri_yili = v_yil then is_emri_sayaci + 1 else 1 end,
    is_emri_yili = v_yil
   where id = p_dukkan returning is_emri_sayaci into v_sayac;
  return v_yil || '-' || case when v_sayac >= 10000 then v_sayac::text else lpad(v_sayac::text, 4, '0') end;
end $$;

-- Talepte en son KABUL EDİLMİŞ net fiyatı iş emrine onaylı işçilik kalemi olarak taşır (KDV %20 dahil girildiği için
-- KDV hariç birim fiyata çevrilir). Kabul edilmiş net cevap yoksa bir şey yazmaz. Randevudan ve talepten iş emri ortak yolu.
create or replace function talep_fiyatini_kaleme_tasi(p_talep uuid, p_is_emri uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare v_net bigint; v_dukkan uuid; v_sikayet text; v_birim bigint;
begin
  select dukkan_id, aciklama into v_dukkan, v_sikayet from talepler where id = p_talep;
  select tutar into v_net from talep_cevaplari
   where talep_id = p_talep and tur = 'net' and kabul_tarihi is not null order by kabul_tarihi desc, id desc limit 1;
  if v_net is not null then
    -- KDV kalemde ayrıca yuvarlanır: kalem brütü (kalem_brut) kabul edilen tutarı geçmeyen en büyük birim fiyat seçilir.
    -- Her kuruş tutar tam karşılanamaz (ör. 120,03 TL → 120,02 TL); müşteri kabul ettiğinden fazla ödemez.
    v_birim := floor(v_net * 100.0 / 120);
    if kalem_brut(1, v_birim + 1, 20) <= v_net then v_birim := v_birim + 1; end if;
    insert into is_emri_kalemleri (dukkan_id, is_emri_id, tur, aciklama, adet, birim_fiyat, kdv_orani, onayli)
      values (v_dukkan, p_is_emri, 'iscilik', coalesce(v_sikayet, 'Kabul edilen fiyat'), 1, v_birim, 20, true);
  end if;
end $$;
revoke execute on function talep_fiyatini_kaleme_tasi(uuid, uuid) from public, anon, authenticated;

-- Talep iş emrine dönünce: araç geldiği randevu "geldi" olur, talebe bağlı diğer açık randevular iptal edilir
-- (bir talepten tek iş emri). p_talep null ise yalnız p_geldi işlenir. İç yardımcı (izinler.sql kapatır).
create or replace function talep_randevularini_kapat(p_talep uuid, p_geldi uuid, p_is_emri uuid) returns void
  language sql security definer set search_path = public as $$
  update randevular
     set durum = case when id = p_geldi then 'geldi' else 'iptal' end,
         is_emri_id = case when id = p_geldi then p_is_emri else is_emri_id end,
         guncelleme = now()
   where id = p_geldi or (talep_id = p_talep and durum in ('istendi', 'onaylandi', 'baska_zaman_onerildi'));
$$;

create or replace function randevudan_is_emri_ac(p_randevu uuid, p_km int default null) returns uuid
  language plpgsql security definer set search_path = public as $$
declare r randevular; v_sahip uuid; v_ie uuid; v_sikayet text; v_talep_durum text;
begin
  -- Kilit sırası talepten_is_emri_ac ile aynı: önce talep, sonra randevu
  perform 1 from talepler where id = (select talep_id from randevular where id = p_randevu) for update;
  r := randevu_uye_kilitle(p_randevu);
  if r.durum <> 'onaylandi' then raise exception 'randevu_durumu_uygun_degil'; end if;
  -- Talep zaten iş emrine döndüyse (başka randevudan ya da randevusuz) ikinci iş emri açılmaz
  select durum into v_talep_durum from talepler where id = r.talep_id;
  if v_talep_durum = 'is_emrine_dondu' then raise exception 'talep_durumu_uygun_degil'; end if;
  select musteri_id into v_sahip from arac_sahiplikleri where arac_id = r.arac_id and bitis is null;
  -- Araç randevudan sonra el değiştirdiyse eski sahibin talebi ve fiyatı yeni sahibin iş emrine taşınmaz
  if v_sahip is distinct from r.musteri_id then raise exception 'arac_sahibi_degisti'; end if;
  select aciklama into v_sikayet from talepler where id = r.talep_id;
  insert into is_emirleri (dukkan_id, no, arac_id, musteri_id, durum, sikayet, km)
    values (r.dukkan_id, sonraki_is_emri_no(r.dukkan_id), r.arac_id, v_sahip, 'kabul',
            coalesce(v_sikayet, r.not_metni, ''), p_km)
    returning id into v_ie;
  insert into is_emri_durum_gecmisi (dukkan_id, is_emri_id, durum) values (r.dukkan_id, v_ie, 'kabul');
  if p_km is not null then update araclar set km = greatest(coalesce(km, 0), p_km) where id = r.arac_id; end if;
  if r.talep_id is not null then
    perform talep_fiyatini_kaleme_tasi(r.talep_id, v_ie);
    update talepler set durum = 'is_emrine_dondu', is_emri_id = v_ie, guncelleme = now() where id = r.talep_id;
  end if;
  perform talep_randevularini_kapat(r.talep_id, r.id, v_ie);
  return v_ie;
end $$;

-- =====================================================================
-- Müşteri işlemleri: teklif kararı, acil çağrı, kendi bilgileri; dükkân: kampanya
-- =====================================================================
-- Müşteri teklifteki kalemleri tek tek onaylar/reddeder. Usta ve takip bağlantısıyla aynı kalem bazlı ortak yol
-- (uygulama.sql teklif_kalem_karari_uygula): onaylananlar işlenir, reddedilenlerin stoğu döner, iş emri "serviste" olur.
create or replace function teklif_karari_ver(p_teklif uuid, p_onaylanan_kalemler uuid[]) returns void
  language plpgsql security definer set search_path = public as $$
declare t teklifler;
begin
  select * into t from teklifler where id = p_teklif;
  if t.id is null or t.is_emri_id not in (select benim_is_emirlerim()) then raise exception 'yetki_yok'; end if;
  -- Kilit sırası bütün yollarda aynı: önce iş emri, sonra teklif
  perform 1 from is_emirleri where id = t.is_emri_id for update;
  select * into t from teklifler where id = p_teklif for update;
  if t.durum <> 'bekliyor' then raise exception 'teklif_kapali'; end if;
  perform teklif_kalem_karari_uygula(t.id, coalesce(p_onaylanan_kalemler, '{}'), 'musteri_uygulama', 'uygulama');
end $$;

create or replace function acil_cagri_olustur(p_dukkan uuid, p_arac uuid, p_enlem numeric, p_boylam numeric, p_not text) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_musteri uuid; v_id uuid;
begin
  select id into v_musteri from musteriler where dukkan_id = p_dukkan and id in (select benim_musteri_kayitlarim());
  if v_musteri is null then raise exception 'musteri_kaydi_yok'; end if;
  if p_arac is not null and not exists (select 1 from arac_sahiplikleri where arac_id = p_arac and musteri_id = v_musteri and bitis is null) then
    raise exception 'arac_size_ait_degil';
  end if;
  select id into v_id from acil_cagrilar where musteri_id = v_musteri and durum <> 'kapandi' order by olusturma desc limit 1;
  if v_id is not null then return v_id; end if;
  insert into acil_cagrilar (dukkan_id, musteri_id, arac_id, enlem, boylam, not_metni)
    values (p_dukkan, v_musteri, p_arac, p_enlem, p_boylam, p_not) returning id into v_id;
  return v_id;
end $$;

create or replace function acil_cagri_ilgilen(p_cagri uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid;
begin
  select dukkan_id into v_dukkan from acil_cagrilar where id = p_cagri;
  if v_dukkan is null or not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  update acil_cagrilar set durum = 'ilgileniliyor', ilgilenen = auth.uid(), guncelleme = now() where id = p_cagri and durum = 'acik';
end $$;

create or replace function acil_cagri_kapat(p_cagri uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid;
begin
  select dukkan_id into v_dukkan from acil_cagrilar where id = p_cagri;
  if v_dukkan is null or not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  update acil_cagrilar set durum = 'kapandi', guncelleme = now() where id = p_cagri;
end $$;

-- Testler ay dönümünü denemek için bunu sabitler
create or replace function kampanya_zamani() returns timestamptz language sql stable as $$ select now() $$;

-- Sahip ya da kasa yetkilisi gönderir; İstanbul takvim ayı başına sınır sunucuda uygulanır
create or replace function kampanya_gonder(p_baslik text, p_metin text, p_gorsel text default null, p_dukkan uuid default null) returns int
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid := p_dukkan; v_simdi timestamptz := kampanya_zamani(); v_ay date; v_sinir int; v_kampanya uuid; v_hedef int;
begin
  if v_dukkan is null then
    select dukkan_id into v_dukkan from dukkan_uyeleri
     where kullanici_id = auth.uid() and aktif and (rol = 'sahip' or kasa_gorur);
    if (select count(*) from dukkan_uyeleri where kullanici_id = auth.uid() and aktif and (rol = 'sahip' or kasa_gorur)) > 1 then
      raise exception 'dukkan_belirsiz';
    end if;
  end if;
  if v_dukkan is null or not kasa_gorebilir_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  perform 1 from dukkanlar where id = v_dukkan for update;
  v_ay := date_trunc('month', v_simdi at time zone 'Europe/Istanbul')::date;
  select aylik_kampanya_siniri into v_sinir from platform_ayarlari where id = 1;
  if (select count(*) from kampanyalar
       where dukkan_id = v_dukkan and date_trunc('month', gonderim at time zone 'Europe/Istanbul')::date = v_ay) >= coalesce(v_sinir, 1) then
    raise exception 'kampanya_siniri';
  end if;
  insert into kampanyalar (dukkan_id, baslik, metin, gorsel_yolu, gonderen, gonderim)
    values (v_dukkan, p_baslik, p_metin, p_gorsel, auth.uid(), v_simdi) returning id into v_kampanya;
  insert into bildirim_kayitlari (dukkan_id, kullanici_id, tur, baslik, metin, ilgili_id)
    select distinct on (m.hesap_id) v_dukkan, m.hesap_id, 'kampanya', p_baslik, p_metin, v_kampanya
      from musteriler m
     where m.dukkan_id = v_dukkan and m.kayit_durumu = 'aktif' and m.hesap_id is not null and m.kampanya_izin_tarihi is not null;
  get diagnostics v_hedef = row_count;
  update kampanyalar set hedef_sayisi = v_hedef where id = v_kampanya;
  return v_hedef;
end $$;

create or replace function bildirim_cihazi_kaydet(p_token text, p_platform text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'giris_gerekli'; end if;
  insert into bildirim_cihazlari (kullanici_id, token, platform) values (auth.uid(), p_token, p_platform)
    on conflict (token) do update set kullanici_id = excluded.kullanici_id, platform = excluded.platform, son_gorulme = now();
end $$;

-- Müşteri kendi iletişim bilgilerini günceller (yalnız izin verilen alanlar)
create or replace function bilgilerimi_guncelle(p_musteri uuid, p_bilgi jsonb) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if p_musteri not in (select benim_musteri_kayitlarim()) then raise exception 'yetki_yok'; end if;
  update musteriler set
    telefon2 = case when p_bilgi ? 'telefon2' then p_bilgi->>'telefon2' else telefon2 end,
    adres = case when p_bilgi ? 'adres' then p_bilgi->>'adres' else adres end,
    il = case when p_bilgi ? 'il' then p_bilgi->>'il' else il end,
    ilce = case when p_bilgi ? 'ilce' then p_bilgi->>'ilce' else ilce end,
    dogum_gunu = case when p_bilgi ? 'dogum_gunu' then (p_bilgi->>'dogum_gunu')::date else dogum_gunu end,
    kampanya_izin_tarihi = case when p_bilgi ? 'kampanya_izni'
                                then case when (p_bilgi->>'kampanya_izni')::boolean then coalesce(kampanya_izin_tarihi, now()) else null end
                                else kampanya_izin_tarihi end,
    guncelleme = now()
  where id = p_musteri;
end $$;

-- Müşteri aracının bazı bilgilerini günceller; plaka/şasi/motor değişikliği ustaya talep olarak gider
create or replace function arac_bilgilerimi_guncelle(p_arac uuid, p_bilgi jsonb) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_musteri uuid; v_dukkan uuid; v_km int; v_talep uuid; v_istek text;
begin
  select s.musteri_id, s.dukkan_id into v_musteri, v_dukkan from arac_sahiplikleri s
   where s.arac_id = p_arac and s.bitis is null and s.musteri_id in (select benim_musteri_kayitlarim());
  if v_musteri is null then raise exception 'yetki_yok'; end if;
  if p_bilgi ? 'km' then
    select km into v_km from araclar where id = p_arac;
    if (p_bilgi->>'km')::int < coalesce(v_km, 0) then raise exception 'km_azalamaz'; end if;
  end if;
  update araclar set
    km = case when p_bilgi ? 'km' then (p_bilgi->>'km')::int else km end,
    renk = case when p_bilgi ? 'renk' then p_bilgi->>'renk' else renk end,
    muayene_bitis = case when p_bilgi ? 'muayene_bitis' then (p_bilgi->>'muayene_bitis')::date else muayene_bitis end,
    sigorta_bitis = case when p_bilgi ? 'sigorta_bitis' then (p_bilgi->>'sigorta_bitis')::date else sigorta_bitis end,
    kasko_bitis = case when p_bilgi ? 'kasko_bitis' then (p_bilgi->>'kasko_bitis')::date else kasko_bitis end,
    guncelleme = now()
  where id = p_arac;
  select string_agg(k || ': ' || (p_bilgi->>k), ', ') into v_istek
    from unnest(array['plaka', 'sasi_no', 'motor_no']) k where p_bilgi ? k;
  if v_istek is not null then
    insert into talepler (dukkan_id, musteri_id, arac_id, tur, aciklama)
      values (v_dukkan, v_musteri, p_arac, 'genel_soru', 'Plaka/şasi değişikliği isteği: ' || v_istek) returning id into v_talep;
  end if;
  return v_talep;
end $$;

-- =====================================================================
-- Yardımcılar: satır toplamı, takip linki, geçmiş araçlar
-- =====================================================================
-- Uygulamadaki kuralla aynı (src/domain/money.ts): net = round(adet × birim), KDV = round(net × oran / 100)
create or replace function kalem_brut(p_adet numeric, p_birim bigint, p_kdv int) returns bigint language sql immutable as $$
  select round(p_adet * p_birim)::bigint + round(round(p_adet * p_birim) * p_kdv / 100.0)::bigint
$$;

-- Takip linki token'ı sunucuda kriptografik rastgelelikle üretilir (48 karakter)
create or replace function takip_linki_olustur(p_is_emri uuid) returns text
  language plpgsql security definer set search_path = public, extensions as $$
declare v_dukkan uuid; v_token text;
begin
  select dukkan_id into v_dukkan from is_emirleri where id = p_is_emri;
  if v_dukkan is null or not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  v_token := translate(encode(extensions.gen_random_bytes(36), 'base64'), '+/', '-_');
  insert into takip_linkleri (dukkan_id, token, is_emri_id) values (v_dukkan, v_token, p_is_emri);
  return v_token;
end $$;

-- Sattığım araçların yalnız tanıtıcı bilgileri (güncel km/not/sigorta yeni sahibe ait, görünmez)
create or replace function gecmis_araclarim() returns table (arac_id uuid, plaka text, marka text, model text, bitis timestamptz)
  language sql stable security definer set search_path = public as $$
  select a.id, a.plaka, a.marka, a.model, s.bitis
    from arac_sahiplikleri s join araclar a on a.id = s.arac_id
   where s.musteri_id in (select benim_musteri_kayitlarim()) and s.bitis is not null
$$;
