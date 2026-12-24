-- Usta Defteri — giriş SQL fonksiyonları.
-- Üyeliklerim, müşteri kayıtlarım, davet deneme sınırı, davet kontrolü, oturum kapatma.
-- Çalıştırma sırası: sema → guvenlik → islemler → uygulama → giris → izinler. Tekrar çalıştırılabilir.

-- =====================================================================
-- Usta: etkin üyeliklerim (dükkân adı, rol, kasa yetkisi, üyenin adı)
-- =====================================================================
create or replace function uyeliklerim() returns jsonb
  language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'dukkanId', d.id, 'dukkanAdi', d.ad, 'dukkanKodu', d.kod, 'rol', u.rol, 'kasaGorur', u.kasa_gorur, 'ad', u.ad,
           'denemeBitis', to_char(d.deneme_bitis at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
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

-- =====================================================================
-- Davet kodu deneme sınırı (yalnız service_role / Edge Function)
-- Telefon başına 15 dakikada en çok 5 deneme; sınır kontrolü Edge Function'da (mantik.ts)
-- =====================================================================
create table if not exists davet_denemeleri (
  id bigint generated always as identity primary key,
  telefon text not null,
  zaman timestamptz not null default now()
);
create index if not exists davet_denemeleri_telefon_zaman on davet_denemeleri (telefon, zaman);
alter table davet_denemeleri enable row level security;
-- Politika yok: yalnız security definer fonksiyonlar yazar/okur
revoke all on davet_denemeleri from anon, authenticated;

-- Denemeyi yazar, bu telefonun son 15 dakikadaki deneme sayısını (bu deneme dahil) döner
create or replace function davet_denemesi_kaydet(p_telefon text) returns int
  language plpgsql security definer set search_path = public as $$
declare v_sayi int;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'yetki_yok'; end if;
  -- Aynı telefonla eşzamanlı istekler sırayla sayılır (paralel denemeyle sınır aşılamaz)
  perform pg_advisory_xact_lock(hashtextextended('davet_denemesi:' || p_telefon, 0));
  delete from davet_denemeleri where zaman < now() - interval '24 hours';
  insert into davet_denemeleri (telefon) values (p_telefon);
  select count(*)::int into v_sayi from davet_denemeleri
   where telefon = p_telefon and zaman > now() - interval '15 minutes';
  return v_sayi;
end $$;
-- Yalnız Edge Function (service_role); izinler.sql çalışmadan önce de istemciye kapalı
revoke execute on function davet_denemesi_kaydet(text) from public, anon, authenticated;

-- Kodu TÜKETMEDEN bakar (davet_kullan ile aynı kural: davet_eslesen).
-- Geçerliyse davetin müşteri kaydı, dükkânı ve kaydın şu an bağlı olduğu hesap döner:
-- {gecerli: true, musteriId, dukkanId, hesapId|null}; değilse {gecerli: false}.
-- Dönüş tipi boolean'dan jsonb'ye değişti: eski sürüm varsa önce kaldırılır (izinler.sql yeniden kısıtlar).
drop function if exists davet_kontrol(text, text);
create function davet_kontrol(p_telefon text, p_kod text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'yetki_yok'; end if;
  select jsonb_build_object('gecerli', true, 'musteriId', m.id, 'dukkanId', m.dukkan_id, 'hesapId', m.hesap_id)
    into v
    from davetler d join musteriler m on m.id = d.musteri_id
   where d.id = davet_eslesen(p_telefon, p_kod);
  return coalesce(v, jsonb_build_object('gecerli', false));
end $$;
-- Yalnız Edge Function (service_role); izinler.sql çalışmadan önce de istemciye kapalı
revoke execute on function davet_kontrol(text, text) from public, anon, authenticated;

-- Hesabın, verilen dükkân dışında bağlı (aktif ya da onay bekleyen) müşteri kaydı var mı?
-- Kurtarmada şifre yalnız davet eden dükkânda bağlı hesap için yenilenir.
create or replace function hesap_baska_dukkanda_mi(p_kullanici uuid, p_dukkan uuid) returns boolean
  language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'yetki_yok'; end if;
  return exists (select 1 from musteriler where hesap_id = p_kullanici and dukkan_id is distinct from p_dukkan);
end $$;
-- Yalnız Edge Function (service_role); izinler.sql çalışmadan önce de istemciye kapalı
revoke execute on function hesap_baska_dukkanda_mi(uuid, uuid) from public, anon, authenticated;

-- Hesap kurtarmada eski oturumları kapatır (yenileme belirteçleri + oturumlar)
-- auth.refresh_tokens.user_id Supabase'de metin (varchar): iki tarafı da metin olarak karşılaştır
create or replace function hesap_oturumlarini_kapat(p_kullanici uuid) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'yetki_yok'; end if;
  if p_kullanici is null then return; end if;
  delete from auth.refresh_tokens where user_id::text = p_kullanici::text;
  delete from auth.sessions where user_id::text = p_kullanici::text;
end $$;
-- Yalnız Edge Function (service_role); izinler.sql çalışmadan önce de istemciye kapalı
revoke execute on function hesap_oturumlarini_kapat(uuid) from public, anon, authenticated;

-- E-postaya göre hesap kimliği (Edge Function: davet ile hesap var mı?). Admin API'de e-postayla arama yok;
-- listUsers tüm kullanıcıları sayfa sayfa indirir. Yoksa null.
create or replace function hesap_kimligi_bul(p_eposta text) returns uuid
  language plpgsql stable security definer set search_path = public as $$
declare v_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'yetki_yok'; end if;
  select id into v_id from auth.users where lower(email) = lower(p_eposta) limit 1;
  return v_id;
end $$;
-- Yalnız Edge Function (service_role); izinler.sql çalışmadan önce de istemciye kapalı
revoke execute on function hesap_kimligi_bul(text) from public, anon, authenticated;

-- Hesap kurtarma (şifre unutma): "hesap başka dükkânda mı" kontrolü ve davet tüketimi TEK işlemde.
-- Hesap kimliğine advisory lock alınır; davet_kullan (bağlama) da aynı kilidi alır: kontrol ile tüketim arasında
-- hesap başka dükkâna bağlanamaz. Davetin kaydı bu hesaba bağlı değilse kurtarma değildir (davet_gecersiz).
-- Edge Function şifreyi ancak bu çağrı başarılıysa yeniler.
create or replace function davet_kullan_kurtarma(p_telefon text, p_kod text, p_kullanici uuid) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_davet uuid; v_musteri uuid; v_dukkan uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'yetki_yok'; end if;
  if p_kullanici is null then raise exception 'davet_gecersiz'; end if;
  perform pg_advisory_xact_lock(hashtextextended('hesap:' || p_kullanici::text, 0));
  select d.id, m.id, m.dukkan_id into v_davet, v_musteri, v_dukkan
    from davetler d join musteriler m on m.id = d.musteri_id
   where d.id = davet_eslesen(p_telefon, p_kod) and m.hesap_id = p_kullanici;
  if v_davet is null then raise exception 'davet_gecersiz'; end if;
  if exists (select 1 from musteriler where hesap_id = p_kullanici and dukkan_id is distinct from v_dukkan) then
    raise exception 'hesap_baska_dukkanda';
  end if;
  update davetler set kullanildi = now() where id = v_davet and kullanildi is null and son_kullanma > now();
  if not found then raise exception 'davet_gecersiz'; end if;
  return v_musteri;
end $$;
revoke execute on function davet_kullan_kurtarma(text, text, uuid) from public, anon, authenticated;
