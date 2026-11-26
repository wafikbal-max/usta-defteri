-- Usta Defteri — uygulama (Repo sözleşmesi) SQL fonksiyonları.
-- Okuma görünümleri ve atomik yazmalar burada toplanır; JSON anahtarları TypeScript tipleriyle aynıdır (camelCase).
-- Çalıştırma sırası: sema → guvenlik → islemler → uygulama → giris → izinler. Tekrar çalıştırılabilir.

-- =====================================================================
-- JSON yardımcıları (TypeScript tipleriyle aynı anahtarlar)
-- `?` ile işaretli (isteğe bağlı) alanlar null ise anahtar hiç yazılmaz; `X | null` alanlar null kalır.
-- =====================================================================
create or replace function iso(p_an timestamptz) returns text language sql immutable as $$
  select to_char(p_an at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;

-- Türkçe küçük harf (veritabanı yerel ayarından bağımsız; arama için)
create or replace function tr_kucuk(p_metin text) returns text language sql immutable as $$
  select lower(translate(p_metin, 'IİÇĞÖŞÜ', 'ıiçğöşü'))
$$;

create or replace function j_dukkan(d dukkanlar) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', d.id,
    'name', d.ad,
    'address', coalesce(d.adres, ''),
    'phone', coalesce(d.telefon, ''),
    'taxOffice', coalesce(d.vergi_dairesi, ''),
    'taxNo', coalesce(d.vergi_no, ''),
    'nextWorkOrderNo', case when d.is_emri_yili = extract(year from (now() at time zone 'Europe/Istanbul'))::int
                            then d.is_emri_sayaci + 1 else 1 end,
    'workOrderYear', extract(year from (now() at time zone 'Europe/Istanbul'))::int,
    'createdAt', iso(d.olusturma),
    'updatedAt', iso(d.guncelleme))
$$;

create or replace function j_musteri(m musteriler) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', m.id, 'shopId', m.dukkan_id, 'createdAt', iso(m.olusturma), 'updatedAt', iso(m.guncelleme),
    'name', m.ad, 'phone', m.telefon, 'whatsappConsent', m.telefon_whatsapp)
$$;

create or replace function j_arac(a araclar) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', a.id, 'shopId', a.dukkan_id, 'createdAt', iso(a.olusturma), 'updatedAt', iso(a.guncelleme),
    'plate', a.plaka, 'brand', coalesce(a.marka, ''), 'model', coalesce(a.model, ''),
    'currentOwnerId', a.guncel_sahip_id,
    'ownerHistory', coalesce((select jsonb_agg(jsonb_build_object(
                                'customerId', s.musteri_id, 'from', iso(s.baslangic), 'to', iso(s.bitis))
                              order by s.baslangic, s.bitis nulls last)
                                from arac_sahiplikleri s where s.arac_id = a.id), '[]'::jsonb))
  || jsonb_strip_nulls(jsonb_build_object('vin', a.sasi_no, 'year', a.yil, 'km', a.km))
$$;

create or replace function j_is_emri(w is_emirleri) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', w.id, 'shopId', w.dukkan_id, 'createdAt', iso(w.olusturma), 'updatedAt', iso(w.guncelleme),
    'no', w.no, 'vehicleId', w.arac_id, 'customerId', w.musteri_id, 'status', w.durum, 'complaint', w.sikayet,
    'readyAt', iso(w.hazir_tarihi), 'deliveredAt', iso(w.teslim_tarihi))
  || jsonb_strip_nulls(jsonb_build_object('km', w.km))
$$;

-- Kalem: alış fiyatı ve parçacı yalnız kasa yetkisi olana verilir (maliyet tablosunun RLS kuralıyla aynı)
create or replace function j_kalem(k is_emri_kalemleri) returns jsonb
  language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', k.id, 'shopId', k.dukkan_id, 'createdAt', iso(k.olusturma), 'updatedAt', iso(k.guncelleme),
    'workOrderId', k.is_emri_id, 'type', k.tur, 'description', k.aciklama, 'qty', k.adet,
    'unitPrice', k.birim_fiyat, 'vatRate', k.kdv_orani, 'approved', k.onayli)
  || jsonb_strip_nulls(jsonb_build_object(
       'source', k.kaynak,
       'stockItemId', k.stok_karti_id,
       'purchasePrice', case when kasa_gorebilir_mi(k.dukkan_id)
                             then (select m.alis_fiyati from kalem_maliyetleri m where m.kalem_id = k.id) end,
       'supplierId', case when kasa_gorebilir_mi(k.dukkan_id)
                          then (select m.parcaci_id from kalem_maliyetleri m where m.kalem_id = k.id) end))
$$;

-- Müşteri bakiyesi: borç - ödeme (kuruş)
create or replace function musteri_bakiyesi(p_musteri uuid) returns bigint
  language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when c.tur = 'borc' then c.tutar else -c.tutar end), 0)::bigint
    from cari_hareketler c where c.musteri_id = p_musteri and dukkan_uyesi_mi(c.dukkan_id)
$$;

-- =====================================================================
-- Dükkân
-- =====================================================================
create or replace function dukkan_getir(p_dukkan uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare d dukkanlar;
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  select * into d from dukkanlar where id = p_dukkan;
  return j_dukkan(d);
end $$;

-- Dükkân bilgisini yalnız sahip değiştirir (dukkanlar RLS politikasıyla aynı)
create or replace function dukkan_guncelle(p_dukkan uuid, p_bilgi jsonb) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if not dukkan_sahibi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(p_dukkan) then raise exception 'abonelik_pasif'; end if;
  update dukkanlar set
    ad = case when p_bilgi ? 'name' then p_bilgi->>'name' else ad end,
    adres = case when p_bilgi ? 'address' then p_bilgi->>'address' else adres end,
    telefon = case when p_bilgi ? 'phone' then p_bilgi->>'phone' else telefon end,
    vergi_dairesi = case when p_bilgi ? 'taxOffice' then p_bilgi->>'taxOffice' else vergi_dairesi end,
    vergi_no = case when p_bilgi ? 'taxNo' then p_bilgi->>'taxNo' else vergi_no end,
    guncelleme = now()
  where id = p_dukkan;
end $$;

-- =====================================================================
-- Müşteriler
-- =====================================================================
create or replace function musterileri_listele(p_dukkan uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  return coalesce((select jsonb_agg(j_musteri(m) order by m.ad) from musteriler m
                    where m.dukkan_id = p_dukkan and m.kayit_durumu = 'aktif'), '[]'::jsonb);
end $$;

create or replace function musteri_guncelle(p_musteri uuid, p_bilgi jsonb) returns void
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid; v_telefon text;
begin
  select dukkan_id into v_dukkan from musteriler where id = p_musteri;
  if v_dukkan is null then raise exception 'musteri_bulunamadi'; end if;
  if not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  if p_bilgi ? 'name' and btrim(coalesce(p_bilgi->>'name', '')) = '' then raise exception 'gecersiz_bilgi'; end if;
  if p_bilgi ? 'phone' then
    v_telefon := p_bilgi->>'phone';
    if v_telefon is null or v_telefon !~ '^90[0-9]{10}$' then raise exception 'gecersiz_bilgi'; end if;
    if exists (select 1 from musteriler where dukkan_id = v_dukkan and telefon = v_telefon
                  and kayit_durumu = 'aktif' and id <> p_musteri) then
      raise exception 'telefon_kayitli';
    end if;
  end if;
  update musteriler set
    ad = case when p_bilgi ? 'name' then btrim(p_bilgi->>'name') else ad end,
    telefon = case when p_bilgi ? 'phone' then p_bilgi->>'phone' else telefon end,
    telefon_whatsapp = case when p_bilgi ? 'whatsappConsent' then (p_bilgi->>'whatsappConsent')::boolean else telefon_whatsapp end,
    guncelleme = now()
  where id = p_musteri;
end $$;

-- İç yardımcı: müşteri seçimi ya da yeni müşteri (araç oluştururken / sahip değişirken). Çağıran yetkiyi denetler.
create or replace function musteri_coz(p_dukkan uuid, p_sahip jsonb) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_ad text; v_telefon text;
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if p_sahip ? 'existingId' then
    select id into v_id from musteriler
     where id = (p_sahip->>'existingId')::uuid and dukkan_id = p_dukkan and kayit_durumu = 'aktif';
    if v_id is null then raise exception 'musteri_bulunamadi'; end if;
    return v_id;
  end if;
  v_ad := btrim(coalesce(p_sahip->'create'->>'name', ''));
  v_telefon := p_sahip->'create'->>'phone';
  if v_ad = '' or v_telefon is null or v_telefon !~ '^90[0-9]{10}$' then raise exception 'gecersiz_bilgi'; end if;
  if exists (select 1 from musteriler where dukkan_id = p_dukkan and telefon = v_telefon and kayit_durumu = 'aktif') then
    raise exception 'telefon_kayitli';
  end if;
  insert into musteriler (dukkan_id, ad, telefon, telefon_whatsapp)
    values (p_dukkan, v_ad, v_telefon, coalesce((p_sahip->'create'->>'whatsappConsent')::boolean, true))
    returning id into v_id;
  return v_id;
end $$;

-- =====================================================================
-- Araçlar
-- =====================================================================
-- p_arama: Türkçe küçük harfe çevrilmiş müşteri adı araması; p_plaka_arama: normalize plaka parçası
create or replace function araclari_listele(p_dukkan uuid, p_arama text default '', p_plaka_arama text default null)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'vehicle', j_arac(a),
             'owner', case when m.id is null then null else j_musteri(m) end,
             'openWorkOrder', case when w.id is null then null else j_is_emri(w) end,
             'balance', case when m.id is null then 0 else musteri_bakiyesi(m.id) end)
           order by (w.id is null), coalesce(w.guncelleme, a.guncelleme) desc)
      from araclar a
      left join musteriler m on m.id = a.guncel_sahip_id
      left join lateral (select x.* from is_emirleri x where x.arac_id = a.id and x.durum <> 'teslim'
                          order by x.olusturma desc limit 1) w on true
     where a.dukkan_id = p_dukkan
       and (coalesce(btrim(p_arama), '') = ''
            or (coalesce(p_plaka_arama, '') <> '' and position(p_plaka_arama in a.plaka) > 0)
            or (m.id is not null and position(p_arama in tr_kucuk(m.ad)) > 0))
  ), '[]'::jsonb);
end $$;

create or replace function arac_plakayla(p_dukkan uuid, p_plaka text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare a araclar;
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  select * into a from araclar where dukkan_id = p_dukkan and plaka = p_plaka;
  if a.id is null then return null; end if;
  return j_arac(a);
end $$;

create or replace function arac_detay(p_arac uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare a araclar;
begin
  select * into a from araclar where id = p_arac;
  if a.id is null then return null; end if;
  if not dukkan_uyesi_mi(a.dukkan_id) then raise exception 'yetki_yok'; end if;
  return jsonb_build_object(
    'vehicle', j_arac(a),
    'owner', (select j_musteri(m) from musteriler m where m.id = a.guncel_sahip_id),
    'ownerHistory', coalesce((select jsonb_agg(jsonb_build_object(
                         'customer', (select j_musteri(m) from musteriler m where m.id = s.musteri_id),
                         'from', iso(s.baslangic), 'to', iso(s.bitis))
                       order by s.baslangic, s.bitis nulls last)
                         from arac_sahiplikleri s where s.arac_id = a.id), '[]'::jsonb),
    'workOrders', coalesce((select jsonb_agg(jsonb_build_object(
                         'workOrder', j_is_emri(w),
                         'vehicle', j_arac(a),
                         'customer', (select j_musteri(m) from musteriler m where m.id = w.musteri_id),
                         'items', coalesce((select jsonb_agg(j_kalem(k) order by k.olusturma, k.id)
                                              from is_emri_kalemleri k where k.is_emri_id = w.id), '[]'::jsonb),
                         'hasPendingQuote', exists (select 1 from teklifler t where t.is_emri_id = w.id and t.durum = 'bekliyor'))
                       order by w.olusturma desc)
                         from is_emirleri w where w.arac_id = a.id), '[]'::jsonb),
    'ownerBalance', case when a.guncel_sahip_id is null then 0 else musteri_bakiyesi(a.guncel_sahip_id) end);
end $$;

-- Araç + (gerekirse) yeni müşteri + açık sahiplik dönemi tek işlemde
create or replace function arac_olustur(p_dukkan uuid, p_bilgi jsonb) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare v_plaka text := p_bilgi->>'plate'; v_marka text := btrim(coalesce(p_bilgi->>'brand', ''));
        v_sahip uuid; v_arac uuid; a araclar;
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(p_dukkan) then raise exception 'abonelik_pasif'; end if;
  if v_plaka is null or v_plaka !~ '^[0-9]{2}[A-Z]{1,3}[0-9]{1,5}$' or v_marka = '' then raise exception 'gecersiz_bilgi'; end if;
  if exists (select 1 from araclar where dukkan_id = p_dukkan and plaka = v_plaka) then raise exception 'plaka_kayitli'; end if;
  v_sahip := musteri_coz(p_dukkan, p_bilgi->'owner');
  insert into araclar (dukkan_id, plaka, marka, model, yil, km, sasi_no, guncel_sahip_id)
    values (p_dukkan, v_plaka, v_marka, btrim(coalesce(p_bilgi->>'model', '')),
            (p_bilgi->>'year')::int, (p_bilgi->>'km')::int, nullif(btrim(coalesce(p_bilgi->>'vin', '')), ''), v_sahip)
    returning id into v_arac;
  insert into arac_sahiplikleri (dukkan_id, arac_id, musteri_id) values (p_dukkan, v_arac, v_sahip);
  select * into a from araclar where id = v_arac;
  return j_arac(a);
end $$;

create or replace function arac_guncelle(p_arac uuid, p_bilgi jsonb) returns void
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid;
begin
  select dukkan_id into v_dukkan from araclar where id = p_arac;
  if v_dukkan is null then raise exception 'arac_bulunamadi'; end if;
  if not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  update araclar set
    marka = case when p_bilgi ? 'brand' then p_bilgi->>'brand' else marka end,
    model = case when p_bilgi ? 'model' then p_bilgi->>'model' else model end,
    yil = case when p_bilgi ? 'year' then (p_bilgi->>'year')::int else yil end,
    km = case when p_bilgi ? 'km' then (p_bilgi->>'km')::int else km end,
    sasi_no = case when p_bilgi ? 'vin' then nullif(btrim(coalesce(p_bilgi->>'vin', '')), '') else sasi_no end,
    guncelleme = now()
  where id = p_arac;
end $$;

-- Araç satıldı: eski sahibin dönemi kapanır, yeni dönem açılır (eski sahibin borcu eskide kalır)
create or replace function sahip_degistir(p_arac uuid, p_sahip jsonb) returns void
  language plpgsql security definer set search_path = public as $$
declare a araclar; v_yeni uuid; v_an timestamptz := now();
begin
  select * into a from araclar where id = p_arac for update;
  if a.id is null then raise exception 'arac_bulunamadi'; end if;
  if not dukkan_uyesi_mi(a.dukkan_id) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(a.dukkan_id) then raise exception 'abonelik_pasif'; end if;
  v_yeni := musteri_coz(a.dukkan_id, p_sahip);
  if v_yeni = a.guncel_sahip_id then raise exception 'ayni_sahip'; end if;
  update arac_sahiplikleri set bitis = v_an where arac_id = p_arac and bitis is null;
  insert into arac_sahiplikleri (dukkan_id, arac_id, musteri_id, baslangic) values (a.dukkan_id, p_arac, v_yeni, v_an);
  update araclar set guncel_sahip_id = v_yeni, guncelleme = v_an where id = p_arac;
end $$;
