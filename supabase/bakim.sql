-- wafmobil — Bakım ve muayene takibi: bakım kayıtları, "Yaklaşanlar" listesi, hatırlatma kaydı.
-- Sıra: sema → guvenlik → islemler → uygulama → giris → panel → talep → medya → kayit → aktarim → bakim → izinler.
-- Tekrar çalıştırılabilir. JSON anahtarları src/domain/bakim.ts ile birebir.
-- Durum ve liste hesabı istemcide (src/domain/bakim.ts); sunucu yalnız aday araçları süzerek gönderir.

-- =====================================================================
-- Tablolar
-- =====================================================================
create table if not exists bakimlar (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  arac_id uuid not null references araclar on delete cascade,
  tur text not null check (tur in ('yag', 'hava_filtresi', 'polen_filtresi', 'yakit_filtresi', 'triger', 'fren_hidroligi', 'antifriz', 'diger')),
  ad text check (ad is null or char_length(ad) between 1 and 80),
  yapilan_tarih date not null,
  yapilan_km int check (yapilan_km between 0 and 3000000),
  sonraki_km int check (sonraki_km between 0 and 3000000),
  sonraki_tarih date,
  is_emri_id uuid references is_emirleri on delete set null,
  not_metni text check (char_length(not_metni) <= 500),
  olusturan uuid default auth.uid(),
  olusturma timestamptz not null default now(),
  guncelleme timestamptz not null default now(),
  check (tur <> 'diger' or ad is not null),
  check (sonraki_km is null or yapilan_km is null or sonraki_km > yapilan_km),
  check (sonraki_tarih is null or sonraki_tarih > yapilan_tarih)
);
create index if not exists bakimlar_arac on bakimlar (arac_id, yapilan_tarih desc);
create index if not exists bakimlar_dukkan on bakimlar (dukkan_id);

create table if not exists hatirlatmalar (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  arac_id uuid not null references araclar on delete cascade,
  konu text not null check (konu ~ '^(muayene|sigorta|kasko|bakim:[a-z_]+)$'),
  -- Dönemin kimliği: belge için bitiş tarihi, bakım için bakım kaydının id'si
  hedef text not null check (char_length(hedef) between 1 and 64),
  olusturan uuid default auth.uid(),
  olusturma timestamptz not null default now(),
  unique (arac_id, konu, hedef)
);
create index if not exists hatirlatmalar_dukkan on hatirlatmalar (dukkan_id);

-- =====================================================================
-- RLS: dükkân üyesi okur; yazmalar yalnız aşağıdaki fonksiyonlarla (doğrudan yazma politikası yok)
-- =====================================================================
alter table bakimlar enable row level security;
drop policy if exists bakimlar_uye on bakimlar;
create policy bakimlar_uye on bakimlar for select to authenticated using (dukkan_uyesi_mi(dukkan_id));

alter table hatirlatmalar enable row level security;
drop policy if exists hatirlatmalar_uye on hatirlatmalar;
create policy hatirlatmalar_uye on hatirlatmalar for select to authenticated using (dukkan_uyesi_mi(dukkan_id));

-- guvenlik.sql'deki döngüler bu dosyadan önce çalıştığı için tetikleyiciler burada bağlanır
do $$ declare t text; begin
  foreach t in array array['bakimlar', 'hatirlatmalar'] loop
    execute format('drop trigger if exists abonelik_yazma_denetimi on %I', t);
    execute format('create trigger abonelik_yazma_denetimi before insert or update or delete on %I for each row execute function abonelik_yazma_denetimi()', t);
    execute format('drop trigger if exists a_dukkan_degismez on %I', t);
    execute format('create trigger a_dukkan_degismez before update on %I for each row execute function dukkan_degismez()', t);
  end loop;
end $$;
drop trigger if exists ayni_dukkan_denetimi on bakimlar;
create trigger ayni_dukkan_denetimi before insert or update on bakimlar
  for each row execute function ayni_dukkan_denetimi('arac_id', 'araclar', 'is_emri_id', 'is_emirleri');
drop trigger if exists ayni_dukkan_denetimi on hatirlatmalar;
create trigger ayni_dukkan_denetimi before insert or update on hatirlatmalar
  for each row execute function ayni_dukkan_denetimi('arac_id', 'araclar');

-- =====================================================================
-- JSON yardımcısı (iç kullanım)
-- =====================================================================
create or replace function j_bakim(b bakimlar) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', b.id, 'shopId', b.dukkan_id, 'createdAt', iso(b.olusturma), 'updatedAt', iso(b.guncelleme),
    'aracId', b.arac_id, 'tur', b.tur, 'yapilanTarih', to_char(b.yapilan_tarih, 'YYYY-MM-DD'))
  || jsonb_strip_nulls(jsonb_build_object(
    'ad', b.ad, 'yapilanKm', b.yapilan_km, 'sonrakiKm', b.sonraki_km,
    'sonrakiTarih', to_char(b.sonraki_tarih, 'YYYY-MM-DD'), 'isEmriId', b.is_emri_id, 'not', b.not_metni))
$$;
revoke execute on function j_bakim(bakimlar) from public, anon, authenticated;

-- =====================================================================
-- Bakım kayıtları
-- =====================================================================
create or replace function bakimlari_listele(p_arac uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare v_dukkan uuid;
begin
  select dukkan_id into v_dukkan from araclar where id = p_arac;
  if v_dukkan is null then raise exception 'arac_bulunamadi'; end if;
  if not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  return coalesce((select jsonb_agg(j_bakim(b) order by b.yapilan_tarih desc, b.olusturma desc)
                     from bakimlar b where b.arac_id = p_arac and b.dukkan_id = v_dukkan), '[]'::jsonb);
end $$;

-- p_bilgi: { yapilanTarih, yapilanKm?, not?, kalemler: [{ tur, ad?, sonrakiKm?, sonrakiTarih? }] }
create or replace function bakim_isle(p_arac uuid, p_bilgi jsonb) returns void
  language plpgsql security definer set search_path = public as $$
declare a araclar; v_tarih date; v_km int; v_not text; k jsonb; v_an timestamptz := now();
begin
  select * into a from araclar where id = p_arac for update;
  if a.id is null then raise exception 'arac_bulunamadi'; end if;
  if not dukkan_uyesi_mi(a.dukkan_id) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(a.dukkan_id) then raise exception 'abonelik_pasif'; end if;
  -- "is distinct from": alan hiç yoksa jsonb_typeof null döner, "<>" kontrolü atlanırdı
  if jsonb_typeof(p_bilgi->'kalemler') is distinct from 'array' or jsonb_array_length(p_bilgi->'kalemler') not between 1 and 20 then
    raise exception 'gecersiz_bilgi';
  end if;
  begin
    v_tarih := (p_bilgi->>'yapilanTarih')::date;
    v_km := (p_bilgi->>'yapilanKm')::int;
  exception when others then raise exception 'gecersiz_bilgi';
  end;
  if v_tarih is null or v_tarih > bugun_istanbul() + 1 then raise exception 'gecersiz_bilgi'; end if;
  v_not := nullif(btrim(coalesce(p_bilgi->>'not', '')), '');
  for k in select * from jsonb_array_elements(p_bilgi->'kalemler') loop
    begin
      insert into bakimlar (dukkan_id, arac_id, tur, ad, yapilan_tarih, yapilan_km, sonraki_km, sonraki_tarih, not_metni, olusturma, guncelleme)
      values (a.dukkan_id, a.id, k->>'tur',
              case when k->>'tur' = 'diger' then nullif(btrim(coalesce(k->>'ad', '')), '') end,
              v_tarih, v_km, (k->>'sonrakiKm')::int, (k->>'sonrakiTarih')::date, v_not, v_an, v_an);
    exception when check_violation or invalid_text_representation or numeric_value_out_of_range or datetime_field_overflow then
      raise exception 'gecersiz_bilgi';
    end;
  end loop;
  -- Araç km'si geri gitmez
  if v_km is not null and coalesce(a.km, -1) < v_km then
    update araclar set km = v_km, guncelleme = v_an where id = a.id;
  end if;
end $$;

create or replace function bakim_sil(p_bakim uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid;
begin
  select dukkan_id into v_dukkan from bakimlar where id = p_bakim;
  if v_dukkan is null then raise exception 'bakim_bulunamadi'; end if;
  -- Bakım geçmişini yalnız dükkân sahibi siler (araç silme ile aynı kural)
  if not dukkan_sahibi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(v_dukkan) then raise exception 'abonelik_pasif'; end if;
  delete from bakimlar where id = p_bakim;
end $$;

-- =====================================================================
-- Yaklaşanlar: aday araçlar (istemci yaklasanlariKur ile süzer ve sıralar)
-- Tam araç listesi gönderilmez. Km tahmini src/domain/bakim.ts tahminiKm ile AYNI kuralla burada da yapılır:
-- en eski ve en yeni okuma (tarih, sonra km sırasıyla), en az 30 gün arayla ve artıyorsa günlük ortalama; sonuç
-- bilinen en yüksek km'nin (araç kaydı dahil) altına düşmez. İstemciye yalnız bu iki okuma ve alt sınır gider.
-- =====================================================================
create or replace function arac_km_ozeti(p_dukkan uuid, p_bugun date)
  returns table (arac_id uuid, ilk_tarih date, ilk_km int, son_tarih date, son_km int, alt_sinir int, tahmin int)
  language sql stable security definer set search_path = public as $$
  with nokta as (
    select w.arac_id, (w.olusturma at time zone 'Europe/Istanbul')::date as tarih, w.km
      from is_emirleri w where w.dukkan_id = p_dukkan and w.km is not null
    union all
    select b.arac_id, b.yapilan_tarih, b.yapilan_km from bakimlar b where b.dukkan_id = p_dukkan and b.yapilan_km is not null
  ), uc as (
    select a.id as arac_id,
           (select n.tarih from nokta n where n.arac_id = a.id order by n.tarih, n.km limit 1) as ilk_tarih,
           (select n.km from nokta n where n.arac_id = a.id order by n.tarih, n.km limit 1) as ilk_km,
           (select n.tarih from nokta n where n.arac_id = a.id order by n.tarih desc, n.km desc limit 1) as son_tarih,
           (select n.km from nokta n where n.arac_id = a.id order by n.tarih desc, n.km desc limit 1) as son_km,
           greatest(coalesce(a.km, 0), coalesce((select max(n.km) from nokta n where n.arac_id = a.id), 0)) as alt_sinir
      from araclar a where a.dukkan_id = p_dukkan
  )
  select u.arac_id, u.ilk_tarih, u.ilk_km, u.son_tarih, u.son_km, u.alt_sinir,
         case when u.son_km is null or u.son_tarih - u.ilk_tarih < 30 or u.son_km <= u.ilk_km then u.alt_sinir
              else greatest(u.alt_sinir, round(u.son_km + (u.son_km - u.ilk_km)::numeric / (u.son_tarih - u.ilk_tarih)
                                                  * greatest(0, p_bugun - u.son_tarih))::int) end
    from uc u
$$;
revoke execute on function arac_km_ozeti(uuid, date) from public, anon, authenticated;

drop function if exists yaklasan_kaynaklari(uuid, date);
create or replace function yaklasan_kaynaklari(p_dukkan uuid, p_bugun date) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare v_sinir date;
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if p_bugun is null or abs(p_bugun - bugun_istanbul()) > 2 then raise exception 'gecersiz_bilgi'; end if;
  v_sinir := p_bugun + 30;  -- YAKLASAN_GUN
  return coalesce((
    with son as (  -- her araç ve tür için en yeni bakım ("diger" adına göre ayrı)
      select distinct on (b.arac_id, b.tur, tr_kucuk(coalesce(b.ad, ''))) b.*
        from bakimlar b where b.dukkan_id = p_dukkan
       order by b.arac_id, b.tur, tr_kucuk(coalesce(b.ad, '')), b.yapilan_tarih desc, b.olusturma desc
    ), km as (select * from arac_km_ozeti(p_dukkan, p_bugun)
    ), aday as (
      select a.*, k.ilk_tarih, k.ilk_km, k.son_tarih, k.son_km, k.alt_sinir
        from araclar a join km k on k.arac_id = a.id
       where a.dukkan_id = p_dukkan and (
             a.muayene_bitis <= v_sinir or a.sigorta_bitis <= v_sinir or a.kasko_bitis <= v_sinir
          -- YAKLASTI_KM = 1000; yuvarlama farkı için küçük pay (fazla aday zararsız, istemci süzer)
          or exists (select 1 from son s where s.arac_id = a.id
                      and (s.sonraki_tarih <= v_sinir or s.sonraki_km - k.tahmin <= 1100)))
    )
    select jsonb_agg(jsonb_build_object(
             'arac', jsonb_build_object('id', a.id, 'plate', a.plaka, 'brand', coalesce(a.marka, ''), 'model', coalesce(a.model, ''))
                     || jsonb_strip_nulls(jsonb_build_object(
                          'inspectionUntil', to_char(a.muayene_bitis, 'YYYY-MM-DD'),
                          'insuranceUntil', to_char(a.sigorta_bitis, 'YYYY-MM-DD'),
                          'cascoUntil', to_char(a.kasko_bitis, 'YYYY-MM-DD'))),
             'sahip', (select jsonb_build_object('id', m.id, 'name', m.ad, 'phone', m.telefon, 'whatsappConsent', m.telefon_whatsapp)
                         from musteriler m where m.id = a.guncel_sahip_id and m.dukkan_id = p_dukkan),
             'bakimlar', coalesce((select jsonb_agg(j_bakim(s)) from son s where s.arac_id = a.id), '[]'::jsonb),
             'kmNoktalari', case when a.son_km is null then '[]'::jsonb else jsonb_build_array(
                               jsonb_build_object('tarih', to_char(a.ilk_tarih, 'YYYY-MM-DD'), 'km', a.ilk_km),
                               jsonb_build_object('tarih', to_char(a.son_tarih, 'YYYY-MM-DD'), 'km', a.son_km)) end,
             'kmAltSinir', a.alt_sinir,
             -- Yalnız şu anki dönemlerin hatırlatmaları (eski dönemler listeyi büyütmesin)
             'hatirlatmalar', coalesce((select jsonb_agg(jsonb_build_object('konu', h.konu, 'hedef', h.hedef, 'createdAt', iso(h.olusturma)))
                                          from hatirlatmalar h
                                         where h.arac_id = a.id and h.dukkan_id = p_dukkan
                                           and ((h.konu = 'muayene' and h.hedef = to_char(a.muayene_bitis, 'YYYY-MM-DD'))
                                             or (h.konu = 'sigorta' and h.hedef = to_char(a.sigorta_bitis, 'YYYY-MM-DD'))
                                             or (h.konu = 'kasko' and h.hedef = to_char(a.kasko_bitis, 'YYYY-MM-DD'))
                                             or h.hedef in (select s.id::text from son s where s.arac_id = a.id))), '[]'::jsonb)))
      from aday a), '[]'::jsonb);
end $$;

-- WhatsApp hatırlatması açıldı: aynı dönem için tek kayıt, zamanı güncellenir
create or replace function hatirlatma_kaydet(p_arac uuid, p_konu text, p_hedef text) returns void
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid;
begin
  select dukkan_id into v_dukkan from araclar where id = p_arac;
  if v_dukkan is null then raise exception 'arac_bulunamadi'; end if;
  if not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(v_dukkan) then raise exception 'abonelik_pasif'; end if;
  begin
    insert into hatirlatmalar (dukkan_id, arac_id, konu, hedef) values (v_dukkan, p_arac, p_konu, p_hedef)
    on conflict (arac_id, konu, hedef) do update set olusturma = now(), olusturan = auth.uid();
  exception when check_violation or not_null_violation then raise exception 'gecersiz_bilgi';
  end;
end $$;
