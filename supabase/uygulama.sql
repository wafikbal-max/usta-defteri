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

-- Detaylı alanlar (Plan 3) yalnız doluysa yazılır (TypeScript'te isteğe bağlı)
create or replace function j_musteri(m musteriler) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', m.id, 'shopId', m.dukkan_id, 'createdAt', iso(m.olusturma), 'updatedAt', iso(m.guncelleme),
    'name', m.ad, 'phone', m.telefon, 'whatsappConsent', m.telefon_whatsapp)
  || jsonb_strip_nulls(jsonb_build_object(
    'phone2', m.telefon2, 'address', m.adres, 'city', m.il, 'district', m.ilce, 'kind', m.tur,
    'companyTitle', m.unvan, 'taxOffice', m.vergi_dairesi, 'taxNo', m.vergi_no,
    'birthday', to_char(m.dogum_gunu, 'YYYY-MM-DD'), 'source', m.kaynak, 'sourceNote', m.kaynak_not, 'note', m.not_metni,
    'kvkkConsentAt', iso(m.kvkk_onay_tarihi), 'campaignConsentAt', iso(m.kampanya_izin_tarihi)))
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
  || jsonb_strip_nulls(jsonb_build_object('vin', a.sasi_no, 'year', a.yil, 'km', a.km,
       'fuel', a.yakit, 'transmission', a.vites, 'engineSize', a.motor_hacmi, 'engineNo', a.motor_no, 'color', a.renk,
       'inspectionUntil', to_char(a.muayene_bitis, 'YYYY-MM-DD'), 'insuranceUntil', to_char(a.sigorta_bitis, 'YYYY-MM-DD'),
       'cascoUntil', to_char(a.kasko_bitis, 'YYYY-MM-DD'), 'note', a.not_metni))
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
revoke execute on function j_kalem(is_emri_kalemleri) from public, anon, authenticated;

-- Müşteri bakiyesi: borç - ödeme (kuruş)
create or replace function musteri_bakiyesi(p_musteri uuid) returns bigint
  language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when c.tur = 'borc' then c.tutar else -c.tutar end), 0)::bigint
    from cari_hareketler c where c.musteri_id = p_musteri and dukkan_uyesi_mi(c.dukkan_id)
$$;
revoke execute on function musteri_bakiyesi(uuid) from public, anon, authenticated;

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

-- İç yardımcı: detaylı müşteri alanları (Plan 3). Anahtar varsa yazılır; boş metin ya da null siler.
-- Biçim: doğum günü gerçek takvim günü, vergi no 10–11 rakam, ikinci telefon 90XXXXXXXXXX. Bireyselde firma alanları silinir.
create or replace function metin_ya_da_null(p jsonb, p_anahtar text) returns text language sql immutable as $$
  select nullif(btrim(coalesce(p->>p_anahtar, '')), '')
$$;

create or replace function musteri_ayrinti_yaz(p_musteri uuid, p_bilgi jsonb) returns void
  language plpgsql security definer set search_path = public as $$
declare v jsonb := p_bilgi; v_dogum date; v_metin text;
begin
  v_metin := metin_ya_da_null(v, 'birthday');
  if v ? 'birthday' and v_metin is not null then
    begin
      v_dogum := v_metin::date;
    exception when others then raise exception 'gecersiz_bilgi';
    end;
    if to_char(v_dogum, 'YYYY-MM-DD') <> v_metin then raise exception 'gecersiz_bilgi'; end if;
  end if;
  if v ? 'taxNo' and metin_ya_da_null(v, 'taxNo') !~ '^[0-9]{10,11}$' then raise exception 'gecersiz_bilgi'; end if;
  if v ? 'phone2' and metin_ya_da_null(v, 'phone2') !~ '^90[0-9]{10}$' then raise exception 'gecersiz_bilgi'; end if;
  if v ? 'kind' and coalesce(v->>'kind', '') not in ('bireysel', 'firma') then raise exception 'gecersiz_bilgi'; end if;
  if v ? 'source' and v->>'source' is not null and v->>'source' not in ('tavsiye', 'google', 'sosyal_medya', 'yoldan', 'diger') then
    raise exception 'gecersiz_bilgi';
  end if;
  begin
    perform (v->>'kvkkConsentAt')::timestamptz, (v->>'campaignConsentAt')::timestamptz;
  exception when others then raise exception 'gecersiz_bilgi';
  end;
  update musteriler set
    telefon2 = case when v ? 'phone2' then metin_ya_da_null(v, 'phone2') else telefon2 end,
    adres = case when v ? 'address' then metin_ya_da_null(v, 'address') else adres end,
    il = case when v ? 'city' then metin_ya_da_null(v, 'city') else il end,
    ilce = case when v ? 'district' then metin_ya_da_null(v, 'district') else ilce end,
    tur = case when v ? 'kind' then v->>'kind' else tur end,
    unvan = case when v ? 'companyTitle' then metin_ya_da_null(v, 'companyTitle') else unvan end,
    vergi_dairesi = case when v ? 'taxOffice' then metin_ya_da_null(v, 'taxOffice') else vergi_dairesi end,
    vergi_no = case when v ? 'taxNo' then metin_ya_da_null(v, 'taxNo') else vergi_no end,
    dogum_gunu = case when v ? 'birthday' then v_dogum else dogum_gunu end,
    kaynak = case when v ? 'source' then v->>'source' else kaynak end,
    kaynak_not = case when v ? 'sourceNote' then metin_ya_da_null(v, 'sourceNote') else kaynak_not end,
    not_metni = case when v ? 'note' then metin_ya_da_null(v, 'note') else not_metni end,
    kvkk_onay_tarihi = case when v ? 'kvkkConsentAt' then (v->>'kvkkConsentAt')::timestamptz else kvkk_onay_tarihi end,
    kampanya_izin_tarihi = case when v ? 'campaignConsentAt' then (v->>'campaignConsentAt')::timestamptz else kampanya_izin_tarihi end
  where id = p_musteri;
  -- Bireysel müşteride firma bilgisi tutulmaz
  update musteriler set unvan = null, vergi_dairesi = null, vergi_no = null
   where id = p_musteri and tur = 'bireysel' and (unvan is not null or vergi_dairesi is not null or vergi_no is not null);
end $$;
revoke execute on function musteri_ayrinti_yaz(uuid, jsonb) from public, anon, authenticated;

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
  perform musteri_ayrinti_yaz(p_musteri, p_bilgi);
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
revoke execute on function musteri_coz(uuid, jsonb) from public, anon, authenticated;

-- =====================================================================
-- Araçlar
-- =====================================================================
-- p_arama: Türkçe küçük harfe çevrilmiş müşteri adı araması; p_plaka_arama: normalize plaka parçası
-- p_sayfa (Plan 3): { limit, offset } verilirse plaka + id sırasıyla sayfalanır; verilmezse eski davranış (tam liste)
drop function if exists araclari_listele(uuid, text, text);
create or replace function araclari_listele(p_dukkan uuid, p_arama text default '', p_plaka_arama text default null,
                                            p_sayfa jsonb default null)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_limit int; v_offset int;
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if p_sayfa is not null then
    select o_limit, o_offset into v_limit, v_offset from sayfa_dogrula(p_sayfa);
    return coalesce((
      select jsonb_agg(jsonb_build_object(
               'vehicle', j_arac(a),
               'owner', case when m.id is null then null else j_musteri(m) end,
               'openWorkOrder', case when w.id is null then null else j_is_emri(w) end,
               'balance', case when m.id is null then 0 else musteri_bakiyesi(m.id) end)
             order by a.plaka, a.id)
        from (select a2.* from araclar a2 left join musteriler m2 on m2.id = a2.guncel_sahip_id
               where a2.dukkan_id = p_dukkan
                 and (coalesce(btrim(p_arama), '') = ''
                      or (coalesce(p_plaka_arama, '') <> '' and position(p_plaka_arama in a2.plaka) > 0)
                      or (m2.id is not null and position(p_arama in tr_kucuk(m2.ad)) > 0))
               order by a2.plaka, a2.id limit v_limit offset v_offset) a
        left join musteriler m on m.id = a.guncel_sahip_id
        left join lateral (select x.* from is_emirleri x where x.arac_id = a.id and x.durum <> 'teslim'
                            order by x.olusturma desc limit 1) w on true), '[]'::jsonb);
  end if;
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
  perform arac_ayrinti_yaz(v_arac, p_bilgi);
  select * into a from araclar where id = v_arac;
  return j_arac(a);
end $$;

-- İç yardımcı: detaylı araç alanları (Plan 3). Anahtar varsa yazılır; boş metin ya da null siler.
-- Tarihler gerçek takvim günü, yakıt/vites bilinen değer.
create or replace function takvim_gunu(p jsonb, p_anahtar text) returns date
  language plpgsql immutable set search_path = public as $$
declare v_metin text := metin_ya_da_null(p, p_anahtar); v date;
begin
  if v_metin is null then return null; end if;
  begin
    v := v_metin::date;
  exception when others then raise exception 'gecersiz_bilgi';
  end;
  if to_char(v, 'YYYY-MM-DD') <> v_metin then raise exception 'gecersiz_bilgi'; end if;
  return v;
end $$;

create or replace function arac_ayrinti_yaz(p_arac uuid, p_bilgi jsonb) returns void
  language plpgsql security definer set search_path = public as $$
declare v jsonb := p_bilgi; v_muayene date := takvim_gunu(p_bilgi, 'inspectionUntil');
        v_sigorta date := takvim_gunu(p_bilgi, 'insuranceUntil'); v_kasko date := takvim_gunu(p_bilgi, 'cascoUntil');
begin
  if v ? 'fuel' and v->>'fuel' is not null and v->>'fuel' not in ('benzin', 'dizel', 'lpg', 'hibrit', 'elektrik') then raise exception 'gecersiz_bilgi'; end if;
  if v ? 'transmission' and v->>'transmission' is not null and v->>'transmission' not in ('manuel', 'otomatik') then raise exception 'gecersiz_bilgi'; end if;
  update araclar set
    yakit = case when v ? 'fuel' then v->>'fuel' else yakit end,
    vites = case when v ? 'transmission' then v->>'transmission' else vites end,
    motor_hacmi = case when v ? 'engineSize' then metin_ya_da_null(v, 'engineSize') else motor_hacmi end,
    motor_no = case when v ? 'engineNo' then metin_ya_da_null(v, 'engineNo') else motor_no end,
    renk = case when v ? 'color' then metin_ya_da_null(v, 'color') else renk end,
    muayene_bitis = case when v ? 'inspectionUntil' then v_muayene else muayene_bitis end,
    sigorta_bitis = case when v ? 'insuranceUntil' then v_sigorta else sigorta_bitis end,
    kasko_bitis = case when v ? 'cascoUntil' then v_kasko else kasko_bitis end,
    not_metni = case when v ? 'note' then metin_ya_da_null(v, 'note') else not_metni end
  where id = p_arac;
end $$;
revoke execute on function arac_ayrinti_yaz(uuid, jsonb) from public, anon, authenticated;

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
  perform arac_ayrinti_yaz(p_arac, p_bilgi);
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

-- =====================================================================
-- İş emirleri (Task 3)
-- =====================================================================
create or replace function j_teklif(t teklifler) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', t.id, 'shopId', t.dukkan_id, 'createdAt', iso(t.gonderim), 'updatedAt', iso(coalesce(t.karar_tarihi, t.gonderim)),
    'workOrderId', t.is_emri_id, 'itemIds', to_jsonb(t.kalem_idler), 'status', t.durum,
    'sentAt', iso(t.gonderim), 'decidedAt', iso(t.karar_tarihi), 'decidedVia', t.karar_yolu)
$$;

create or replace function j_cari(c cari_hareketler) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', c.id, 'shopId', c.dukkan_id, 'createdAt', iso(c.olusturma), 'updatedAt', iso(c.olusturma),
    'customerId', c.musteri_id, 'kind', c.tur, 'amount', c.tutar, 'date', iso(c.tarih))
  || jsonb_strip_nulls(jsonb_build_object('workOrderId', c.is_emri_id, 'method', c.yontem, 'note', c.not_metni))
$$;

create or replace function j_onay(r onay_kayitlari) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', r.id, 'shopId', r.dukkan_id, 'createdAt', iso(r.karar_tarihi), 'updatedAt', iso(r.karar_tarihi),
    'quoteId', r.teklif_id, 'workOrderId', r.is_emri_id, 'decidedVia', r.karar_yolu, 'decision', r.karar,
    'decidedAt', iso(r.karar_tarihi), 'userAgent', r.kullanici_bilgisi, 'consentText', r.onay_metni)
$$;

create or replace function j_stok_hareketi(h stok_hareketleri) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', h.id, 'shopId', h.dukkan_id, 'createdAt', iso(h.tarih), 'updatedAt', iso(h.tarih),
    'stockItemId', h.stok_karti_id, 'delta', h.degisim, 'reason', h.neden, 'unitCost', h.birim_maliyet, 'date', iso(h.tarih))
  || jsonb_strip_nulls(jsonb_build_object('workOrderId', h.is_emri_id, 'workOrderItemId', h.kalem_id,
                                          'supplierId', h.parcaci_id, 'note', h.not_metni))
$$;
revoke execute on function j_stok_hareketi(stok_hareketleri) from public, anon, authenticated;

-- İş emri numarası yalnız sunucuda üretilir: istemci (authenticated) is_emirleri'ne doğrudan ekleyemez.
-- is_emri_ac / randevudan_is_emri_ac security definer olduğu için current_user sahibidir, etkilenmez.
create or replace function dogrudan_is_emri_yok() returns trigger
  language plpgsql set search_path = public as $$ -- invoker: current_user istemci mi yoksa güvenilir fonksiyon mu ayırt edilir
begin
  if current_user = 'authenticated' then raise exception 'dogrudan_is_emri_yok'; end if;
  return new;
end $$;
revoke execute on function dogrudan_is_emri_yok() from public, anon, authenticated;
drop trigger if exists dogrudan_is_emri_yok on is_emirleri;
create trigger dogrudan_is_emri_yok before insert on is_emirleri for each row execute function dogrudan_is_emri_yok();

-- İç yardımcı: iş emrini kilitleyerek okur, üyelik denetler; yazmada abonelik ve teslim kilidini de denetler
create or replace function is_emri_kilitle(p_is_emri uuid) returns is_emirleri
  language plpgsql security definer set search_path = public as $$
declare w is_emirleri;
begin
  select * into w from is_emirleri where id = p_is_emri for update;
  if w.id is null then raise exception 'is_emri_bulunamadi'; end if;
  if not dukkan_uyesi_mi(w.dukkan_id) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(w.dukkan_id) then raise exception 'abonelik_pasif'; end if;
  if w.durum = 'teslim' then raise exception 'is_emri_kilitli'; end if;
  return w;
end $$;
revoke execute on function is_emri_kilitle(uuid) from public, anon, authenticated;

create or replace function is_emri_ac(p_arac uuid, p_sikayet text, p_km int default null) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare a araclar; v_sahip uuid; w is_emirleri;
begin
  select * into a from araclar where id = p_arac for update;
  if a.id is null then raise exception 'arac_bulunamadi'; end if;
  if not dukkan_uyesi_mi(a.dukkan_id) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(a.dukkan_id) then raise exception 'abonelik_pasif'; end if;
  if p_km is not null and p_km < 0 then raise exception 'gecersiz_bilgi'; end if;
  -- Borç bugünkü sahibe yazılacak: açık sahiplik dönemi
  select musteri_id into v_sahip from arac_sahiplikleri where arac_id = a.id and bitis is null;
  v_sahip := coalesce(v_sahip, a.guncel_sahip_id);
  if v_sahip is null then raise exception 'musteri_bulunamadi'; end if;
  insert into is_emirleri (dukkan_id, no, arac_id, musteri_id, durum, sikayet, km)
    values (a.dukkan_id, sonraki_is_emri_no(a.dukkan_id), a.id, v_sahip, 'kabul', btrim(coalesce(p_sikayet, '')), p_km)
    returning * into w;
  insert into is_emri_durum_gecmisi (dukkan_id, is_emri_id, durum, degisim) values (w.dukkan_id, w.id, 'kabul', w.olusturma);
  if p_km is not null and (a.km is null or p_km > a.km) then
    update araclar set km = p_km, guncelleme = w.olusturma where id = a.id;
  end if;
  return j_is_emri(w);
end $$;

-- Teslim edilmemiş iş emirleri (son güncellenen önce); toplam istemcide domain kuralıyla hesaplanır
create or replace function acik_is_emirleri(p_dukkan uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'workOrder', j_is_emri(w),
             'vehicle', j_arac(a),
             'customer', j_musteri(m),
             'items', coalesce((select jsonb_agg(j_kalem(k) order by k.olusturma, k.id)
                                  from is_emri_kalemleri k where k.is_emri_id = w.id), '[]'::jsonb),
             'hasPendingQuote', exists (select 1 from teklifler t where t.is_emri_id = w.id and t.durum = 'bekliyor'))
           order by w.guncelleme desc)
      from is_emirleri w
      join araclar a on a.id = w.arac_id
      join musteriler m on m.id = w.musteri_id
     where w.dukkan_id = p_dukkan and w.durum <> 'teslim'
  ), '[]'::jsonb);
end $$;

-- İş emri detayı. Maliyet (alış fiyatı, parçacı, stok hareketleri) yalnız kasa yetkisi olana; yoksa boş gelir.
create or replace function is_emri_detay(p_is_emri uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare w is_emirleri; v_maliyet boolean;
begin
  select * into w from is_emirleri where id = p_is_emri;
  if w.id is null then return null; end if;
  if not dukkan_uyesi_mi(w.dukkan_id) then raise exception 'yetki_yok'; end if;
  v_maliyet := kasa_gorebilir_mi(w.dukkan_id);
  return jsonb_build_object(
    'shop', (select j_dukkan(d) from dukkanlar d where d.id = w.dukkan_id),
    'workOrder', j_is_emri(w),
    'vehicle', (select j_arac(a) from araclar a where a.id = w.arac_id),
    'customer', (select j_musteri(m) from musteriler m where m.id = w.musteri_id),
    'items', coalesce((select jsonb_agg(j_kalem(k) order by k.olusturma, k.id)
                         from is_emri_kalemleri k where k.is_emri_id = w.id), '[]'::jsonb),
    'quotes', coalesce((select jsonb_agg(j_teklif(t) order by t.gonderim desc)
                          from teklifler t where t.is_emri_id = w.id), '[]'::jsonb),
    'ledger', coalesce((select jsonb_agg(j_cari(c) order by c.tarih, c.tur, c.olusturma)
                          from cari_hareketler c where c.is_emri_id = w.id), '[]'::jsonb),
    'approvals', coalesce((select jsonb_agg(j_onay(r) order by r.karar_tarihi desc)
                             from onay_kayitlari r where r.is_emri_id = w.id), '[]'::jsonb),
    'trackingToken', (select l.token from takip_linkleri l where l.is_emri_id = w.id and l.iptal is null
                       order by l.olusturma desc limit 1),
    'stockNames', coalesce((select jsonb_object_agg(s.id, s.ad) from stok_kartlari s
                             where s.id in (select k.stok_karti_id from is_emri_kalemleri k where k.is_emri_id = w.id)), '{}'::jsonb),
    'supplierNames', case when v_maliyet then
                       coalesce((select jsonb_object_agg(p.id, p.ad) from parcacilar p
                                  where p.id in (select km.parcaci_id from kalem_maliyetleri km
                                                   join is_emri_kalemleri k on k.id = km.kalem_id
                                                  where k.is_emri_id = w.id)), '{}'::jsonb)
                     else '{}'::jsonb end,
    'movements', case when v_maliyet then
                   coalesce((select jsonb_agg(j_stok_hareketi(h) order by h.tarih)
                              from stok_hareketleri h where h.is_emri_id = w.id), '[]'::jsonb)
                 else '[]'::jsonb end,
    'costVisible', v_maliyet,
    'customerBalance', musteri_bakiyesi(w.musteri_id));
end $$;

-- Durum değişikliği (teslim hariç: is_emri_teslim_et). Kurallar src/domain/workOrder.ts canChangeStatus ile aynı.
create or replace function is_emri_durum(p_is_emri uuid, p_durum text) returns void
  language plpgsql security definer set search_path = public as $$
declare w is_emirleri := is_emri_kilitle(p_is_emri);
begin
  if p_durum = 'teslim' then raise exception 'teslim_icin_teslim_et'; end if;
  if p_durum is null or p_durum = w.durum or p_durum not in ('kabul', 'serviste', 'hazir') then
    raise exception 'durum_gecilemez';
  end if;
  if exists (select 1 from teklifler where is_emri_id = w.id and durum = 'bekliyor') then
    raise exception 'bekleyen_teklif_var';
  end if;
  update is_emirleri set durum = p_durum, guncelleme = now(),
                         hazir_tarihi = case when p_durum = 'hazir' then now() end
   where id = w.id;
  insert into is_emri_durum_gecmisi (dukkan_id, is_emri_id, durum) values (w.dukkan_id, w.id, p_durum);
end $$;

create or replace function sikayet_guncelle(p_is_emri uuid, p_sikayet text) returns void
  language plpgsql security definer set search_path = public as $$
declare w is_emirleri := is_emri_kilitle(p_is_emri);
begin
  update is_emirleri set sikayet = btrim(coalesce(p_sikayet, '')), guncelleme = now() where id = w.id;
end $$;

-- Teslim: durum + geçmiş + onaylı kalem toplamı kadar borç (0 ise borç yok) + varsa tahsilat ve kasa girişi.
-- Tek fonksiyon = tek işlem: biri hata verirse hiçbiri yazılmaz.
create or replace function is_emri_teslim_et(p_is_emri uuid, p_tutar bigint default null, p_yontem text default null)
  returns void language plpgsql security definer set search_path = public as $$
declare w is_emirleri := is_emri_kilitle(p_is_emri); v_borc bigint; v_an timestamptz := now();
begin
  if exists (select 1 from teklifler where is_emri_id = w.id and durum = 'bekliyor') then
    raise exception 'bekleyen_teklif_var';
  end if;
  if p_tutar is not null then
    if p_tutar <= 0 then raise exception 'tutar_gecersiz'; end if;
    if p_yontem is null or p_yontem not in ('nakit', 'kart', 'havale') then raise exception 'odeme_yontemi_hatali'; end if;
  end if;
  -- TEMEL KURAL: borç = onaylı kalemlerin brüt toplamı (src/domain/rules.ts deliveryDebtAmount ile aynı)
  select coalesce(sum(kalem_brut(k.adet, k.birim_fiyat, k.kdv_orani)), 0) into v_borc
    from is_emri_kalemleri k where k.is_emri_id = w.id and k.onayli;
  if v_borc > 0 then
    insert into cari_hareketler (dukkan_id, musteri_id, is_emri_id, tur, tutar, tarih)
      values (w.dukkan_id, w.musteri_id, w.id, 'borc', v_borc, v_an);
  end if;
  update is_emirleri set durum = 'teslim', teslim_tarihi = v_an, hazir_tarihi = coalesce(hazir_tarihi, v_an), guncelleme = v_an
   where id = w.id;
  insert into is_emri_durum_gecmisi (dukkan_id, is_emri_id, durum, degisim) values (w.dukkan_id, w.id, 'teslim', v_an);
  -- Takip linki teslimden 30 gün sonra geçersiz olur (src/domain/tracking.ts LINK_VALID_DAYS_AFTER_DELIVERY)
  update takip_linkleri set son_kullanma = v_an + interval '30 days' where is_emri_id = w.id and iptal is null;
  if p_tutar is not null then
    perform tahsilat_yaz(w.musteri_id, p_tutar, p_yontem, w.id);
  end if;
end $$;

-- =====================================================================
-- Kalemler, teklif ve takip bağlantısı (Task 4)
-- Kurallar Dexie repo ile aynı: src/data/dexie/workOrderRepo.ts, stockRepo.ts, supplierRepo.ts, src/domain/stock.ts
-- =====================================================================

-- İç yardımcı: kalem alanlarını türüne göre temizler ve doğrular (src/data/ortak/dogrulama.ts kalemGirdisiniDogrula ile aynı).
-- Dönen JSON'da bütün anahtarlar vardır; olmayanlar null.
create or replace function kalem_normalize(p jsonb) returns jsonb
  language plpgsql immutable set search_path = public as $$
declare v_tur text := p->>'type'; v_aciklama text := btrim(coalesce(p->>'description', ''));
        v_adet numeric; v_birim numeric; v_kdv numeric; v_kaynak text; v_alis numeric; v_stok text; v_parcaci text;
begin
  if v_tur is null or v_tur not in ('parca', 'iscilik') then raise exception 'gecersiz_bilgi'; end if;
  if v_aciklama = '' then raise exception 'aciklama_gerekli'; end if;
  if jsonb_typeof(p->'qty') is distinct from 'number' then raise exception 'adet_gecersiz'; end if;
  v_adet := (p->>'qty')::numeric;
  if v_adet <= 0 then raise exception 'adet_gecersiz'; end if;
  if jsonb_typeof(p->'unitPrice') is distinct from 'number' then raise exception 'fiyat_gecersiz'; end if;
  v_birim := (p->>'unitPrice')::numeric;
  if v_birim < 0 or v_birim <> trunc(v_birim) then raise exception 'fiyat_gecersiz'; end if;
  if coalesce(jsonb_typeof(p->'vatRate'), 'null') = 'null' then v_kdv := 20;
  elsif jsonb_typeof(p->'vatRate') <> 'number' then raise exception 'kdv_gecersiz';
  else v_kdv := (p->>'vatRate')::numeric; end if;
  if v_kdv < 0 or v_kdv > 100 or v_kdv <> trunc(v_kdv) then raise exception 'kdv_gecersiz'; end if;

  if v_tur = 'parca' then
    v_kaynak := coalesce(p->>'source', 'disaridan');
    if v_kaynak = 'stok' then
      v_stok := nullif(p->>'stockItemId', '');
      if v_stok is null then raise exception 'stok_secilmeli'; end if;
    elsif v_kaynak = 'disaridan' then
      if coalesce(jsonb_typeof(p->'purchasePrice'), 'null') <> 'null' then
        if jsonb_typeof(p->'purchasePrice') <> 'number' then raise exception 'alis_fiyati_gecersiz'; end if;
        v_alis := (p->>'purchasePrice')::numeric;
        if v_alis < 0 or v_alis <> trunc(v_alis) then raise exception 'alis_fiyati_gecersiz'; end if;
      end if;
      v_parcaci := nullif(p->>'supplierId', '');
    else
      raise exception 'gecersiz_bilgi';
    end if;
  end if;
  return jsonb_build_object('type', v_tur, 'description', v_aciklama, 'qty', v_adet, 'unitPrice', v_birim::bigint,
    'vatRate', v_kdv::int, 'source', v_kaynak, 'stockItemId', v_stok, 'purchasePrice', v_alis::bigint, 'supplierId', v_parcaci);
end $$;
revoke execute on function kalem_normalize(jsonb) from public, anon, authenticated;

-- İç yardımcı: kalemin stok hareketlerini hedefe getirir (src/domain/stock.ts reconcileItemStock ile aynı).
-- Eski hareket silinmez; farkı kapatan hareket yazılır. Çıkış maliyeti = kartın o anki alış fiyatı,
-- iade maliyeti = kalemin o karttan yaptığı çıkışların ortalaması (kârda çıkışı tam sıfırlar).
create or replace function kalem_stok_esitle(p_kalem uuid, p_dukkan uuid, p_is_emri uuid, p_hedef_stok uuid, p_hedef_adet numeric)
  returns void language plpgsql security definer set search_path = public as $$
declare r record; v_istenen numeric; v_fark numeric; v_maliyet bigint;
begin
  if p_hedef_stok is not null and not exists (select 1 from stok_kartlari where id = p_hedef_stok and dukkan_id = p_dukkan) then
    raise exception 'stok_karti_bulunamadi';
  end if;
  for r in
    select s.id as stok, round(coalesce(sum(-h.degisim), 0), 3) as tutulan
      from (select stok_karti_id as id from stok_hareketleri where kalem_id = p_kalem
            union select p_hedef_stok where p_hedef_stok is not null) s
      left join stok_hareketleri h on h.kalem_id = p_kalem and h.stok_karti_id = s.id
     group by s.id
  loop
    v_istenen := case when r.stok = p_hedef_stok then p_hedef_adet else 0 end;
    v_fark := round(v_istenen - r.tutulan, 3); -- pozitif: daha fazla çıkış gerekiyor
    if v_fark > 0 then
      v_maliyet := coalesce((select alis_fiyati from stok_maliyetleri where stok_karti_id = r.stok), 0);
      insert into stok_hareketleri (dukkan_id, stok_karti_id, degisim, neden, is_emri_id, kalem_id, birim_maliyet)
        values (p_dukkan, r.stok, -v_fark, 'is_emri', p_is_emri, p_kalem, v_maliyet);
    elsif v_fark < 0 then
      select coalesce(round(sum(-degisim * birim_maliyet) / nullif(sum(-degisim), 0)), 0)::bigint into v_maliyet
        from stok_hareketleri where kalem_id = p_kalem and stok_karti_id = r.stok and degisim < 0;
      insert into stok_hareketleri (dukkan_id, stok_karti_id, degisim, neden, is_emri_id, kalem_id, birim_maliyet, not_metni)
        values (p_dukkan, r.stok, -v_fark, 'iade', p_is_emri, p_kalem, v_maliyet, 'İş emrinden stoğa geri döndü');
    end if;
  end loop;
end $$;
revoke execute on function kalem_stok_esitle(uuid, uuid, uuid, uuid, numeric) from public, anon, authenticated;

-- İç yardımcı: kalem bekleyen bir teklifte mi?
create or replace function kalem_teklifte_mi(p_kalem uuid, p_is_emri uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from teklifler where is_emri_id = p_is_emri and durum = 'bekliyor' and p_kalem = any (kalem_idler))
$$;
revoke execute on function kalem_teklifte_mi(uuid, uuid) from public, anon, authenticated;

-- İç yardımcı: kalemin stokta tutması gerekeni yazar. Reddedilmiş kalem (onaysız, bekleyen teklifte değil) stok tutmaz.
create or replace function kalem_stogunu_esitle(k is_emri_kalemleri) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if (not k.onayli and not kalem_teklifte_mi(k.id, k.is_emri_id))
     or k.tur <> 'parca' or k.kaynak is distinct from 'stok' or k.stok_karti_id is null then
    perform kalem_stok_esitle(k.id, k.dukkan_id, k.is_emri_id, null, 0);
  else
    perform kalem_stok_esitle(k.id, k.dukkan_id, k.is_emri_id, k.stok_karti_id, k.adet);
  end if;
end $$;
revoke execute on function kalem_stogunu_esitle(is_emri_kalemleri) from public, anon, authenticated;

-- Kalem ekle: stoktan ise stok çıkışı; dışarıdan ise maliyet + (ödeme seçildiyse) kasa çıkışı ya da parçacı borcu, tek işlemde.
-- Maliyet yazan dallar (alış fiyatı, parçacı, ödeme) kasa yetkisi ister.
create or replace function kalem_ekle(p_bilgi jsonb) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare w is_emirleri := is_emri_kilitle((p_bilgi->>'workOrderId')::uuid);
        n jsonb := kalem_normalize(p_bilgi); v_odeme jsonb := p_bilgi->'purchasePayment';
        v_alis bigint := (n->>'purchasePrice')::bigint; v_parcaci uuid := (n->>'supplierId')::uuid;
        v_tutar bigint; v_aciklama text; k is_emri_kalemleri;
begin
  if jsonb_typeof(v_odeme) is distinct from 'object' or n->>'source' is distinct from 'disaridan' then v_odeme := null; end if;
  if v_odeme is not null then
    if v_alis is null then raise exception 'alis_fiyati_gerekli'; end if;
    if v_odeme->>'mode' = 'borc' then
      if v_parcaci is null then raise exception 'parcaci_gerekli'; end if;
    elsif v_odeme->>'mode' = 'kasa' then
      if coalesce(v_odeme->>'method', '') not in ('nakit', 'kart', 'havale') then raise exception 'gecersiz_bilgi'; end if;
    else
      raise exception 'gecersiz_bilgi';
    end if;
  end if;
  if (v_alis is not null or v_parcaci is not null) and not kasa_gorebilir_mi(w.dukkan_id) then raise exception 'kasa_yetkisi_yok'; end if;
  if v_parcaci is not null and not exists (select 1 from parcacilar where id = v_parcaci and dukkan_id = w.dukkan_id) then
    raise exception 'parcaci_bulunamadi';
  end if;

  insert into is_emri_kalemleri (dukkan_id, is_emri_id, tur, aciklama, adet, birim_fiyat, kdv_orani, onayli, kaynak, stok_karti_id)
    values (w.dukkan_id, w.id, n->>'type', n->>'description', (n->>'qty')::numeric, (n->>'unitPrice')::bigint,
            (n->>'vatRate')::int, true, n->>'source', (n->>'stockItemId')::uuid)
    returning * into k;
  if v_alis is not null or v_parcaci is not null then
    insert into kalem_maliyetleri (kalem_id, dukkan_id, alis_fiyati, parcaci_id) values (k.id, k.dukkan_id, v_alis, v_parcaci);
  end if;

  perform kalem_stogunu_esitle(k);

  -- Dışarıdan alımın parası (src/data/dexie/supplierRepo.ts recordPurchase): tutar 0 ise para hareketi yok
  if v_odeme is not null then
    v_tutar := round(k.adet * v_alis);
    v_aciklama := k.aciklama || ' (' || w.no || ')';
    if v_tutar > 0 and v_odeme->>'mode' = 'borc' then
      insert into parcaci_hareketleri (dukkan_id, parcaci_id, tur, tutar, tarih, not_metni, kalem_id)
        values (k.dukkan_id, v_parcaci, 'borc', v_tutar, k.olusturma, v_aciklama, k.id);
    elsif v_tutar > 0 then
      insert into kasa_hareketleri (dukkan_id, yon, tutar, yontem, kategori, aciklama, tarih, is_emri_id, kalem_id)
        values (k.dukkan_id, 'cikis', v_tutar, v_odeme->>'method', 'parca_alis', v_aciklama, k.olusturma, w.id, k.id);
    end if;
  end if;
  update is_emirleri set guncelleme = k.olusturma where id = w.id;
  return j_kalem(k);
end $$;

-- Kalem düzelt: verilen anahtarlar (null dahil) eskisinin üzerine yazılır, kalem baştan doğrulanır.
-- Stok farkı ters hareketle; dışarıdan alımın tutarı/parçacısı bağlı kayda yansır (ödeme şekli değişmez).
-- Kasa yetkisi olmayan maliyet alanlarını göremez: göndermediği/boş gönderdiği maliyet korunur, değer yazarsa kasa_yetkisi_yok.
create or replace function kalem_guncelle(p_kalem uuid, p_bilgi jsonb) returns void
  language plpgsql security definer set search_path = public as $$
declare k is_emri_kalemleri; w is_emirleri; m kalem_maliyetleri; n jsonb; v_yama jsonb := coalesce(p_bilgi, '{}'::jsonb);
        v_alis bigint; v_parcaci uuid; v_tutar bigint; v_kasa boolean;
begin
  -- Kilit sırası bütün yazma yollarında aynı: önce iş emri, sonra teklif, sonra kalem (kilitlenme olmaz)
  select * into k from is_emri_kalemleri where id = p_kalem;
  if k.id is null then raise exception 'kalem_bulunamadi'; end if;
  w := is_emri_kilitle(k.is_emri_id);
  select * into k from is_emri_kalemleri where id = p_kalem and is_emri_id = w.id for update;
  if k.id is null then raise exception 'kalem_bulunamadi'; end if;
  select * into m from kalem_maliyetleri where kalem_id = k.id;
  v_kasa := kasa_gorebilir_mi(k.dukkan_id);
  if not v_kasa then
    if coalesce(jsonb_typeof(v_yama->'purchasePrice'), 'null') <> 'null'
       or coalesce(jsonb_typeof(v_yama->'supplierId'), 'null') <> 'null' then
      raise exception 'kasa_yetkisi_yok';
    end if;
    v_yama := v_yama - 'purchasePrice' - 'supplierId';
  end if;
  n := kalem_normalize(
    jsonb_build_object('type', k.tur, 'description', k.aciklama, 'qty', k.adet, 'unitPrice', k.birim_fiyat, 'vatRate', k.kdv_orani,
                       'source', k.kaynak, 'stockItemId', k.stok_karti_id, 'purchasePrice', m.alis_fiyati, 'supplierId', m.parcaci_id)
    || (v_yama - 'workOrderId' - 'purchasePayment'));
  v_alis := (n->>'purchasePrice')::bigint;
  v_parcaci := (n->>'supplierId')::uuid;
  -- Kasa yetkisi olmayan, göremediği maliyet kaydını türü/kaynağı değiştirerek silemez (bağlı kasa/borç kaydı sahipsiz kalırdı)
  if not v_kasa and m.kalem_id is not null and n->>'source' is distinct from 'disaridan' then
    raise exception 'kasa_yetkisi_yok';
  end if;
  if v_parcaci is not null and v_parcaci is distinct from m.parcaci_id
     and not exists (select 1 from parcacilar where id = v_parcaci and dukkan_id = k.dukkan_id) then
    raise exception 'parcaci_bulunamadi';
  end if;

  update is_emri_kalemleri set tur = n->>'type', aciklama = n->>'description', adet = (n->>'qty')::numeric,
         birim_fiyat = (n->>'unitPrice')::bigint, kdv_orani = (n->>'vatRate')::int, kaynak = n->>'source',
         stok_karti_id = (n->>'stockItemId')::uuid, guncelleme = now()
   where id = k.id returning * into k;
  -- Maliyet kaydına yalnız kasa yetkilisi dokunur (yetkisizde eski kayıt olduğu gibi kalır)
  if v_kasa and (v_alis is not null or v_parcaci is not null) then
    insert into kalem_maliyetleri (kalem_id, dukkan_id, alis_fiyati, parcaci_id) values (k.id, k.dukkan_id, v_alis, v_parcaci)
      on conflict (kalem_id) do update set alis_fiyati = excluded.alis_fiyati, parcaci_id = excluded.parcaci_id;
  elsif v_kasa then
    delete from kalem_maliyetleri where kalem_id = k.id;
  end if;

  perform kalem_stogunu_esitle(k);

  -- src/data/dexie/supplierRepo.ts updateItemPurchase: bağlı borç/kasa kaydı yeni tutara gelir
  if k.kaynak = 'disaridan' and v_alis is not null then
    v_tutar := round(k.adet * v_alis);
    if v_tutar > 0 then -- tutar sıfıra inerse kayıt olduğu gibi kalır (tutar > 0 kısıtı)
      update parcaci_hareketleri set tutar = v_tutar, parcaci_id = coalesce(v_parcaci, parcaci_id)
       where kalem_id = k.id and tur = 'borc';
      update kasa_hareketleri set tutar = v_tutar where kalem_id = k.id and kategori = 'parca_alis';
    end if;
  end if;
  -- İkinci cihaz realtime olayını is_emirleri'nden alır (kalem tablosu yayında değil)
  update is_emirleri set guncelleme = now() where id = w.id;
end $$;

-- Kalem sil: stoktan kullanılan parça stoğa döner; dışarıdan alımın kasa/parçacı kaydı kalır (para harcandı / borç var)
create or replace function kalem_sil(p_kalem uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare k is_emri_kalemleri; w is_emirleri;
begin
  -- Kilit sırası: önce iş emri, sonra kalem
  select * into k from is_emri_kalemleri where id = p_kalem;
  if k.id is null then raise exception 'kalem_bulunamadi'; end if;
  w := is_emri_kilitle(k.is_emri_id);
  select * into k from is_emri_kalemleri where id = p_kalem and is_emri_id = w.id for update;
  if k.id is null then raise exception 'kalem_bulunamadi'; end if;
  if kalem_teklifte_mi(k.id, k.is_emri_id) then raise exception 'kalem_teklifte'; end if;
  perform kalem_stok_esitle(k.id, k.dukkan_id, k.is_emri_id, null, 0);
  delete from is_emri_kalemleri where id = k.id;
  update is_emirleri set guncelleme = now() where id = w.id;
end $$;

-- Teklif: seçilen kalemler onaysız olur (stok tutmaya devam eder), iş emri "onay bekliyor"
create or replace function teklif_olustur(p_is_emri uuid, p_kalemler uuid[]) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare w is_emirleri := is_emri_kilitle(p_is_emri); t teklifler;
begin
  -- Aynı kalem iki kez seçildiyse bir kez sayılır (ilk görülme sırası korunur)
  p_kalemler := array(select x from unnest(p_kalemler) with ordinality as u(x, sira) group by x order by min(sira));
  if coalesce(cardinality(p_kalemler), 0) = 0 then raise exception 'teklif_bos'; end if;
  if exists (select 1 from teklifler where is_emri_id = w.id and durum = 'bekliyor') then raise exception 'teklif_var'; end if;
  if exists (select 1 from unnest(p_kalemler) x
              where not exists (select 1 from is_emri_kalemleri k where k.id = x and k.is_emri_id = w.id)) then
    raise exception 'kalem_bulunamadi';
  end if;
  update is_emri_kalemleri set onayli = false, guncelleme = now() where id = any (p_kalemler) and is_emri_id = w.id;
  insert into teklifler (dukkan_id, is_emri_id, kalem_idler) values (w.dukkan_id, w.id, p_kalemler) returning * into t;
  update is_emirleri set durum = 'onay_bekliyor', hazir_tarihi = null, guncelleme = now() where id = w.id;
  insert into is_emri_durum_gecmisi (dukkan_id, is_emri_id, durum) values (w.dukkan_id, w.id, 'onay_bekliyor');
  return j_teklif(t);
end $$;

-- Onay metnindeki tutar: src/domain/tracking.ts buildConsentText ile aynı ("11.400 ₺", "4,05 ₺")
create or replace function onay_tl(p_kurus bigint) returns text language sql immutable as $$
  select regexp_replace(tl_bicim(p_kurus), ',00 ₺$', ' ₺')
$$;
revoke execute on function onay_tl(bigint) from public, anon, authenticated;

-- İç yardımcı: müşteriye gösterilen ve onay kaydına yazılan metin (src/domain/tracking.ts consentFor ile birebir aynı)
create or replace function teklif_onay_metni(p_teklif uuid) returns text
  language sql stable security definer set search_path = public as $$
  with kalem as (
    select k.aciklama, k.adet, kalem_brut(k.adet, k.birim_fiyat, k.kdv_orani) as brut, x.sira
      from teklifler t
      cross join lateral unnest(t.kalem_idler) with ordinality as x(id, sira)
      join is_emri_kalemleri k on k.id = x.id and k.is_emri_id = t.is_emri_id
     where t.id = p_teklif)
  select 'İş emri ' || w.no || ', plaka ' || a.plaka || E'\n'
         || coalesce((select string_agg('- ' || aciklama || ' (' || replace(trim_scale(adet)::text, '.', ',') || ' adet): ' || onay_tl(brut),
                                        E'\n' order by sira) || E'\n' from kalem), '')
         || 'Yukarıdaki işlemleri ve ' || onay_tl((select coalesce(sum(brut), 0)::bigint from kalem)) || ' toplam tutarı onaylıyorum.'
    from teklifler t join is_emirleri w on w.id = t.is_emri_id join araclar a on a.id = w.arac_id
   where t.id = p_teklif
$$;
revoke execute on function teklif_onay_metni(uuid) from public, anon, authenticated;

-- İç yardımcı: kalem bazlı karardaki onay metni. Hepsi onaylandı ya da hepsi reddedildi ise teklif_onay_metni
-- (Dexie consentFor ile aynı). Kısmi kararda (yalnız müşteri uygulaması) onaylananlar ve toplamı, ardından reddedilenler.
create or replace function teklif_karar_metni(p_teklif uuid, p_onaylanan uuid[]) returns text
  language sql stable security definer set search_path = public as $$
  with kalem as (
    select k.aciklama, k.adet, kalem_brut(k.adet, k.birim_fiyat, k.kdv_orani) as brut, x.sira,
           (k.id = any (coalesce(p_onaylanan, '{}'))) as onayli
      from teklifler t
      cross join lateral unnest(t.kalem_idler) with ordinality as x(id, sira)
      join is_emri_kalemleri k on k.id = x.id and k.is_emri_id = t.is_emri_id
     where t.id = p_teklif)
  select case
    when not exists (select 1 from kalem where onayli) or not exists (select 1 from kalem where not onayli)
      then teklif_onay_metni(p_teklif)
    else 'İş emri ' || w.no || ', plaka ' || a.plaka || E'\n'
         || (select string_agg('- ' || aciklama || ' (' || replace(trim_scale(adet)::text, '.', ',') || ' adet): ' || onay_tl(brut),
                               E'\n' order by sira) from kalem where onayli) || E'\n'
         || 'Yukarıdaki işlemleri ve ' || onay_tl((select coalesce(sum(brut), 0)::bigint from kalem where onayli))
         || ' toplam tutarı onaylıyorum.' || E'\n'
         || 'Reddedilen: ' || (select string_agg(aciklama || ' (' || replace(trim_scale(adet)::text, '.', ',') || ' adet)', ', ' order by sira)
                                 from kalem where not onayli) || '.'
    end
    from teklifler t join is_emirleri w on w.id = t.is_emri_id join araclar a on a.id = w.arac_id
   where t.id = p_teklif
$$;
revoke execute on function teklif_karar_metni(uuid, uuid[]) from public, anon, authenticated;

-- İç yardımcı: teklif kararını kalem bazında uygular. Usta, takip bağlantısı ve müşteri uygulaması aynı yolu kullanır
-- (Dexie applyQuoteDecision). Onaylanan kalemler iş emrine işlenir; reddedilenler kayıtta kalır, stoktan ayrılan
-- parçaları stoğa döner; iş emri "serviste" olur ve durum geçmişine yazılır. En az bir kalem onaylandıysa teklif "onaylandi".
-- Çağıran iş emrini ve teklifi (bu sırayla) kilitlemiş ve teklifin "bekliyor" olduğunu denetlemiş olmalı.
create or replace function teklif_kalem_karari_uygula(p_teklif uuid, p_onaylanan uuid[], p_yol text, p_kullanici_bilgisi text)
  returns onay_kayitlari language plpgsql security definer set search_path = public as $$
declare t teklifler; r onay_kayitlari; v_onaylanan uuid[]; v_karar text; v_metin text; k is_emri_kalemleri; v_an timestamptz := now();
begin
  select * into t from teklifler where id = p_teklif;
  if t.id is null then raise exception 'teklif_bulunamadi'; end if;
  v_onaylanan := array(select x from unnest(t.kalem_idler) as x where x = any (coalesce(p_onaylanan, '{}')));
  v_karar := case when cardinality(v_onaylanan) > 0 then 'onaylandi' else 'reddedildi' end;
  v_metin := teklif_karar_metni(t.id, v_onaylanan); -- kalemler değişmeden önceki metin
  update teklifler set durum = v_karar, karar_tarihi = v_an, karar_yolu = p_yol where id = t.id;
  insert into onay_kayitlari (dukkan_id, teklif_id, is_emri_id, karar_yolu, karar, karar_tarihi, kullanici_bilgisi, onay_metni)
    values (t.dukkan_id, t.id, t.is_emri_id, p_yol, v_karar, v_an, left(coalesce(p_kullanici_bilgisi, ''), 500), v_metin)
    returning * into r;
  update is_emri_kalemleri set onayli = true, guncelleme = v_an where id = any (v_onaylanan) and is_emri_id = t.is_emri_id;
  -- Reddedilen kalemler kayıtta kalır; stoktan ayrılan parçalar stoğa geri döner
  for k in select * from is_emri_kalemleri
            where id = any (t.kalem_idler) and not (id = any (v_onaylanan)) and is_emri_id = t.is_emri_id
            order by olusturma, id loop
    perform kalem_stok_esitle(k.id, k.dukkan_id, k.is_emri_id, null, 0);
  end loop;
  update is_emirleri set durum = 'serviste', guncelleme = v_an where id = t.is_emri_id;
  insert into is_emri_durum_gecmisi (dukkan_id, is_emri_id, durum, degisim) values (t.dukkan_id, t.is_emri_id, 'serviste', v_an);
  return r;
end $$;
revoke execute on function teklif_kalem_karari_uygula(uuid, uuid[], text, text) from public, anon, authenticated;

-- İç yardımcı: bütün teklife tek karar (usta ve takip bağlantısı). Kalem bazlı ortak yolu kullanır.
create or replace function teklif_karari_uygula(p_teklif uuid, p_karar text, p_yol text, p_kullanici_bilgisi text)
  returns onay_kayitlari language plpgsql security definer set search_path = public as $$
begin
  if p_karar is null or p_karar not in ('onaylandi', 'reddedildi') then raise exception 'gecersiz_bilgi'; end if;
  return teklif_kalem_karari_uygula(
    p_teklif,
    case when p_karar = 'onaylandi' then (select kalem_idler from teklifler where id = p_teklif) else '{}'::uuid[] end,
    p_yol, p_kullanici_bilgisi);
end $$;
revoke execute on function teklif_karari_uygula(uuid, text, text, text) from public, anon, authenticated;

-- Usta kararı (dükkân üyesi): karar yolu her zaman "usta"
create or replace function teklif_karari_usta(p_teklif uuid, p_karar text, p_kullanici_bilgisi text default '') returns void
  language plpgsql security definer set search_path = public as $$
declare t teklifler;
begin
  -- Kilit sırası: önce iş emri, sonra teklif
  select * into t from teklifler where id = p_teklif;
  if t.id is null then raise exception 'teklif_bulunamadi'; end if;
  perform is_emri_kilitle(t.is_emri_id);
  select * into t from teklifler where id = p_teklif for update;
  if t.durum <> 'bekliyor' then raise exception 'teklif_sonuclanmis'; end if;
  perform teklif_karari_uygula(t.id, p_karar, 'usta', p_kullanici_bilgisi);
end $$;

-- Takip bağlantısını iptal eder (teslim edilmiş iş emrinde de)
create or replace function takip_linki_iptal(p_is_emri uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid;
begin
  select dukkan_id into v_dukkan from is_emirleri where id = p_is_emri;
  if v_dukkan is null then raise exception 'is_emri_bulunamadi'; end if;
  if not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  update takip_linkleri set iptal = now() where is_emri_id = p_is_emri and iptal is null;
end $$;

-- Girişsiz (anon) müşteri kararı. Token geçerli olmalı ve teklif o iş emrinin bekleyen teklifi olmalı.
create or replace function takip_teklif_karari(p_token text, p_teklif uuid, p_karar text, p_kullanici_bilgisi text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare l takip_linkleri; t teklifler;
begin
  select * into l from takip_linkleri
   where token = p_token and iptal is null and (son_kullanma is null or son_kullanma > now());
  if l.id is null then raise exception 'takip_gecersiz'; end if;
  select * into t from teklifler where id = p_teklif;
  if t.id is null or t.is_emri_id <> l.is_emri_id then raise exception 'teklif_bulunamadi'; end if;
  -- Kilit sırası: önce iş emri, sonra teklif
  perform 1 from is_emirleri where id = t.is_emri_id for update;
  select * into t from teklifler where id = p_teklif for update;
  if t.durum <> 'bekliyor' then raise exception 'teklif_kapali'; end if;
  return j_onay(teklif_karari_uygula(t.id, p_karar, 'musteri_link', p_kullanici_bilgisi));
end $$;

-- Girişsiz takip sayfası (anon). islemler.sql'deki Plan 1 sürümünün yerine geçer: altı dosya sırayla çalıştırılınca
-- islemler.sql eskisini yazar, uygulama.sql bunu geri koyar (KURULUM.md: altısı da sırayla).
-- Eski (Türkçe) anahtarlar korunur. Yeni camelCase anahtarlar TS'de buildPublicView ile görünüme çevrilir.
-- Maliyet, parçacı, müşteri telefonu ve iç kimlikler (dükkân, müşteri, araç) dönmez.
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
                         where t.is_emri_id = i.id and t.durum = 'bekliyor'),
    'expiresAt', iso(l.son_kullanma),
    'shop', jsonb_build_object('name', d.ad, 'phone', coalesce(d.telefon, ''), 'address', coalesce(d.adres, ''),
                               'taxOffice', coalesce(d.vergi_dairesi, ''), 'taxNo', coalesce(d.vergi_no, '')),
    'workOrder', jsonb_build_object('id', i.id, 'no', i.no, 'status', i.durum, 'complaint', i.sikayet,
                                    'createdAt', iso(i.olusturma), 'deliveredAt', iso(i.teslim_tarihi))
                 || jsonb_strip_nulls(jsonb_build_object('km', i.km)),
    'vehicle', jsonb_build_object('plate', a.plaka, 'brand', coalesce(a.marka, ''), 'model', coalesce(a.model, ''))
               -- km iş emrine kaydedilen değer: araç el değiştirse de eski bağlantı yeni sahibin km'sini göstermez
               || jsonb_strip_nulls(jsonb_build_object('year', a.yil, 'km', i.km)),
    'customer', jsonb_build_object('name', m.ad),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'type', k.tur, 'description', k.aciklama, 'qty', k.adet,
                                                           'unitPrice', k.birim_fiyat, 'vatRate', k.kdv_orani, 'approved', k.onayli,
                                                           'createdAt', iso(k.olusturma)) order by k.olusturma, k.id)
                         from is_emri_kalemleri k where k.is_emri_id = i.id), '[]'::jsonb),
    'quotes', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'itemIds', to_jsonb(t.kalem_idler), 'status', t.durum,
                                                            'sentAt', iso(t.gonderim), 'decidedAt', iso(t.karar_tarihi),
                                                            'decidedVia', t.karar_yolu) order by t.gonderim desc)
                          from teklifler t where t.is_emri_id = i.id), '[]'::jsonb),
    'ledger', coalesce((select jsonb_agg(jsonb_build_object('kind', c.tur, 'amount', c.tutar) order by c.tarih, c.tur)
                          from cari_hareketler c where c.is_emri_id = i.id), '[]'::jsonb),
    'logs', coalesce((select jsonb_agg(jsonb_build_object('status', g.durum, 'changedAt', iso(g.degisim)) order by g.degisim)
                        from is_emri_durum_gecmisi g where g.is_emri_id = i.id), '[]'::jsonb))
  from takip_linkleri l
  join is_emirleri i on i.id = l.is_emri_id and i.dukkan_id = l.dukkan_id
  join araclar a on a.id = i.arac_id and a.dukkan_id = i.dukkan_id
  join musteriler m on m.id = i.musteri_id
  join dukkanlar d on d.id = i.dukkan_id
  where l.token = p_token and l.iptal is null and (l.son_kullanma is null or l.son_kullanma > now())
$$;

-- Takip linki: iş emrinin geçerli (iptal edilmemiş) bağlantısı varsa onun token'ı, yoksa yenisi (Dexie getOrCreateTrackingLink).
-- islemler.sql'deki Plan 1 sürümünün (her çağrıda yeni token) yerine geçer. Token sunucuda kriptografik rastgelelikle
-- üretilir (48 karakter). Teslim edilmiş iş emrinde yeni bağlantı teslim + 30 gün geçerli.
create or replace function takip_linki_olustur(p_is_emri uuid) returns text
  language plpgsql security definer set search_path = public, extensions as $$
declare w is_emirleri; v_token text;
begin
  select * into w from is_emirleri where id = p_is_emri for update; -- eşzamanlı iki çağrı tek bağlantı bırakır
  if w.id is null or not dukkan_uyesi_mi(w.dukkan_id) then raise exception 'yetki_yok'; end if;
  select token into v_token from takip_linkleri where is_emri_id = p_is_emri and iptal is null order by olusturma desc limit 1;
  if v_token is not null then return v_token; end if;
  v_token := translate(encode(extensions.gen_random_bytes(36), 'base64'), '+/', '-_');
  insert into takip_linkleri (dukkan_id, token, is_emri_id, son_kullanma)
    values (w.dukkan_id, v_token, p_is_emri, w.teslim_tarihi + interval '30 days');
  return v_token;
end $$;

-- =====================================================================
-- Cari, borçlular ve mesaj şablonları (Task 5)
-- Kurallar Dexie repo ile aynı: src/data/dexie/ledgerRepo.ts, dexieRepo.ts (mesajlar), src/domain/ledger.ts
-- =====================================================================

-- İç yardımcı: müşteri tahsilatı = cari ödeme + aynı yöntemle kasa girişi (tek işlem).
-- Plan 1 `tahsilat_kaydet` yazar; Dexie `writePayment` ile aynı olsun diye kasa açıklaması müşterinin adıdır
-- (tahsilat_kaydet'in `p_not`'u cariye de not olarak yazılırdı; Dexie'de cari kaydında not yok).
-- `addPayment` (odeme_ekle) ve teslimdeki tahsilat (is_emri_teslim_et) bunu kullanır.
create or replace function tahsilat_yaz(p_musteri uuid, p_tutar bigint, p_yontem text, p_is_emri uuid default null,
                                        p_tarih timestamptz default null) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_ad text; v_dukkan uuid; v_cari uuid;
begin
  select ad, dukkan_id into v_ad, v_dukkan from musteriler where id = p_musteri;
  if v_dukkan is null then raise exception 'musteri_bulunamadi'; end if;
  if not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  if coalesce(p_tutar, 0) <= 0 then raise exception 'tutar_gecersiz'; end if;
  if p_yontem is null or p_yontem not in ('nakit', 'kart', 'havale') then raise exception 'odeme_yontemi_hatali'; end if;
  -- İş emri aynı dükkânın ve aynı müşterinin olmalı (başka dükkân/müşteri emrine ödeme bağlanamaz)
  if p_is_emri is not null and not exists (select 1 from is_emirleri where id = p_is_emri and dukkan_id = v_dukkan and musteri_id = p_musteri) then
    raise exception 'is_emri_bulunamadi';
  end if;
  v_cari := tahsilat_kaydet(p_musteri, p_tutar, p_yontem, p_is_emri, null);
  update kasa_hareketleri set aciklama = v_ad where cari_hareket_id = v_cari;
  if p_tarih is not null then
    update cari_hareketler set tarih = p_tarih where id = v_cari;
    update kasa_hareketleri set tarih = p_tarih where cari_hareket_id = v_cari;
  end if;
  -- İkinci cihaz realtime olayını is_emirleri'nden alır (cari tablosu yayında değil)
  if p_is_emri is not null then update is_emirleri set guncelleme = now() where id = p_is_emri; end if;
  return v_cari;
end $$;
revoke execute on function tahsilat_yaz(uuid, bigint, text, uuid, timestamptz) from public, anon, authenticated;

-- addPayment: ödemeyi ve kasa girişini yazar, LedgerEntry döner. Kasa yetkisi gerekmez (spec §11: çalışan tahsilat alabilir).
create or replace function odeme_ekle(p_musteri uuid, p_tutar bigint, p_yontem text, p_is_emri uuid default null,
                                      p_tarih timestamptz default null) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare v_cari uuid := tahsilat_yaz(p_musteri, p_tutar, p_yontem, p_is_emri, p_tarih); c cari_hareketler;
begin
  select * into c from cari_hareketler where id = v_cari;
  return j_cari(c);
end $$;

-- deletePayment: yalnız `odeme` türü; bağlı kasa girişi FK (on delete cascade) ile gider. Silme kasa yetkisi ister.
create or replace function odeme_sil(p_cari uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare c cari_hareketler;
begin
  select * into c from cari_hareketler where id = p_cari;
  if c.id is null then raise exception 'odeme_bulunamadi'; end if;
  if not dukkan_uyesi_mi(c.dukkan_id) then raise exception 'yetki_yok'; end if;
  if not kasa_gorebilir_mi(c.dukkan_id) then raise exception 'kasa_yetkisi_yok'; end if;
  if c.tur <> 'odeme' then raise exception 'sadece_odeme_silinir'; end if;
  delete from cari_hareketler where id = c.id;
end $$;

-- Müşterinin cari kayıtları (bakiye ve ortalama tahsil süresi TypeScript'te domain/ledger.ts ile hesaplanır)
create or replace function musteri_cari(p_musteri uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare v_dukkan uuid;
begin
  select dukkan_id into v_dukkan from musteriler where id = p_musteri;
  if v_dukkan is null then return '[]'::jsonb; end if;
  if not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  return coalesce((select jsonb_agg(j_cari(c) order by c.tarih, c.olusturma, c.id)
                     from cari_hareketler c where c.musteri_id = p_musteri), '[]'::jsonb);
end $$;

-- Veresiye listesi: yalnız bakiyesi > 0 olanlar, bakiyeye göre azalan. Cari kayıtları yalnız bu müşterilerin.
create or replace function borclular(p_dukkan uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'customer', j_musteri(m),
             'balance', b.bakiye,
             'vehicles', coalesce((select jsonb_agg(j_arac(a) order by a.plaka)
                                     from araclar a where a.dukkan_id = p_dukkan
                                      and exists (select 1 from arac_sahiplikleri s where s.arac_id = a.id and s.musteri_id = m.id)), '[]'::jsonb),
             'ledger', coalesce((select jsonb_agg(j_cari(c) order by c.tarih, c.olusturma, c.id)
                                   from cari_hareketler c where c.musteri_id = m.id), '[]'::jsonb))
           order by b.bakiye desc, m.ad, m.id)
      from (select c.musteri_id, sum(case when c.tur = 'borc' then c.tutar else -c.tutar end)::bigint as bakiye
              from cari_hareketler c where c.dukkan_id = p_dukkan group by c.musteri_id
            having sum(case when c.tur = 'borc' then c.tutar else -c.tutar end) > 0) b
      join musteriler m on m.id = b.musteri_id), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------------
-- Mesaj şablonları ve kayıtları
-- ---------------------------------------------------------------------
alter table mesaj_sablonlari add column if not exists olusturma timestamptz not null default now();
alter table mesaj_sablonlari add column if not exists guncelleme timestamptz not null default now();

-- Varsayılan 6 şablon: metinler src/data/defaultTemplates.ts ile birebir aynı (test anahtarları karşılaştırır)
create or replace function varsayilan_sablonlar() returns table (anahtar text, baslik text, govde text)
  language sql immutable as $$
  values
    ('arac_hazir', E'Aracınız hazır',
     E'Merhaba {musteri}, {plaka} plakalı aracınız hazır.\nYapılan iş: {is_ozeti}\nTutar: {tutar}\nServis fişi ve aracınızın durumu: {link}\nTeslim almak için bekliyoruz.\n{dukkan}'),
    ('durum_guncelleme', E'Durum bilgisi',
     E'Merhaba {musteri}, {plaka} plakalı aracınız üzerinde çalışmamız sürüyor.\nŞu ana kadar: {is_ozeti}\nBitince haber vereceğiz.\n{dukkan}'),
    ('teklif_onay', E'Onay isteği',
     E'Merhaba {musteri}, {plaka} plakalı aracınız için yapılması gerekenler:\n{is_ozeti}\nToplam: {tutar} (KDV dahil)\nAşağıdaki bağlantıdan inceleyip tek dokunuşla onaylayabilirsiniz:\n{link}\n{dukkan}'),
    ('parca_geldi', E'Parça geldi',
     E'Merhaba {musteri}, {plaka} plakalı aracınız için beklediğimiz parça geldi. Aracınızı getirebilirsiniz.\n{dukkan}'),
    ('bakim_hatirlatma', E'Bakım hatırlatma',
     E'Merhaba {musteri}, {plaka} plakalı aracınızın bakım zamanı yaklaştı. Uygun olduğunuz günü yazarsanız sıranızı ayarlayalım.\n{dukkan}'),
    ('borc_hatirlatma', E'Borç hatırlatma',
     E'Merhaba {musteri}, {dukkan} olarak küçük bir hatırlatma: güncel hesabınız {bakiye}. Uygun olduğunuzda ödeme yapabilirsiniz. Teşekkür ederiz.')
$$;
revoke execute on function varsayilan_sablonlar() from public, anon, authenticated;

create or replace function varsayilan_sablonlari_ekle() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  insert into mesaj_sablonlari (dukkan_id, anahtar, baslik, govde)
    select new.id, v.anahtar, v.baslik, v.govde from varsayilan_sablonlar() v
    on conflict (dukkan_id, anahtar) do nothing;
  return new;
end $$;
revoke execute on function varsayilan_sablonlari_ekle() from public, anon, authenticated;
drop trigger if exists varsayilan_sablonlari_ekle on dukkanlar;
create trigger varsayilan_sablonlari_ekle after insert on dukkanlar for each row execute function varsayilan_sablonlari_ekle();

-- Önceden açılmış dükkânlara da eksik şablonları ekler (tekrar çalıştırılabilir)
insert into mesaj_sablonlari (dukkan_id, anahtar, baslik, govde)
  select d.id, v.anahtar, v.baslik, v.govde from dukkanlar d cross join varsayilan_sablonlar() v
  on conflict (dukkan_id, anahtar) do nothing;

create or replace function j_sablon(s mesaj_sablonlari) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', s.id, 'shopId', s.dukkan_id, 'createdAt', iso(s.olusturma), 'updatedAt', iso(s.guncelleme),
    'key', s.anahtar, 'title', s.baslik, 'body', s.govde)
$$;
revoke execute on function j_sablon(mesaj_sablonlari) from public, anon, authenticated;

-- Sıra: varsayılan şablonların sırası
create or replace function sablonlari_listele(p_dukkan uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  return coalesce((select jsonb_agg(j_sablon(s) order by coalesce((select v.sira from varsayilan_sablonlar() with ordinality as v(anahtar, baslik, govde, sira) where v.anahtar = s.anahtar), 99), s.anahtar)
                     from mesaj_sablonlari s where s.dukkan_id = p_dukkan), '[]'::jsonb);
end $$;

-- p_bilgi: {title?, body?}. Boş gövde kabul edilmez (Dexie updateTemplate ile aynı).
create or replace function sablon_guncelle(p_dukkan uuid, p_anahtar text, p_bilgi jsonb) returns void
  language plpgsql security definer set search_path = public as $$
declare s mesaj_sablonlari;
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  select * into s from mesaj_sablonlari where dukkan_id = p_dukkan and anahtar = p_anahtar;
  if s.id is null then raise exception 'sablon_bulunamadi'; end if;
  if p_bilgi ? 'body' and btrim(coalesce(p_bilgi->>'body', '')) = '' then raise exception 'mesaj_bos'; end if;
  update mesaj_sablonlari set
    baslik = case when p_bilgi ? 'title' then coalesce(p_bilgi->>'title', baslik) else baslik end,
    govde = case when p_bilgi ? 'body' then p_bilgi->>'body' else govde end,
    guncelleme = now()
   where id = s.id;
end $$;

-- p_bilgi: {customerId, workOrderId?, templateKey, text}
create or replace function mesaj_kaydet(p_bilgi jsonb) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid; r mesaj_kayitlari;
begin
  select dukkan_id into v_dukkan from musteriler where id = (p_bilgi->>'customerId')::uuid;
  if v_dukkan is null then raise exception 'musteri_bulunamadi'; end if;
  if not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  if btrim(coalesce(p_bilgi->>'text', '')) = '' then raise exception 'mesaj_bos'; end if;
  if p_bilgi->>'workOrderId' is not null and not exists (select 1 from is_emirleri where id = (p_bilgi->>'workOrderId')::uuid
                                                         and dukkan_id = v_dukkan and musteri_id = (p_bilgi->>'customerId')::uuid) then
    raise exception 'is_emri_bulunamadi';
  end if;
  insert into mesaj_kayitlari (dukkan_id, musteri_id, is_emri_id, sablon_anahtari, metin)
    values (v_dukkan, (p_bilgi->>'customerId')::uuid, (p_bilgi->>'workOrderId')::uuid, p_bilgi->>'templateKey', p_bilgi->>'text')
    returning * into r;
  return jsonb_build_object(
    'id', r.id, 'shopId', r.dukkan_id, 'createdAt', iso(r.olusturma), 'updatedAt', iso(r.olusturma),
    'customerId', r.musteri_id, 'templateKey', r.sablon_anahtari, 'text', r.metin)
    || jsonb_strip_nulls(jsonb_build_object('workOrderId', r.is_emri_id));
end $$;

-- =====================================================================
-- Stok, parçacı ve kasa (Task 6)
-- Kurallar Dexie repo ile aynı: src/data/dexie/stockRepo.ts, supplierRepo.ts, cashRepo.ts, src/domain/stock.ts, cash.ts
-- Maliyet ve para tabloları (stok_maliyetleri, stok_hareketleri, parcaci_hareketleri, kasa_hareketleri, gun_sonlari)
-- yalnız kasa yetkisi olana açıktır; bu fonksiyonlar security definer olduğu için yetkiyi kendileri denetler.
-- =====================================================================

-- Gün sınırı Europe/Istanbul: bir an hangi günün kasasına yazılır
create or replace function istanbul_gunu(p_an timestamptz) returns date language sql stable as $$
  select (p_an at time zone 'Europe/Istanbul')::date
$$;

create or replace function j_stok_karti(s stok_kartlari, p_alis bigint) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', s.id, 'shopId', s.dukkan_id, 'createdAt', iso(s.olusturma), 'updatedAt', iso(s.guncelleme),
    'name', s.ad, 'brand', s.marka, 'unit', s.birim, 'purchasePrice', coalesce(p_alis, 0),
    'salePrice', s.satis_fiyati, 'minQty', s.min_miktar, 'active', s.aktif)
  || jsonb_strip_nulls(jsonb_build_object('partCode', s.parca_kodu))
$$;
revoke execute on function j_stok_karti(stok_kartlari, bigint) from public, anon, authenticated;

create or replace function j_parcaci(p parcacilar) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', p.id, 'shopId', p.dukkan_id, 'createdAt', iso(p.olusturma), 'updatedAt', iso(p.olusturma),
    'name', p.ad, 'phone', p.telefon, 'note', p.not_metni)
$$;
revoke execute on function j_parcaci(parcacilar) from public, anon, authenticated;

create or replace function j_parcaci_hareketi(h parcaci_hareketleri) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', h.id, 'shopId', h.dukkan_id, 'createdAt', iso(h.tarih), 'updatedAt', iso(h.tarih),
    'supplierId', h.parcaci_id, 'kind', h.tur, 'amount', h.tutar, 'date', iso(h.tarih))
  || jsonb_strip_nulls(jsonb_build_object('method', h.yontem, 'note', h.not_metni,
                                          'stockMovementId', h.stok_hareketi_id, 'workOrderItemId', h.kalem_id))
$$;
revoke execute on function j_parcaci_hareketi(parcaci_hareketleri) from public, anon, authenticated;

create or replace function j_kasa(k kasa_hareketleri) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', k.id, 'shopId', k.dukkan_id, 'createdAt', iso(k.tarih), 'updatedAt', iso(k.tarih),
    'direction', k.yon, 'amount', k.tutar, 'method', k.yontem, 'category', k.kategori,
    'description', k.aciklama, 'date', iso(k.tarih))
  || jsonb_strip_nulls(jsonb_build_object(
       'ledgerEntryId', k.cari_hareket_id, 'supplierEntryId', k.parcaci_hareketi_id, 'workOrderId', k.is_emri_id,
       'workOrderItemId', k.kalem_id, 'stockMovementId', k.stok_hareketi_id))
$$;
revoke execute on function j_kasa(kasa_hareketleri) from public, anon, authenticated;

-- revisions (Plan 3): önceki kapanışlar, yeniden eskiye; hiç yeniden kapatılmadıysa anahtar yok
create or replace function j_gun_sonu(g gun_sonlari) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', g.id, 'shopId', g.dukkan_id, 'createdAt', iso(g.kapanis), 'updatedAt', iso(g.kapanis),
    'date', to_char(g.gun, 'YYYY-MM-DD'), 'expectedCash', g.beklenen_nakit, 'countedCash', g.sayilan_nakit,
    'difference', g.fark, 'note', g.not_metni, 'closedAt', iso(g.kapanis))
  || jsonb_strip_nulls(jsonb_build_object('revisions', (
       select jsonb_agg(jsonb_build_object('expectedCash', h.beklenen_nakit, 'countedCash', h.sayilan_nakit,
                                           'difference', h.fark, 'note', h.not_metni, 'closedAt', iso(h.kapanis))
                        order by h.kapanis desc, h.kayit desc)
         from gun_sonu_gecmisi h where h.dukkan_id = g.dukkan_id and h.gun = g.gun)))
$$;
revoke execute on function j_gun_sonu(gun_sonlari) from public, anon, authenticated;

-- İç yardımcı (yetkiyi çağıran denetler): gün sonunda kasada olması gereken NAKİT. src/domain/cash.ts expectedCash ile aynı:
-- seçilen günden önceki en son kapanış varsa sayılan nakit + o günden sonraki günlerden seçilen günün sonuna kadar nakit hareketler;
-- yoksa yalnız seçilen günün nakit hareketleri.
create or replace function beklenen_nakit(p_dukkan uuid, p_gun date) returns bigint
  language plpgsql stable security definer set search_path = public as $$
declare v_once_gun date; v_once_nakit bigint;
begin
  select g.gun, g.sayilan_nakit into v_once_gun, v_once_nakit
    from gun_sonlari g where g.dukkan_id = p_dukkan and g.gun < p_gun order by g.gun desc limit 1;
  return coalesce(v_once_nakit, 0) + coalesce((
    select sum(case when k.yon = 'giris' then k.tutar else -k.tutar end)::bigint
      from kasa_hareketleri k
     where k.dukkan_id = p_dukkan and k.yontem = 'nakit'
       and case when v_once_gun is null then istanbul_gunu(k.tarih) = p_gun
                else istanbul_gunu(k.tarih) > v_once_gun and istanbul_gunu(k.tarih) <= p_gun end), 0);
end $$;
revoke execute on function beklenen_nakit(uuid, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Stok
-- ---------------------------------------------------------------------
-- Kasa yetkisiz üye listeyi görür, alış fiyatı 0 gelir. Sıralama ve `level` istemcide (domain stockLevel).
create or replace function stok_listele(p_dukkan uuid, p_arama text default '') returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare v_kasa boolean; v_q text := tr_kucuk(btrim(coalesce(p_arama, '')));
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  v_kasa := kasa_gorebilir_mi(p_dukkan);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'item', j_stok_karti(s, case when v_kasa then m.alis_fiyati else 0 end),
             'qty', coalesce(q.miktar, 0)) order by s.ad, s.id)
      from stok_kartlari s
      left join stok_maliyetleri m on m.stok_karti_id = s.id
      left join lateral (select round(sum(h.degisim), 3) as miktar from stok_hareketleri h where h.stok_karti_id = s.id) q on true
     where s.dukkan_id = p_dukkan
       and (v_q = '' or position(v_q in tr_kucuk(s.ad)) > 0 or position(v_q in tr_kucuk(s.marka)) > 0
            or position(v_q in tr_kucuk(coalesce(s.parca_kodu, ''))) > 0)), '[]'::jsonb);
end $$;

-- Hareket geçmişi (birim maliyet içerir) yalnız kasa yetkisi olana; yetkisizde boş gelir.
create or replace function stok_detay(p_stok uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare s stok_kartlari; v_kasa boolean;
begin
  select * into s from stok_kartlari where id = p_stok;
  if s.id is null then return null; end if;
  if not dukkan_uyesi_mi(s.dukkan_id) then raise exception 'yetki_yok'; end if;
  v_kasa := kasa_gorebilir_mi(s.dukkan_id);
  return jsonb_build_object(
    'item', j_stok_karti(s, case when v_kasa then (select m.alis_fiyati from stok_maliyetleri m where m.stok_karti_id = s.id) else 0 end),
    'qty', coalesce((select round(sum(h.degisim), 3) from stok_hareketleri h where h.stok_karti_id = s.id), 0),
    'movements', case when v_kasa then
      coalesce((select jsonb_agg(jsonb_build_object('movement', j_stok_hareketi(h)) || jsonb_strip_nulls(jsonb_build_object(
                  'workOrderNo', w.no, 'plate', a.plaka, 'supplierName', p.ad))
                order by h.tarih desc, h.id)
                  from stok_hareketleri h
                  left join is_emirleri w on w.id = h.is_emri_id
                  left join araclar a on a.id = w.arac_id
                  left join parcacilar p on p.id = h.parcaci_id
                 where h.stok_karti_id = s.id), '[]'::jsonb)
      else '[]'::jsonb end);
end $$;

-- Kart oluşturur (p_id null) ya da düzeltir. Alış fiyatı stok_maliyetleri'ne yazılır; kasa yetkisiz üye 0 dışında fiyat gönderemez.
create or replace function stok_karti_kaydet(p_dukkan uuid, p_bilgi jsonb, p_id uuid default null) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare s stok_kartlari; v_kasa boolean; v_ad text := btrim(coalesce(p_bilgi->>'name', ''));
        v_alis numeric; v_satis numeric; v_min numeric; v_birim text := p_bilgi->>'unit';
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(p_dukkan) then raise exception 'abonelik_pasif'; end if;
  v_kasa := kasa_gorebilir_mi(p_dukkan);
  if v_ad = '' then raise exception 'parca_adi_gerekli'; end if;
  if jsonb_typeof(p_bilgi->'purchasePrice') is distinct from 'number' then raise exception 'alis_fiyati_gecersiz'; end if;
  v_alis := (p_bilgi->>'purchasePrice')::numeric;
  if v_alis < 0 or v_alis <> trunc(v_alis) then raise exception 'alis_fiyati_gecersiz'; end if;
  if jsonb_typeof(p_bilgi->'salePrice') is distinct from 'number' then raise exception 'satis_fiyati_gecersiz'; end if;
  v_satis := (p_bilgi->>'salePrice')::numeric;
  if v_satis < 0 or v_satis <> trunc(v_satis) then raise exception 'satis_fiyati_gecersiz'; end if;
  if jsonb_typeof(p_bilgi->'minQty') is distinct from 'number' then raise exception 'min_miktar_gecersiz'; end if;
  v_min := (p_bilgi->>'minQty')::numeric;
  if v_min < 0 then raise exception 'min_miktar_gecersiz'; end if;
  if v_birim is null or v_birim not in ('adet', 'litre', 'takim', 'metre') then raise exception 'birim_gecersiz'; end if;
  if not v_kasa and v_alis <> 0 then raise exception 'kasa_yetkisi_yok'; end if;

  if p_id is not null then
    select * into s from stok_kartlari where id = p_id and dukkan_id = p_dukkan for update;
    if s.id is null then raise exception 'stok_karti_bulunamadi'; end if;
    update stok_kartlari set ad = v_ad, parca_kodu = nullif(btrim(coalesce(p_bilgi->>'partCode', '')), ''),
           marka = btrim(coalesce(p_bilgi->>'brand', '')), birim = v_birim, satis_fiyati = v_satis::bigint,
           min_miktar = v_min, aktif = coalesce((p_bilgi->>'active')::boolean, aktif), guncelleme = now()
     where id = s.id returning * into s;
    if v_kasa then
      insert into stok_maliyetleri (stok_karti_id, dukkan_id, alis_fiyati) values (s.id, s.dukkan_id, v_alis::bigint)
        on conflict (stok_karti_id) do update set alis_fiyati = excluded.alis_fiyati;
    end if;
  else
    insert into stok_kartlari (dukkan_id, ad, parca_kodu, marka, birim, satis_fiyati, min_miktar, aktif)
      values (p_dukkan, v_ad, nullif(btrim(coalesce(p_bilgi->>'partCode', '')), ''), btrim(coalesce(p_bilgi->>'brand', '')),
              v_birim, v_satis::bigint, v_min, coalesce((p_bilgi->>'active')::boolean, true))
      returning * into s;
    insert into stok_maliyetleri (stok_karti_id, dukkan_id, alis_fiyati) values (s.id, s.dukkan_id, v_alis::bigint);
  end if;
  return j_stok_karti(s, case when v_kasa then (select m.alis_fiyati from stok_maliyetleri m where m.stok_karti_id = s.id) else 0 end);
end $$;

-- Stok girişi + (tutar > 0 ise) kasa çıkışı ya da parçacı borcu; kartın alış fiyatı güncellenir. Kasa yetkisi ister.
-- p_bilgi: {stockItemId, qty, unitCost, supplierId?, payment: {mode: 'kasa', method} | {mode: 'borc'}, date?}
create or replace function stok_alisi(p_bilgi jsonb) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare s stok_kartlari; v_dukkan uuid; v_adet numeric; v_birim numeric; v_parcaci uuid := nullif(p_bilgi->>'supplierId', '')::uuid;
        v_odeme jsonb := p_bilgi->'payment'; v_an timestamptz; v_tutar bigint; v_aciklama text; h stok_hareketleri;
begin
  select * into s from stok_kartlari where id = (p_bilgi->>'stockItemId')::uuid for update;
  if s.id is null then raise exception 'stok_karti_bulunamadi'; end if;
  v_dukkan := s.dukkan_id;
  if not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(v_dukkan) then raise exception 'abonelik_pasif'; end if;
  if not kasa_gorebilir_mi(v_dukkan) then raise exception 'kasa_yetkisi_yok'; end if;
  if jsonb_typeof(p_bilgi->'qty') is distinct from 'number' or (p_bilgi->>'qty')::numeric <= 0 then raise exception 'adet_gecersiz'; end if;
  v_adet := round((p_bilgi->>'qty')::numeric, 3);
  if v_adet <= 0 then raise exception 'adet_gecersiz'; end if;
  if jsonb_typeof(p_bilgi->'unitCost') is distinct from 'number' then raise exception 'maliyet_gecersiz'; end if;
  v_birim := (p_bilgi->>'unitCost')::numeric;
  if v_birim < 0 or v_birim <> trunc(v_birim) then raise exception 'maliyet_gecersiz'; end if;
  if v_parcaci is not null and not exists (select 1 from parcacilar where id = v_parcaci and dukkan_id = v_dukkan) then
    raise exception 'parcaci_bulunamadi';
  end if;
  v_an := coalesce((p_bilgi->>'date')::timestamptz, now());
  v_tutar := round(v_adet * v_birim);
  if v_tutar > 0 then
    if jsonb_typeof(v_odeme) is distinct from 'object' then raise exception 'gecersiz_bilgi'; end if;
    if v_odeme->>'mode' = 'borc' then
      if v_parcaci is null then raise exception 'parcaci_gerekli'; end if;
    elsif v_odeme->>'mode' = 'kasa' then
      if coalesce(v_odeme->>'method', '') not in ('nakit', 'kart', 'havale') then raise exception 'odeme_yontemi_hatali'; end if;
    else
      raise exception 'gecersiz_bilgi';
    end if;
  end if;

  insert into stok_hareketleri (dukkan_id, stok_karti_id, degisim, neden, birim_maliyet, parcaci_id, tarih)
    values (v_dukkan, s.id, v_adet, 'alis', v_birim::bigint, v_parcaci, v_an) returning * into h;
  -- Son alış fiyatı kartta güncellenir; bundan sonraki kullanımlar bu maliyetle yazılır
  insert into stok_maliyetleri (stok_karti_id, dukkan_id, alis_fiyati) values (s.id, v_dukkan, v_birim::bigint)
    on conflict (stok_karti_id) do update set alis_fiyati = excluded.alis_fiyati;
  update stok_kartlari set guncelleme = now() where id = s.id;

  if v_tutar > 0 then
    v_aciklama := 'Stok alışı: ' || s.ad || ' × ' || replace(trim_scale(v_adet)::text, '.', ',');
    if v_odeme->>'mode' = 'borc' then
      insert into parcaci_hareketleri (dukkan_id, parcaci_id, tur, tutar, tarih, not_metni, stok_hareketi_id)
        values (v_dukkan, v_parcaci, 'borc', v_tutar, v_an, v_aciklama, h.id);
    else
      insert into kasa_hareketleri (dukkan_id, yon, tutar, yontem, kategori, aciklama, tarih, stok_hareketi_id)
        values (v_dukkan, 'cikis', v_tutar, v_odeme->>'method', 'parca_alis', v_aciklama, v_an, h.id);
    end if;
  end if;
  return j_stok_hareketi(h);
end $$;

-- Sayım düzeltmesi: miktarı verilen değere getiren hareket (fark 0 ise kayıt yok). Üye yapabilir (kalem hareketleri gibi).
create or replace function stok_sayim(p_stok uuid, p_sayilan numeric, p_not text default '') returns void
  language plpgsql security definer set search_path = public as $$
declare s stok_kartlari; v_mevcut numeric; v_fark numeric;
begin
  select * into s from stok_kartlari where id = p_stok for update;
  if s.id is null then raise exception 'stok_karti_bulunamadi'; end if;
  if not dukkan_uyesi_mi(s.dukkan_id) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(s.dukkan_id) then raise exception 'abonelik_pasif'; end if;
  if p_sayilan is null or p_sayilan = 'NaN'::numeric then raise exception 'miktar_hatali'; end if;
  select coalesce(round(sum(degisim), 3), 0) into v_mevcut from stok_hareketleri where stok_karti_id = s.id;
  v_fark := round(p_sayilan - v_mevcut, 3);
  if v_fark = 0 then return; end if;
  insert into stok_hareketleri (dukkan_id, stok_karti_id, degisim, neden, birim_maliyet, not_metni)
    values (s.dukkan_id, s.id, v_fark, 'duzeltme', coalesce((select alis_fiyati from stok_maliyetleri where stok_karti_id = s.id), 0),
            coalesce(nullif(btrim(coalesce(p_not, '')), ''), 'Sayım düzeltmesi'));
end $$;

-- ---------------------------------------------------------------------
-- Parçacılar
-- ---------------------------------------------------------------------
-- Parçacı kartları üyelere açık; borç bakiyesi (parcaci_hareketleri) yalnız kasa yetkisi olana, yetkisizde 0 gelir.
create or replace function parcacilari_listele(p_dukkan uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare v_kasa boolean;
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  v_kasa := kasa_gorebilir_mi(p_dukkan);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'supplier', j_parcaci(p),
             'balance', case when v_kasa then coalesce((select sum(case when h.tur = 'borc' then h.tutar else -h.tutar end)
                                                          from parcaci_hareketleri h where h.parcaci_id = p.id), 0)::bigint
                             end) order by p.ad, p.id)
      from parcacilar p where p.dukkan_id = p_dukkan), '[]'::jsonb);
end $$;

-- Hareketler tamamen para bilgisi: kasa yetkisi ister. Etiket metni istemcide (Dexie ile aynı).
create or replace function parcaci_detay(p_parcaci uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare p parcacilar;
begin
  select * into p from parcacilar where id = p_parcaci;
  if p.id is null then return null; end if;
  if not dukkan_uyesi_mi(p.dukkan_id) then raise exception 'yetki_yok'; end if;
  if not kasa_gorebilir_mi(p.dukkan_id) then raise exception 'kasa_yetkisi_yok'; end if;
  return jsonb_build_object(
    'supplier', j_parcaci(p),
    'balance', coalesce((select sum(case when h.tur = 'borc' then h.tutar else -h.tutar end)
                           from parcaci_hareketleri h where h.parcaci_id = p.id), 0)::bigint,
    'entries', coalesce((select jsonb_agg(j_parcaci_hareketi(h) order by h.tarih desc, h.id)
                           from parcaci_hareketleri h where h.parcaci_id = p.id), '[]'::jsonb));
end $$;

create or replace function parcaci_kaydet(p_dukkan uuid, p_bilgi jsonb, p_id uuid default null) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare p parcacilar; v_ad text := btrim(coalesce(p_bilgi->>'name', '')); v_telefon text := btrim(coalesce(p_bilgi->>'phone', ''));
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(p_dukkan) then raise exception 'abonelik_pasif'; end if;
  if v_ad = '' then raise exception 'parcaci_adi_gerekli'; end if;
  if v_telefon <> '' and v_telefon !~ '^90[0-9]{10}$' then raise exception 'telefon_gecersiz'; end if;
  if p_id is not null then
    select * into p from parcacilar where id = p_id and dukkan_id = p_dukkan for update;
    if p.id is null then raise exception 'parcaci_bulunamadi'; end if;
    update parcacilar set ad = v_ad, telefon = v_telefon, not_metni = btrim(coalesce(p_bilgi->>'note', ''))
     where id = p.id returning * into p;
  else
    insert into parcacilar (dukkan_id, ad, telefon, not_metni)
      values (p_dukkan, v_ad, v_telefon, btrim(coalesce(p_bilgi->>'note', ''))) returning * into p;
  end if;
  return j_parcaci(p);
end $$;

-- Parçacıya ödeme: parçacı hareketi (ödeme) + aynı yöntemle kasa çıkışı, tek işlem. Kasa yetkisi ister.
create or replace function parcaci_odeme(p_parcaci uuid, p_tutar bigint, p_yontem text, p_tarih timestamptz default null) returns void
  language plpgsql security definer set search_path = public as $$
declare p parcacilar; v_hareket uuid; v_an timestamptz := coalesce(p_tarih, now());
begin
  select * into p from parcacilar where id = p_parcaci;
  if p.id is null then raise exception 'parcaci_bulunamadi'; end if;
  if not dukkan_uyesi_mi(p.dukkan_id) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(p.dukkan_id) then raise exception 'abonelik_pasif'; end if;
  if not kasa_gorebilir_mi(p.dukkan_id) then raise exception 'kasa_yetkisi_yok'; end if;
  if coalesce(p_tutar, 0) <= 0 then raise exception 'tutar_gecersiz'; end if;
  if p_yontem is null or p_yontem not in ('nakit', 'kart', 'havale') then raise exception 'odeme_yontemi_hatali'; end if;
  insert into parcaci_hareketleri (dukkan_id, parcaci_id, tur, tutar, yontem, tarih, not_metni)
    values (p.dukkan_id, p.id, 'odeme', p_tutar, p_yontem, v_an, 'Ödeme') returning id into v_hareket;
  insert into kasa_hareketleri (dukkan_id, yon, tutar, yontem, kategori, aciklama, tarih, parcaci_hareketi_id)
    values (p.dukkan_id, 'cikis', p_tutar, p_yontem, 'parcaci_odeme', p.ad, v_an, v_hareket);
end $$;

-- ---------------------------------------------------------------------
-- Kasa
-- ---------------------------------------------------------------------
-- Gün p_gun'ün İstanbul saatine göre 00:00-24:00 aralığı. `summary` istemcide (domain summarizeEntries);
-- beklenen nakit burada (gun_sonu_kapat ile aynı hesap).
create or replace function kasa_gunu(p_dukkan uuid, p_gun date) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if not kasa_gorebilir_mi(p_dukkan) then raise exception 'kasa_yetkisi_yok'; end if;
  if p_gun is null then raise exception 'tarih_gecersiz'; end if;
  return jsonb_build_object(
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
               'entry', j_kasa(k),
               'deletable', (k.cari_hareket_id is null and k.parcaci_hareketi_id is null and k.kalem_id is null and k.stok_hareketi_id is null))
             || jsonb_strip_nulls(jsonb_build_object('workOrderNo', w.no)) order by k.tarih, k.id)
        from kasa_hareketleri k left join is_emirleri w on w.id = k.is_emri_id
       where k.dukkan_id = p_dukkan and istanbul_gunu(k.tarih) = p_gun), '[]'::jsonb),
    'dayClose', (select j_gun_sonu(g) from gun_sonlari g where g.dukkan_id = p_dukkan and g.gun = p_gun),
    'expectedCash', beklenen_nakit(p_dukkan, p_gun),
    'receivables', coalesce((select sum(x.b) from (select sum(case when c.tur = 'borc' then c.tutar else -c.tutar end) as b
                                                     from cari_hareketler c where c.dukkan_id = p_dukkan group by c.musteri_id) x
                              where x.b > 0), 0)::bigint,
    'supplierDebt', coalesce((select sum(x.b) from (select sum(case when h.tur = 'borc' then h.tutar else -h.tutar end) as b
                                                      from parcaci_hareketleri h where h.dukkan_id = p_dukkan group by h.parcaci_id) x
                               where x.b > 0), 0)::bigint,
    -- Azalan (miktar < minimum) ve eksideki aktif kalemler (domain stockLevel ile aynı)
    'criticalStock', (select count(*)::int from (
                        select s.min_miktar, coalesce((select round(sum(h.degisim), 3) from stok_hareketleri h where h.stok_karti_id = s.id), 0) as q
                          from stok_kartlari s where s.dukkan_id = p_dukkan and s.aktif) y
                       where y.q < 0 or y.q < y.min_miktar));
end $$;

-- Hafta / ay / tüm zamanlar kasa özeti: hareketler indirilmez, yön + yöntem + kategoriye göre toplamlar döner
-- (istemci domain donemOzeti ile özeti kurar). Günler İstanbul saatine göre, iki uç dahil; p_baslangic null = en baştan.
create or replace function kasa_donemi(p_dukkan uuid, p_baslangic date, p_bitis date) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if not kasa_gorebilir_mi(p_dukkan) then raise exception 'kasa_yetkisi_yok'; end if;
  if p_bitis is null or p_baslangic > p_bitis then raise exception 'tarih_gecersiz'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('direction', t.yon, 'method', t.yontem, 'category', t.kategori,
                                        'amount', t.toplam, 'count', t.adet))
      from (select k.yon, k.yontem, k.kategori, sum(k.tutar)::bigint as toplam, count(*)::int as adet
              from kasa_hareketleri k
             where k.dukkan_id = p_dukkan
               and istanbul_gunu(k.tarih) <= p_bitis
               and (p_baslangic is null or istanbul_gunu(k.tarih) >= p_baslangic)
             group by k.yon, k.yontem, k.kategori) t), '[]'::jsonb);
end $$;

-- Elle gider: kasa çıkışı. Tahsilat müşteriden ödeme alınarak girilir. Kasa yetkisi ister.
-- p_bilgi: {amount, method, category, description, date?}
create or replace function gider_ekle(p_dukkan uuid, p_bilgi jsonb) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare k kasa_hareketleri; v_tutar numeric; v_kategori text := p_bilgi->>'category';
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(p_dukkan) then raise exception 'abonelik_pasif'; end if;
  if not kasa_gorebilir_mi(p_dukkan) then raise exception 'kasa_yetkisi_yok'; end if;
  if jsonb_typeof(p_bilgi->'amount') is distinct from 'number' then raise exception 'tutar_gecersiz'; end if;
  v_tutar := (p_bilgi->>'amount')::numeric;
  if v_tutar <= 0 or v_tutar <> trunc(v_tutar) then raise exception 'tutar_gecersiz'; end if;
  if v_kategori = 'tahsilat' then raise exception 'tahsilat_gider_degil'; end if;
  if v_kategori is null or v_kategori not in ('parca_alis', 'parcaci_odeme', 'kira', 'fatura', 'personel', 'yemek_cay', 'diger') then
    raise exception 'gecersiz_bilgi';
  end if;
  if coalesce(p_bilgi->>'method', '') not in ('nakit', 'kart', 'havale') then raise exception 'odeme_yontemi_hatali'; end if;
  insert into kasa_hareketleri (dukkan_id, yon, tutar, yontem, kategori, aciklama, tarih)
    values (p_dukkan, 'cikis', v_tutar::bigint, p_bilgi->>'method', v_kategori, btrim(coalesce(p_bilgi->>'description', '')),
            coalesce((p_bilgi->>'date')::timestamptz, now()))
    returning * into k;
  return j_kasa(k);
end $$;

-- Yalnız elle girilmiş gider silinir. Müşteri ödemesine bağlı kayıt 'kasa_kaydi_bagli:odeme', parça alımına bağlı 'kasa_kaydi_bagli'.
create or replace function kasa_kaydi_sil(p_kasa uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare k kasa_hareketleri;
begin
  select * into k from kasa_hareketleri where id = p_kasa for update;
  if k.id is null then raise exception 'kasa_kaydi_bulunamadi'; end if;
  if not dukkan_uyesi_mi(k.dukkan_id) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(k.dukkan_id) then raise exception 'abonelik_pasif'; end if;
  if not kasa_gorebilir_mi(k.dukkan_id) then raise exception 'kasa_yetkisi_yok'; end if;
  if k.cari_hareket_id is not null then raise exception 'kasa_kaydi_bagli:odeme'; end if;
  if k.parcaci_hareketi_id is not null or k.kalem_id is not null or k.stok_hareketi_id is not null then
    raise exception 'kasa_kaydi_bagli';
  end if;
  delete from kasa_hareketleri where id = k.id;
end $$;

-- Gün sonu: beklenen nakit burada hesaplanır (istemciden alınmaz). Kapalı güne yeniden kapanışta
-- p_yeniden true ise (varsayılan, Dexie ile aynı) üzerine yazılır, false ise 'gun_kapali'.
create or replace function gun_sonu_kapat(p_dukkan uuid, p_gun date, p_sayilan bigint, p_not text default '',
                                          p_yeniden boolean default true) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare g gun_sonlari; v_beklenen bigint;
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(p_dukkan) then raise exception 'abonelik_pasif'; end if;
  if not kasa_gorebilir_mi(p_dukkan) then raise exception 'kasa_yetkisi_yok'; end if;
  if p_gun is null then raise exception 'tarih_gecersiz'; end if;
  if p_sayilan is null or p_sayilan < 0 then raise exception 'sayilan_gecersiz'; end if;
  -- Aynı gün için eşzamanlı kapanışlar sırayla: ilk kapanışta kilitlenecek satır yokken de iz kaybolmaz
  perform pg_advisory_xact_lock(hashtextextended('gun_sonu:' || p_dukkan::text || ':' || p_gun::text, 0));
  if not p_yeniden and exists (select 1 from gun_sonlari where dukkan_id = p_dukkan and gun = p_gun) then
    raise exception 'gun_kapali';
  end if;
  v_beklenen := beklenen_nakit(p_dukkan, p_gun);
  -- Yeniden kapatma: önceki kapanış geçmişe kopyalanır (iz), sonra üzerine yazılır
  insert into gun_sonu_gecmisi (dukkan_id, gun, beklenen_nakit, sayilan_nakit, fark, not_metni, kapanis, kapatan)
    select dukkan_id, gun, beklenen_nakit, sayilan_nakit, fark, not_metni, kapanis, kapatan
      from gun_sonlari where dukkan_id = p_dukkan and gun = p_gun for update;
  insert into gun_sonlari (dukkan_id, gun, beklenen_nakit, sayilan_nakit, fark, not_metni, kapanis, kapatan)
    values (p_dukkan, p_gun, v_beklenen, p_sayilan, p_sayilan - v_beklenen, btrim(coalesce(p_not, '')), now(), auth.uid())
    on conflict (dukkan_id, gun) do update
      set beklenen_nakit = excluded.beklenen_nakit, sayilan_nakit = excluded.sayilan_nakit, fark = excluded.fark,
          not_metni = excluded.not_metni, kapanis = excluded.kapanis, kapatan = excluded.kapatan
    returning * into g;
  return j_gun_sonu(g);
end $$;

-- Yalnız üyelik ister: evet/hayır para bilgisi göstermez; kasa yetkisiz çalışan da tahsilat ve teslim ödemesi
-- alırken kapalı gün uyarısını görür.
create or replace function gun_kapali_mi(p_dukkan uuid, p_gun date) returns boolean
  language plpgsql stable security definer set search_path = public as $$
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  return exists (select 1 from gun_sonlari where dukkan_id = p_dukkan and gun = p_gun);
end $$;
