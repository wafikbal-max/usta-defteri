-- wafmobil — 14 günlük ücretsiz deneme: kendi kendine dükkân açma.
-- Sıra: sema → guvenlik → islemler → uygulama → giris → panel → talep → medya → kayit → aktarim → bakim → demo → deneme → izinler.
-- Tekrar çalıştırılabilir. Yalnız Edge Function dukkan-ac (service_role) çağırır; tablolara istemci erişemez.

-- Telefon başına tek deneme. Sütun adı bilerek dukkan_id değil: bu tablo dükkân verisi değil,
-- dükkân silinse de telefon kaydı kalır.
create table if not exists deneme_kayitlari (
  telefon text primary key check (telefon ~ '^905[0-9]{9}$'),
  acilan_dukkan uuid not null,
  olusturma timestamptz not null default now()
);

-- Saat başına istek sayacı. IP adresi değil, gizli anahtarlı özeti tutulur.
create table if not exists deneme_istek_sayaci (
  ip_ozeti text not null,
  saat timestamptz not null,
  sayi int not null,
  primary key (ip_ozeti, saat)
);

alter table deneme_kayitlari enable row level security;
alter table deneme_istek_sayaci enable row level security;
revoke all on deneme_kayitlari, deneme_istek_sayaci from public, anon, authenticated;
grant select, insert, update, delete on deneme_kayitlari, deneme_istek_sayaci to service_role;

-- false: aynı adresten bu saatte 3 istek dolmuş
create or replace function deneme_istek_say(p_ip_ozeti text) returns boolean
  language plpgsql security definer set search_path = public as $$
begin
  delete from deneme_istek_sayaci where saat < now() - interval '1 day';
  insert into deneme_istek_sayaci as s (ip_ozeti, saat, sayi) values (p_ip_ozeti, date_trunc('hour', now()), 1)
  on conflict (ip_ozeti, saat) do update set sayi = s.sayi + 1 where s.sayi < 3;
  return found;
end $$;
revoke all on function deneme_istek_say(text) from public, anon, authenticated;
grant execute on function deneme_istek_say(text) to service_role;

-- Dükkânı, 14 günlük süreyi ve sahip üyeliğini tek işlemde yazar. Hesap önceden açılmış olmalı.
create or replace function deneme_dukkani_ac(p_kullanici uuid, p_veri jsonb) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid;
begin
  -- Sınır kontrolleri eşzamanlı isteklerle aşılamasın
  perform pg_advisory_xact_lock(hashtextextended('deneme_dukkani_ac', 0));
  -- Cevabı kaybolan çağrı yinelenirse aynı dükkân döner
  select k.acilan_dukkan into v_dukkan from deneme_kayitlari k
    join dukkan_uyeleri u on u.dukkan_id = k.acilan_dukkan
   where u.kullanici_id = p_kullanici and k.telefon = p_veri->>'telefon';
  if v_dukkan is not null then return v_dukkan; end if;
  if exists (select 1 from deneme_kayitlari where telefon = p_veri->>'telefon') then
    raise exception 'telefon_kullanildi';
  end if;
  if (select count(*) from deneme_kayitlari where olusturma > now() - interval '24 hours') >= 20 then
    raise exception 'gunluk_sinir';
  end if;
  loop
    insert into dukkanlar (ad, kod, telefon, il, deneme_bitis)
    values (p_veri->>'dukkanAdi', upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
            p_veri->>'telefon', p_veri->>'il', now() + interval '14 days')
    on conflict (kod) do nothing
    returning id into v_dukkan;
    exit when v_dukkan is not null;
  end loop;
  insert into dukkan_uyeleri (dukkan_id, kullanici_id, rol, kasa_gorur, ad)
  values (v_dukkan, p_kullanici, 'sahip', true, p_veri->>'adSoyad');
  insert into deneme_kayitlari (telefon, acilan_dukkan) values (p_veri->>'telefon', v_dukkan);
  return v_dukkan;
end $$;
revoke all on function deneme_dukkani_ac(uuid, jsonb) from public, anon, authenticated;
grant execute on function deneme_dukkani_ac(uuid, jsonb) to service_role;
