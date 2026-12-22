-- wafmobil — Tanıtım sayfasından gelen demo talepleri.
-- Sıra: sema → guvenlik → islemler → uygulama → giris → panel → talep → medya → kayit → aktarim → bakim → demo → izinler.
-- Tekrar çalıştırılabilir. Yazma yalnız Edge Function demo-talebi (service_role); okuma/güncelleme yalnız platform yöneticisi,
-- aşağıdaki fonksiyonlarla. Tabloya hiçbir istemci rolü doğrudan erişemez.

create table if not exists demo_talepleri (
  id uuid primary key default gen_random_uuid(),
  ad_soyad text not null check (char_length(ad_soyad) between 2 and 100),
  dukkan_adi text not null check (char_length(dukkan_adi) between 2 and 100),
  telefon text not null check (telefon ~ '^905[0-9]{9}$'),
  sehir text not null check (char_length(sehir) between 2 and 100),
  meslek text not null check (meslek in ('tamirci', 'kaportaci', 'elektrikci', 'lastikci', 'diger')),
  calisan_sayisi text check (calisan_sayisi in ('1', '2-5', '6-10', '11+')),
  not_metni text check (char_length(not_metni) <= 500),
  kvkk_onay_zamani timestamptz not null,
  durum text not null default 'yeni' check (durum in ('yeni', 'arandi', 'musteri_oldu', 'ilgilenmiyor')),
  yonetici_notu text check (char_length(yonetici_notu) <= 1000),
  olusturma timestamptz not null default now(),
  guncelleme timestamptz not null default now()
);
create index if not exists demo_talepleri_sira on demo_talepleri (olusturma desc, id);

-- Saat başına istek sayacı. IP adresi değil, gizli anahtarlı özeti tutulur; bir günden eski satırlar silinir.
create table if not exists demo_istek_sayaci (
  ip_ozeti text not null,
  saat timestamptz not null,
  sayi int not null,
  primary key (ip_ozeti, saat)
);

alter table demo_talepleri enable row level security;
alter table demo_istek_sayaci enable row level security;
revoke all on demo_talepleri, demo_istek_sayaci from public, anon, authenticated;
grant select, insert, update, delete on demo_talepleri, demo_istek_sayaci to service_role;

-- Gizlilik metnindeki süre: talepler 12 ay saklanır. Zamanlanmış iş yok; yeni talepte ve liste açılınca temizlenir.
create or replace function demo_eskileri_sil() returns void
  language sql security definer set search_path = public as $$
  delete from demo_talepleri where olusturma < now() - interval '12 months';
  delete from demo_istek_sayaci where saat < now() - interval '1 day';
$$;
revoke all on function demo_eskileri_sil() from public, anon, authenticated;

-- true: kaydedildi · false: aynı adresten bu saatte 5 istek dolmuş
create or replace function demo_talebi_kaydet(p_ip_ozeti text, p_veri jsonb) returns boolean
  language plpgsql security definer set search_path = public as $$
begin
  perform demo_eskileri_sil();
  insert into demo_istek_sayaci as s (ip_ozeti, saat, sayi) values (p_ip_ozeti, date_trunc('hour', now()), 1)
  on conflict (ip_ozeti, saat) do update set sayi = s.sayi + 1 where s.sayi < 5;
  if not found then return false; end if;
  insert into demo_talepleri (ad_soyad, dukkan_adi, telefon, sehir, meslek, calisan_sayisi, not_metni, kvkk_onay_zamani)
  values (p_veri->>'adSoyad', p_veri->>'dukkanAdi', p_veri->>'telefon', p_veri->>'sehir', p_veri->>'meslek',
          p_veri->>'calisanSayisi', p_veri->>'not', now());
  return true;
end $$;
revoke all on function demo_talebi_kaydet(text, jsonb) from public, anon, authenticated;
grant execute on function demo_talebi_kaydet(text, jsonb) to service_role;

create or replace function demo_talepleri_listele(p_durum text default null, p_limit int default 50, p_atla int default 0) returns jsonb
  language plpgsql security definer set search_path = public as $$
begin
  if not platform_yoneticisi_mi() then raise exception 'yetki_yok'; end if;
  perform demo_eskileri_sil();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', t.id, 'adSoyad', t.ad_soyad, 'dukkanAdi', t.dukkan_adi, 'telefon', t.telefon, 'sehir', t.sehir,
             'meslek', t.meslek, 'calisanSayisi', t.calisan_sayisi, 'not', t.not_metni,
             'durum', t.durum, 'yoneticiNotu', coalesce(t.yonetici_notu, ''), 'olusturma', iso(t.olusturma))
             order by t.olusturma desc, t.id)
      from (select * from demo_talepleri where p_durum is null or durum = p_durum
             order by olusturma desc, id
             limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_atla, 0), 0)) t), '[]'::jsonb);
end $$;

create or replace function demo_talebi_guncelle(p_id uuid, p_durum text, p_not text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if not platform_yoneticisi_mi() then raise exception 'yetki_yok'; end if;
  begin
    update demo_talepleri set durum = p_durum, yonetici_notu = nullif(btrim(p_not), ''), guncelleme = now() where id = p_id;
  exception when check_violation or not_null_violation then raise exception 'gecersiz_bilgi';
  end;
  if not found then raise exception 'demo_talebi_bulunamadi'; end if;
end $$;
