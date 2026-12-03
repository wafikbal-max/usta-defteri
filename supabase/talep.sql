-- Usta Defteri — Plan 4: talepler ve randevular (panel tarafı).
-- Sıra: sema → guvenlik → islemler → uygulama → giris → panel → talep → medya → izinler. Tekrar çalıştırılabilir.
-- Müşteri tarafı yazma fonksiyonları (talep_olustur, talep_cevabini_kabul_et, randevu_iste…) islemler.sql'de.
-- JSON anahtarları yeni koddaki gibi Türkçe camelCase (src/data/talep.ts ile birebir).

-- =====================================================================
-- JSON yardımcıları (iç kullanım)
-- =====================================================================
create or replace function j_talep(t talepler) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', t.id, 'musteriId', t.musteri_id, 'aracId', t.arac_id, 'tur', t.tur, 'aciklama', t.aciklama,
    'durum', t.durum, 'kaynak', t.kaynak, 'isEmriId', t.is_emri_id,
    'olusturma', iso(t.olusturma), 'guncelleme', iso(t.guncelleme))
$$;
revoke execute on function j_talep(talepler) from public, anon, authenticated;

create or replace function j_talep_cevabi(c talep_cevaplari) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', c.id, 'tur', c.tur, 'tutar', c.tutar, 'altTutar', c.alt_tutar, 'ustTutar', c.ust_tutar, 'not', c.not_metni,
    'onerilenGun', to_char(c.onerilen_gun, 'YYYY-MM-DD'), 'onerilenAralik', c.onerilen_aralik,
    'olusturma', iso(c.olusturma), 'kabulTarihi', iso(c.kabul_tarihi), 'kabulMetni', c.kabul_metni)
$$;
revoke execute on function j_talep_cevabi(talep_cevaplari) from public, anon, authenticated;

create or replace function j_randevu(r randevular) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', r.id, 'musteriId', r.musteri_id, 'aracId', r.arac_id, 'talepId', r.talep_id,
    'gun', to_char(r.gun, 'YYYY-MM-DD'), 'aralik', r.aralik, 'durum', r.durum,
    'onerilenGun', to_char(r.onerilen_gun, 'YYYY-MM-DD'), 'onerilenAralik', r.onerilen_aralik,
    'not', r.not_metni, 'isEmriId', r.is_emri_id, 'olusturma', iso(r.olusturma), 'guncelleme', iso(r.guncelleme))
$$;
revoke execute on function j_randevu(randevular) from public, anon, authenticated;

-- Dükkân açısından okunmamış: müşterinin açtığı ve hiç açılmamış talep ya da son okumadan sonra gelen müşteri mesajı
create or replace function talep_dukkan_okunmamis_mi(t talepler) returns boolean language sql stable security definer
  set search_path = public as $$
  select t.durum in ('yeni', 'cevaplandi', 'randevu_alindi') and (
           (t.kaynak = 'musteri' and t.dukkan_okuma is null)
        or exists (select 1 from talep_mesajlari m where m.talep_id = t.id and m.gonderen_tur = 'musteri'
                    and m.olusturma > coalesce(t.dukkan_okuma, '-infinity'::timestamptz)))
$$;
revoke execute on function talep_dukkan_okunmamis_mi(talepler) from public, anon, authenticated;

-- =====================================================================
-- Talepler: sayaç, liste, detay, okundu
-- =====================================================================
create or replace function talep_sayilari(p_dukkan uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  return (select jsonb_build_object(
            'yeni', count(*) filter (where t.durum = 'yeni'),
            'cevapBekleyen', count(*) filter (where t.durum = 'yeni'),
            'okunmamis', count(*) filter (where talep_dukkan_okunmamis_mi(t)),
            -- Menü rozeti: yeni ya da okunmamış talep (ikisi birden olan bir kez sayılır)
            'rozet', count(*) filter (where t.durum = 'yeni' or talep_dukkan_okunmamis_mi(t)))
            from talepler t where t.dukkan_id = p_dukkan);
end $$;

create or replace function talepleri_listele(p_dukkan uuid, p_sorgu jsonb) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare v_limit int; v_offset int;
        v_durum text := nullif(p_sorgu->>'durum', '');
        v_ara text := nullif(btrim(coalesce(p_sorgu->>'arama', '')), '');
        v_metin text; v_plaka text;
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  select o_limit, o_offset into v_limit, v_offset from sayfa_dogrula(p_sorgu);
  if v_durum is not null and v_durum not in ('acik', 'yeni', 'cevaplandi', 'randevu_alindi', 'kapandi', 'is_emrine_dondu', 'iptal') then
    raise exception 'gecersiz_bilgi';
  end if;
  v_metin := tr_kucuk(coalesce(v_ara, ''));
  v_plaka := upper(regexp_replace(coalesce(v_ara, ''), '\s', '', 'g'));
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'talep', j_talep(t),
             'musteri', jsonb_build_object('id', m.id, 'ad', m.ad, 'telefon', m.telefon),
             'arac', case when a.id is null then null
                          else jsonb_build_object('id', a.id, 'plaka', a.plaka, 'marka', coalesce(a.marka, ''), 'model', coalesce(a.model, '')) end,
             'sonMesaj', (select jsonb_build_object('metin', left(sm.metin, 200), 'gonderenTur', sm.gonderen_tur, 'olusturma', iso(sm.olusturma))
                            from talep_mesajlari sm where sm.talep_id = t.id order by sm.olusturma desc, sm.id desc limit 1),
             'okunmamis', talep_dukkan_okunmamis_mi(t),
             'medyaSayisi', (select count(*) from talep_medyalari md where md.talep_id = t.id))
           order by t.guncelleme desc, t.id desc)
      from (select t2.* from talepler t2
              join musteriler m2 on m2.id = t2.musteri_id
              left join araclar a2 on a2.id = t2.arac_id
             where t2.dukkan_id = p_dukkan
               and (v_durum is null
                    or (v_durum = 'acik' and t2.durum in ('yeni', 'cevaplandi', 'randevu_alindi'))
                    or t2.durum = v_durum)
               and (v_ara is null
                    or strpos(tr_kucuk(m2.ad), v_metin) > 0
                    or strpos(tr_kucuk(t2.aciklama), v_metin) > 0
                    or (v_plaka <> '' and a2.plaka is not null and strpos(a2.plaka, v_plaka) > 0))
             order by t2.guncelleme desc, t2.id desc
             limit v_limit offset v_offset) t
      join musteriler m on m.id = t.musteri_id
      left join araclar a on a.id = t.arac_id
  ), '[]'::jsonb);
end $$;

create or replace function talep_detay(p_talep uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare t talepler;
begin
  select * into t from talepler where id = p_talep;
  if t.id is null or not dukkan_uyesi_mi(t.dukkan_id) then raise exception 'yetki_yok'; end if;
  return jsonb_build_object(
    'talep', j_talep(t),
    'musteri', (select jsonb_build_object('id', m.id, 'ad', m.ad, 'telefon', m.telefon, 'whatsapp', m.telefon_whatsapp)
                  from musteriler m where m.id = t.musteri_id),
    'arac', (select jsonb_build_object('id', a.id, 'plaka', a.plaka, 'marka', coalesce(a.marka, ''), 'model', coalesce(a.model, ''))
               from araclar a where a.id = t.arac_id),
    'cevaplar', coalesce((select jsonb_agg(j_talep_cevabi(c) order by c.olusturma, c.id) from talep_cevaplari c where c.talep_id = t.id), '[]'::jsonb),
    'mesajlar', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'gonderenTur', x.gonderen_tur, 'metin', x.metin, 'olusturma', iso(x.olusturma))
                                           order by x.olusturma, x.id) from talep_mesajlari x where x.talep_id = t.id), '[]'::jsonb),
    'medya', coalesce((select jsonb_agg(jsonb_build_object('id', md.id, 'tur', md.tur, 'yol', md.yol) order by md.olusturma, md.id)
                         from talep_medyalari md where md.talep_id = t.id), '[]'::jsonb),
    'randevular', coalesce((select jsonb_agg(j_randevu(r) order by r.olusturma, r.id) from randevular r where r.talep_id = t.id), '[]'::jsonb));
end $$;

-- Üye okuyunca dükkân işareti, talebin müşterisi okuyunca müşteri işareti
create or replace function talep_okundu(p_talep uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid;
begin
  select dukkan_id into v_dukkan from talepler where id = p_talep;
  if v_dukkan is null then raise exception 'yetki_yok'; end if;
  if dukkan_uyesi_mi(v_dukkan) then
    update talepler set dukkan_okuma = now() where id = p_talep;
  elsif talep_benim_mi(p_talep) then
    update talepler set musteri_okuma = now() where id = p_talep;
  else
    raise exception 'yetki_yok';
  end if;
end $$;

-- =====================================================================
-- Talepler: usta adına açma (telefonla gelen), kapatma, iş emrine çevirme
-- =====================================================================
create or replace function talep_ac_dukkan(p_dukkan uuid, p_musteri uuid, p_arac uuid, p_tur text, p_aciklama text) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(p_dukkan) then raise exception 'abonelik_pasif'; end if;
  if not exists (select 1 from musteriler where id = p_musteri and dukkan_id = p_dukkan and kayit_durumu = 'aktif') then
    raise exception 'yetki_yok';
  end if;
  if p_tur not in ('ariza', 'genel_soru') or length(btrim(coalesce(p_aciklama, ''))) not between 1 and 2000 then
    raise exception 'gecersiz_bilgi';
  end if;
  if p_arac is not null and not exists (select 1 from arac_sahiplikleri
       where arac_id = p_arac and musteri_id = p_musteri and bitis is null) then
    raise exception 'arac_size_ait_degil';
  end if;
  insert into talepler (dukkan_id, musteri_id, arac_id, tur, aciklama, kaynak, dukkan_okuma)
    values (p_dukkan, p_musteri, p_arac, p_tur, btrim(p_aciklama), 'dukkan', now()) returning id into v_id;
  return v_id;
end $$;

create or replace function talep_kapat(p_talep uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare t talepler;
begin
  select * into t from talepler where id = p_talep for update;
  if t.id is null or not dukkan_uyesi_mi(t.dukkan_id) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(t.dukkan_id) then raise exception 'abonelik_pasif'; end if;
  if t.durum not in ('cevaplandi', 'randevu_alindi') then raise exception 'talep_durumu_uygun_degil'; end if;
  update talepler set durum = 'kapandi', guncelleme = now() where id = t.id;
end $$;

-- Araç dükkâna randevusuz geldi: talep tek dokunuşla iş emrine döner (randevudan_is_emri_ac ile aynı alanlar ve fiyat kuralı)
create or replace function talepten_is_emri_ac(p_talep uuid, p_km int default null) returns uuid
  language plpgsql security definer set search_path = public as $$
declare t talepler; v_sahip uuid; v_ie uuid; v_randevu uuid;
begin
  select * into t from talepler where id = p_talep for update;
  if t.id is null or not dukkan_uyesi_mi(t.dukkan_id) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(t.dukkan_id) then raise exception 'abonelik_pasif'; end if;
  if t.tur <> 'ariza' or t.arac_id is null or t.durum not in ('yeni', 'cevaplandi', 'randevu_alindi') then
    raise exception 'talep_durumu_uygun_degil';
  end if;
  if p_km is not null and p_km < 0 then raise exception 'gecersiz_bilgi'; end if;
  select musteri_id into v_sahip from arac_sahiplikleri where arac_id = t.arac_id and bitis is null;
  if v_sahip is distinct from t.musteri_id then raise exception 'arac_sahibi_degisti'; end if;
  -- Talebe bağlı ilk onaylı randevu "geldi" olur, diğer açık randevular iptal (randevudan ikinci iş emri açılamaz)
  select id into v_randevu from randevular where talep_id = t.id and durum = 'onaylandi' order by gun, id limit 1 for update;
  insert into is_emirleri (dukkan_id, no, arac_id, musteri_id, durum, sikayet, km)
    values (t.dukkan_id, sonraki_is_emri_no(t.dukkan_id), t.arac_id, t.musteri_id, 'kabul', t.aciklama, p_km)
    returning id into v_ie;
  insert into is_emri_durum_gecmisi (dukkan_id, is_emri_id, durum) values (t.dukkan_id, v_ie, 'kabul');
  if p_km is not null then update araclar set km = greatest(coalesce(km, 0), p_km) where id = t.arac_id; end if;
  perform talep_fiyatini_kaleme_tasi(t.id, v_ie);
  perform talep_randevularini_kapat(t.id, v_randevu, v_ie); -- ilk onaylı geldi, diğer açık randevular iptal
  update talepler set durum = 'is_emrine_dondu', is_emri_id = v_ie, guncelleme = now() where id = t.id;
  return v_ie;
end $$;

-- =====================================================================
-- Randevular: tarih aralığıyla liste, sayaç, usta adına randevu, ayarlar
-- =====================================================================
-- Panel randevu satırı: randevu, müşteri, araç, talep, kapalı gün ve kapasite işaretleri (iç yardımcı)
create or replace function j_randevu_satiri(r randevular, a dukkan_ayarlari) returns jsonb
  language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
           'randevu', j_randevu(r),
           'musteri', (select jsonb_build_object('id', m.id, 'ad', m.ad, 'telefon', m.telefon) from musteriler m where m.id = r.musteri_id),
           'arac', (select jsonb_build_object('id', ar.id, 'plaka', ar.plaka, 'marka', coalesce(ar.marka, ''), 'model', coalesce(ar.model, ''))
                      from araclar ar where ar.id = r.arac_id),
           'talep', (select jsonb_build_object('id', t.id, 'aciklama', t.aciklama) from talepler t where t.id = r.talep_id),
           'gunKapali', coalesce(extract(dow from r.gun)::int = any (a.kapali_gunler) or r.gun = any (a.kapali_tarihler), false),
           'kapasiteAsildi', coalesce((select count(*) from randevular x
                                        where x.dukkan_id = r.dukkan_id and x.gun = r.gun and x.aralik = r.aralik and x.durum = 'onaylandi')
                                      > case r.aralik when 'sabah' then a.randevu_sabah_kapasite else a.randevu_ogle_kapasite end, false))
$$;

create or replace function randevulari_listele(p_dukkan uuid, p_baslangic date, p_bitis date) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare a dukkan_ayarlari;
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if p_baslangic is null or p_bitis is null or p_bitis < p_baslangic or p_bitis - p_baslangic > 62 then
    raise exception 'gecersiz_bilgi';
  end if;
  select * into a from dukkan_ayarlari where dukkan_id = p_dukkan;
  return coalesce((
    select jsonb_agg(j_randevu_satiri(r, a) order by r.gun, (r.aralik = 'sabah') desc, r.olusturma, r.id)
      from randevular r
     where r.dukkan_id = p_dukkan and r.gun between p_baslangic and p_bitis
  ), '[]'::jsonb);
end $$;

-- Bekleyen istekler: bugün ve sonrası, onay bekleyen (sayaçla aynı kapsam; geçmiş günün isteği sayılmaz)
create or replace function bekleyen_randevu_istekleri(p_dukkan uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare a dukkan_ayarlari;
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  select * into a from dukkan_ayarlari where dukkan_id = p_dukkan;
  return coalesce((
    select jsonb_agg(j_randevu_satiri(r, a) order by r.gun, (r.aralik = 'sabah') desc, r.olusturma, r.id)
      from (select * from randevular x
             where x.dukkan_id = p_dukkan and x.durum = 'istendi' and x.gun >= bugun_istanbul()
             order by x.gun, x.olusturma limit 100) r
  ), '[]'::jsonb);
end $$;

create or replace function randevu_sayilari(p_dukkan uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  return (select jsonb_build_object(
            'bekleyenIstek', count(*) filter (where r.durum = 'istendi' and r.gun >= bugun_istanbul()),
            'bugun', count(*) filter (where r.durum = 'onaylandi' and r.gun = bugun_istanbul()))
            from randevular r where r.dukkan_id = p_dukkan);
end $$;

-- Telefonla/yüz yüze alınan randevu: doğrudan onaylı, kapasite ve kapalı gün kuralı aynı
create or replace function randevu_olustur_dukkan(p_dukkan uuid, p_musteri uuid, p_arac uuid, p_gun date, p_aralik text,
                                                  p_talep uuid default null, p_not text default null) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(p_dukkan) then raise exception 'abonelik_pasif'; end if;
  if p_aralik not in ('sabah', 'ogle') or p_gun is null or length(coalesce(p_not, '')) > 2000 then raise exception 'gecersiz_bilgi'; end if;
  if not exists (select 1 from musteriler where id = p_musteri and dukkan_id = p_dukkan and kayit_durumu = 'aktif') then
    raise exception 'yetki_yok';
  end if;
  if not exists (select 1 from arac_sahiplikleri where arac_id = p_arac and musteri_id = p_musteri and bitis is null) then
    raise exception 'arac_size_ait_degil';
  end if;
  if p_talep is not null and not exists (select 1 from talepler where id = p_talep and musteri_id = p_musteri) then
    raise exception 'yetki_yok';
  end if;
  perform 1 from dukkan_ayarlari where dukkan_id = p_dukkan for update; -- eşzamanlı onaylarla sıraya girer
  if coalesce(aralik_dolu_mu(p_dukkan, p_gun, p_aralik), true) then raise exception 'aralik_dolu'; end if;
  insert into randevular (dukkan_id, musteri_id, arac_id, talep_id, gun, aralik, durum, not_metni)
    values (p_dukkan, p_musteri, p_arac, p_talep, p_gun, p_aralik, 'onaylandi', nullif(btrim(coalesce(p_not, '')), ''))
    returning id into v_id;
  if p_talep is not null then
    update talepler set durum = 'randevu_alindi', guncelleme = now() where id = p_talep and durum in ('yeni', 'cevaplandi');
  end if;
  return v_id;
end $$;

create or replace function randevu_ayarlari(p_dukkan uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare a dukkan_ayarlari;
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  select * into a from dukkan_ayarlari where dukkan_id = p_dukkan;
  return jsonb_build_object(
    'sabahKapasite', coalesce(a.randevu_sabah_kapasite, 4),
    'ogleKapasite', coalesce(a.randevu_ogle_kapasite, 4),
    'kapaliGunler', to_jsonb(coalesce(a.kapali_gunler, '{0}'::int[])),
    'kapaliTarihler', coalesce((select jsonb_agg(to_char(d, 'YYYY-MM-DD') order by d) from unnest(a.kapali_tarihler) d), '[]'::jsonb));
end $$;

-- Yalnız sahip. Mevcut onaylı randevulara dokunmaz; geçmiş kapalı tarihler kaydedilmez.
create or replace function randevu_ayarlarini_guncelle(p_dukkan uuid, p_bilgi jsonb) returns void
  language plpgsql security definer set search_path = public as $$
declare v_sabah int; v_ogle int; v_gunler int[]; v_tarihler date[];
begin
  if not dukkan_sahibi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(p_dukkan) then raise exception 'abonelik_pasif'; end if;
  begin
    v_sabah := (p_bilgi->>'sabahKapasite')::int;
    v_ogle := (p_bilgi->>'ogleKapasite')::int;
    v_gunler := coalesce((select array_agg(distinct x::int order by x::int) from jsonb_array_elements_text(coalesce(p_bilgi->'kapaliGunler', '[]')) x), '{}');
    v_tarihler := coalesce((select array_agg(distinct x::date order by x::date) from jsonb_array_elements_text(coalesce(p_bilgi->'kapaliTarihler', '[]')) x
                             where x::date >= bugun_istanbul()), '{}');
  exception when others then raise exception 'gecersiz_bilgi';
  end;
  if v_sabah is null or v_ogle is null or v_sabah not between 0 and 50 or v_ogle not between 0 and 50
     or exists (select 1 from unnest(v_gunler) g where g not between 0 and 6) then
    raise exception 'gecersiz_bilgi';
  end if;
  insert into dukkan_ayarlari (dukkan_id, randevu_sabah_kapasite, randevu_ogle_kapasite, kapali_gunler, kapali_tarihler)
    values (p_dukkan, v_sabah, v_ogle, v_gunler, v_tarihler)
  on conflict (dukkan_id) do update set randevu_sabah_kapasite = excluded.randevu_sabah_kapasite,
    randevu_ogle_kapasite = excluded.randevu_ogle_kapasite, kapali_gunler = excluded.kapali_gunler,
    kapali_tarihler = excluded.kapali_tarihler;
end $$;

-- randevu_doluluk'un JSON hali (tek değer döner; istemci ve testler aynı biçimi kullanır)
create or replace function randevu_doluluk_listesi(p_dukkan uuid, p_baslangic date, p_bitis date) returns jsonb
  language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('gun', to_char(d.gun, 'YYYY-MM-DD'), 'aralik', d.aralik, 'dolu', d.dolu)
                            order by d.gun, (d.aralik = 'sabah') desc), '[]'::jsonb)
    from randevu_doluluk(p_dukkan, p_baslangic, p_bitis) d
$$;
