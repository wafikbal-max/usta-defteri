-- Usta Defteri — eski programdan (Progratik) müşteri ve araç aktarımı.
-- Sıra: sema → guvenlik → islemler → uygulama → giris → panel → talep → medya → kayit → aktarim → izinler. Tekrar çalıştırılabilir.
--
-- Panel dökümü tarayıcıda okur (src/domain/progratik.ts), müşterileri parça parça (en çok 200) bu fonksiyona gönderir.
-- Bu sürüm yalnız telefonu olan müşterileri alır (telefon zorunlu kalır). Bakiye, TC no ve servis geçmişi alınmaz.

-- Eski programdaki kart kodu: aynı dosya ikinci kez yüklenirse mükerrer müşteri açılmaz
alter table musteriler add column if not exists aktarim_kodu text;
create unique index if not exists musteriler_aktarim_kodu on musteriler (dukkan_id, aktarim_kodu) where aktarim_kodu is not null;

-- p_parca: { musteriler: [{ kod, ad, telefon, adres?, il?, ilce?, not?, araclar: [{ plaka, marka?, model?, yil?, yakit?, renk?, sasiNo? }] }] }
-- Kurallar:
--  - Yalnız dükkân SAHİBİ çağırabilir.
--  - Aynı aktarım kodu zaten varsa o müşteri kullanılır (yeniden açılmaz).
--  - Telefon dükkânda başka bir aktif müşteride varsa yeni müşteri açılmaz: araçlar o müşteriye eklenir.
--  - Plaka dükkânda varsa araç atlanır.
--  - Biçimi bozuk kayıt atlanır ve rapora yazılır; parçanın geri kalanı yine kaydedilir.
-- Dönüş: { yeniMusteri, mevcutMusteri, yeniArac, atlanan: [{ kod, neden }] }
create or replace function eski_kayitlari_aktar(p_dukkan uuid, p_parca jsonb) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare
  p_musteriler jsonb := p_parca->'musteriler'; m jsonb; a jsonb; v_id uuid; v_arac uuid; v_kod text; v_ad text; v_tel text; v_plaka text; v_yil int; v_yakit text;
  v_yeni int := 0; v_mevcut int := 0; v_arac_say int := 0; v_atlanan jsonb := '[]'::jsonb;
begin
  if not dukkan_sahibi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if coalesce(jsonb_typeof(p_musteriler), '') <> 'array' or jsonb_array_length(p_musteriler) > 200 then raise exception 'gecersiz_bilgi'; end if;
  -- Aynı dükkâna eşzamanlı iki aktarım sırayla çalışır
  perform pg_advisory_xact_lock(hashtextextended('aktarim:' || p_dukkan::text, 0));

  for m in select * from jsonb_array_elements(p_musteriler) loop
    v_kod := nullif(btrim(coalesce(m->>'kod', '')), '');
    v_ad := left(regexp_replace(btrim(coalesce(m->>'ad', '')), '\s+', ' ', 'g'), 120);
    v_tel := m->>'telefon';
    if v_kod is null or v_ad = '' or v_tel is null or v_tel !~ '^90[0-9]{10}$' then
      v_atlanan := v_atlanan || jsonb_build_object('kod', coalesce(v_kod, ''), 'neden', 'Ad ya da telefon geçersiz');
      continue;
    end if;

    v_id := null;
    select id into v_id from musteriler where dukkan_id = p_dukkan and aktarim_kodu = v_kod;
    if v_id is null then
      select id into v_id from musteriler where dukkan_id = p_dukkan and telefon = v_tel and kayit_durumu = 'aktif' limit 1;
    end if;
    if v_id is not null then
      v_mevcut := v_mevcut + 1;
    else
      insert into musteriler (dukkan_id, ad, telefon, adres, il, ilce, not_metni, aktarim_kodu)
        values (p_dukkan, v_ad, v_tel,
                left(nullif(btrim(coalesce(m->>'adres', '')), ''), 300),
                left(nullif(btrim(coalesce(m->>'il', '')), ''), 60),
                left(nullif(btrim(coalesce(m->>'ilce', '')), ''), 60),
                left(nullif(btrim(coalesce(m->>'not', '')), ''), 2000),
                v_kod)
        returning id into v_id;
      v_yeni := v_yeni + 1;
    end if;

    for a in select * from jsonb_array_elements(coalesce(m->'araclar', '[]'::jsonb)) loop
      v_plaka := upper(regexp_replace(coalesce(a->>'plaka', ''), '\s', '', 'g'));
      if v_plaka !~ '^[0-9]{2}[A-Z]{1,3}[0-9]{1,5}$' then
        v_atlanan := v_atlanan || jsonb_build_object('kod', v_kod, 'neden', 'Plaka geçersiz');
        continue;
      end if;
      -- Tekrar aktarımda bu müşterinin zaten olan aracı sessizce geçilir; başkasınınsa rapora yazılır
      if exists (select 1 from araclar where dukkan_id = p_dukkan and plaka = v_plaka and guncel_sahip_id = v_id) then
        continue;
      end if;
      if exists (select 1 from araclar where dukkan_id = p_dukkan and plaka = v_plaka) then
        v_atlanan := v_atlanan || jsonb_build_object('kod', v_kod, 'neden', v_plaka || ' zaten kayıtlı');
        continue;
      end if;
      v_yil := case when coalesce(a->>'yil', '') ~ '^(19|20)[0-9]{2}$' then (a->>'yil')::int end;
      v_yakit := case when a->>'yakit' in ('benzin', 'dizel', 'lpg', 'hibrit', 'elektrik') then a->>'yakit' end;
      insert into araclar (dukkan_id, plaka, marka, model, yil, yakit, renk, sasi_no, guncel_sahip_id)
        values (p_dukkan, v_plaka,
                left(nullif(btrim(coalesce(a->>'marka', '')), ''), 40),
                left(nullif(btrim(coalesce(a->>'model', '')), ''), 80),
                v_yil, v_yakit,
                left(nullif(btrim(coalesce(a->>'renk', '')), ''), 30),
                left(nullif(btrim(coalesce(a->>'sasiNo', '')), ''), 30),
                v_id)
        returning id into v_arac;
      insert into arac_sahiplikleri (dukkan_id, arac_id, musteri_id) values (p_dukkan, v_arac, v_id);
      v_arac_say := v_arac_say + 1;
    end loop;
  end loop;

  return jsonb_build_object('yeniMusteri', v_yeni, 'mevcutMusteri', v_mevcut, 'yeniArac', v_arac_say, 'atlanan', v_atlanan);
end $$;
