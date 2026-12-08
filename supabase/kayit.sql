-- Usta Defteri — müşterinin dükkân koduyla kendi kendine kaydı (tasarım §8.1) ve ustanın onay listesi.
-- Sıra: sema → guvenlik → islemler → uygulama → giris → panel → talep → medya → kayit → izinler. Tekrar çalıştırılabilir.
--
-- Akış: müşteri /kayit/<DÜKKÂN KODU> sayfasında ad, telefon, (isteğe bağlı plaka) ve şifre girer →
-- Edge Function `kendi-kaydol` hesabı açar (ya da mevcut hesabın şifresini doğrular) ve `kendi_kaydi_ac` ile
-- "onay bekliyor" kaydını yazar → usta panelde onaylar, aynı telefonlu kayıtla birleştirir ya da reddeder.
-- Kayıt mevcut bir müşterinin telefonuyla eşleşse de OTOMATİK bağlanmaz (tasarım §11): usta birleştirene kadar
-- geçmiş kayıtlar görünmez.

-- =====================================================================
-- İç yardımcılar (istemciye kapalı)
-- =====================================================================

-- Müşteri hesabının telefonu: hesap e-postası m<telefon>@musteri.usta-defteri.invalid (davet-kullan/mantik.ts).
-- Kayıttaki telefon her zaman buradan gelir: kimse başka bir numarayla kayıt yazamaz.
create or replace function hesap_telefonu(p_kullanici uuid) returns text
  language sql stable security definer set search_path = public as $$
  select substring(email from '^m(90[0-9]{10})@musteri\.usta-defteri\.invalid$') from auth.users where id = p_kullanici
$$;
revoke execute on function hesap_telefonu(uuid) from public, anon, authenticated;

-- Dükkân başına aynı anda en çok bu kadar onay bekleyen kayıt (kötüye kullanıma karşı)
create or replace function kendi_kaydi_sinir() returns int language sql immutable as $$ select 50 $$;

-- Kaydı yazar (hesap ve telefon doğrulanmış varsayılır). Aynı dükkânda bu hesabın aktif ya da bekleyen kaydı varsa onu döner.
create or replace function kendi_kaydi_yaz(p_kullanici uuid, p_dukkan_kodu text, p_ad text, p_plaka text,
                                           p_marka text default null, p_model text default null) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid; v_musteri uuid; v_arac uuid; v_telefon text; v_ad text := btrim(coalesce(p_ad, ''));
        v_plaka text := upper(regexp_replace(coalesce(p_plaka, ''), '\s', '', 'g'));
begin
  if p_kullanici is null then raise exception 'giris_gerekli'; end if;
  v_telefon := hesap_telefonu(p_kullanici);
  if v_telefon is null then raise exception 'telefon_gecersiz'; end if;
  if length(v_ad) < 2 or length(v_ad) > 80 then raise exception 'ad_gecersiz'; end if;
  if length(v_plaka) > 12 then raise exception 'plaka_gecersiz'; end if;
  select id into v_dukkan from dukkanlar where kod = upper(btrim(coalesce(p_dukkan_kodu, '')));
  if v_dukkan is null then raise exception 'dukkan_bulunamadi'; end if;
  -- Aynı hesabın aynı dükkândaki eşzamanlı kayıtları sırayla
  perform pg_advisory_xact_lock(hashtextextended('kayit:' || p_kullanici::text || ':' || v_dukkan::text, 0));
  select id into v_musteri from musteriler where dukkan_id = v_dukkan and hesap_id = p_kullanici
   order by (kayit_durumu = 'aktif') desc limit 1;
  if v_musteri is not null then return v_musteri; end if;
  if (select count(*) from musteriler where dukkan_id = v_dukkan and kayit_durumu = 'onay_bekliyor') >= kendi_kaydi_sinir() then
    raise exception 'cok_bekleyen_kayit';
  end if;
  insert into musteriler (dukkan_id, ad, telefon, hesap_id, kayit_durumu)
    values (v_dukkan, v_ad, v_telefon, p_kullanici, 'onay_bekliyor') returning id into v_musteri;
  if v_plaka <> '' then
    if exists (select 1 from araclar where dukkan_id = v_dukkan and plaka = v_plaka) then
      -- Plaka dükkânda kayıtlı: araca erişim verilmez, usta birleştirirken görür
      update musteriler set not_metni = 'Kayıtta belirtilen plaka: ' || v_plaka || ' (dükkânda kayıtlı araç)' where id = v_musteri;
    else
      insert into araclar (dukkan_id, plaka, marka, model, guncel_sahip_id)
        values (v_dukkan, v_plaka, nullif(btrim(coalesce(p_marka, '')), ''), nullif(btrim(coalesce(p_model, '')), ''), v_musteri)
        returning id into v_arac;
      insert into arac_sahiplikleri (dukkan_id, arac_id, musteri_id) values (v_dukkan, v_arac, v_musteri);
    end if;
  end if;
  return v_musteri;
end $$;
revoke execute on function kendi_kaydi_yaz(uuid, text, text, text, text, text) from public, anon, authenticated;

-- =====================================================================
-- Edge Function (service_role)
-- =====================================================================

-- Dükkân kodu geçerli mi? (hesap açmadan önce bakılır: kodsuz hesap açılmaz)
create or replace function dukkan_kodu_var_mi(p_kod text) returns boolean
  language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'yetki_yok'; end if;
  return exists (select 1 from dukkanlar where kod = upper(btrim(coalesce(p_kod, ''))));
end $$;
revoke execute on function dukkan_kodu_var_mi(text) from public, anon, authenticated;

create or replace function kendi_kaydi_ac(p_kullanici uuid, p_dukkan_kodu text, p_ad text, p_plaka text) returns uuid
  language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'yetki_yok'; end if;
  return kendi_kaydi_yaz(p_kullanici, p_dukkan_kodu, p_ad, p_plaka);
end $$;
revoke execute on function kendi_kaydi_ac(uuid, text, text, text) from public, anon, authenticated;

-- Giriş yapmış müşteri (uygulama içinden başka dükkâna kaydolma). Telefon artık hesaptan gelir; p_telefon yok sayılır.
-- (Eski sürüm islemler.sql'deydi ve p_telefon'u olduğu gibi yazıyordu.)
create or replace function kendi_kaydini_olustur(p_dukkan_kodu text, p_ad text, p_telefon text,
                                                 p_plaka text, p_marka text, p_model text) returns uuid
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'giris_gerekli'; end if;
  return kendi_kaydi_yaz(auth.uid(), p_dukkan_kodu, p_ad, p_plaka, p_marka, p_model);
end $$;

-- =====================================================================
-- Panel (dükkân üyesi): onay bekleyen kayıtlar ve reddetme. Onay/birleştirme: islemler.sql kaydi_onayla.
-- =====================================================================

-- En yeni önce, en çok 100. Aynı telefonlu aktif kayıt varsa "eslesen" (usta birleştirmeyi seçer).
create or replace function bekleyen_kayitlar(p_dukkan uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', m.id, 'ad', m.ad, 'telefon', m.telefon, 'olusturma', iso(m.olusturma), 'not', m.not_metni,
             'plakalar', coalesce((select jsonb_agg(a.plaka order by a.plaka) from araclar a where a.guncel_sahip_id = m.id), '[]'::jsonb),
             'eslesen', (select jsonb_build_object('id', e.id, 'ad', e.ad) from musteriler e
                          where e.dukkan_id = m.dukkan_id and e.telefon = m.telefon and e.kayit_durumu = 'aktif' limit 1))
           order by m.olusturma desc, m.id)
      from (select * from musteriler where dukkan_id = p_dukkan and kayit_durumu = 'onay_bekliyor'
             order by olusturma desc, id limit 100) m
  ), '[]'::jsonb);
end $$;

-- Bekleyen kaydı siler. Kayıtla açılan ve başka kaydı olmayan araç da silinir (iş emri bağlıysa kalır).
-- Hesap silinmez: müşteri başka dükkânda kayıtlı olabilir.
create or replace function kaydi_reddet(p_bekleyen uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid; v_araclar uuid[];
begin
  select dukkan_id into v_dukkan from musteriler where id = p_bekleyen and kayit_durumu = 'onay_bekliyor' for update;
  if v_dukkan is null or not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  select coalesce(array_agg(arac_id), '{}') into v_araclar from arac_sahiplikleri where musteri_id = p_bekleyen;
  delete from musteriler where id = p_bekleyen; -- sahiplik, talep ve randevular zincirleme silinir
  delete from araclar a
   where a.id = any(v_araclar) and a.dukkan_id = v_dukkan
     and not exists (select 1 from arac_sahiplikleri s where s.arac_id = a.id)
     and not exists (select 1 from is_emirleri w where w.arac_id = a.id);
end $$;
