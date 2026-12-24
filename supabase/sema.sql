-- Usta Defteri: tablolar, kısıtlar, indeksler. İş kuralı yok.
-- Sıra: sema.sql → guvenlik.sql → islemler.sql. Tekrar çalıştırılabilir.

-- =====================================================================
-- Dükkânlar ve üyelik
-- =====================================================================
create table if not exists dukkanlar (
  id uuid primary key default gen_random_uuid(),
  ad text not null,
  kod text not null unique check (kod ~ '^[A-Z0-9]{6}$'), -- QR / kendi kendine kayıt kodu
  telefon text,
  adres text,
  il text,
  ilce text,
  vergi_dairesi text,
  vergi_no text,
  abonelik_durumu text not null default 'aktif' check (abonelik_durumu in ('aktif', 'pasif')),
  is_emri_sayaci int not null default 0,
  is_emri_yili int not null default extract(year from now())::int,
  olusturma timestamptz not null default now(),
  guncelleme timestamptz not null default now()
);
-- Ücretsiz deneme bitişi; boş = süresiz (mevcut dükkânlar)
alter table dukkanlar add column if not exists deneme_bitis timestamptz;

create table if not exists dukkan_ayarlari (
  dukkan_id uuid primary key references dukkanlar on delete cascade,
  randevu_sabah_kapasite int not null default 4 check (randevu_sabah_kapasite >= 0),
  randevu_ogle_kapasite int not null default 4 check (randevu_ogle_kapasite >= 0),
  kapali_gunler int[] not null default '{0}', -- 0 = Pazar (extract(dow))
  kapali_tarihler date[] not null default '{}',
  bildirim_durumlari text[] not null default '{onay_bekliyor,hazir}'
);

create table if not exists dukkan_uyeleri (
  dukkan_id uuid not null references dukkanlar on delete cascade,
  kullanici_id uuid not null references auth.users on delete cascade,
  rol text not null check (rol in ('sahip', 'calisan')),
  kasa_gorur boolean not null default false,
  aktif boolean not null default true,
  olusturma timestamptz not null default now(),
  primary key (dukkan_id, kullanici_id)
);
create index if not exists dukkan_uyeleri_kullanici on dukkan_uyeleri (kullanici_id);

create table if not exists platform_yoneticileri (
  kullanici_id uuid primary key references auth.users on delete cascade
);

-- Dükkân açılınca ayar satırı da açılır
create or replace function dukkan_ayari_ac() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into dukkan_ayarlari (dukkan_id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists dukkan_ayari_ac on dukkanlar;
create trigger dukkan_ayari_ac after insert on dukkanlar for each row execute function dukkan_ayari_ac();

-- =====================================================================
-- Müşteriler, araçlar, sahiplik dönemleri
-- =====================================================================
create table if not exists musteriler (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  ad text not null,
  telefon text not null check (telefon ~ '^90[0-9]{10}$'),
  telefon_whatsapp boolean not null default true,
  telefon2 text,
  adres text,
  il text,
  ilce text,
  tur text not null default 'bireysel' check (tur in ('bireysel', 'firma')),
  unvan text,
  vergi_dairesi text,
  vergi_no text,
  dogum_gunu date,
  kaynak text check (kaynak in ('tavsiye', 'google', 'sosyal_medya', 'yoldan', 'diger')),
  kaynak_not text,
  not_metni text,
  kvkk_onay_tarihi timestamptz,
  kampanya_izin_tarihi timestamptz,
  kayit_durumu text not null default 'aktif' check (kayit_durumu in ('aktif', 'onay_bekliyor')),
  hesap_id uuid references auth.users on delete set null,
  olusturma timestamptz not null default now(),
  guncelleme timestamptz not null default now()
);
-- Aynı telefon dükkânda bir kez (bekleyen kayıtlar hariç: kendi kendine kayıt mevcut numarayla gelebilir, usta birleştirir)
drop index if exists musteriler_telefon;
create unique index musteriler_telefon on musteriler (dukkan_id, telefon) where kayit_durumu = 'aktif';
create index if not exists musteriler_hesap on musteriler (hesap_id);

create table if not exists araclar (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  plaka text not null check (plaka ~ '^[0-9]{2}[A-Z]{1,3}[0-9]{1,5}$'),
  marka text,
  model text,
  yil int,
  yakit text,
  vites text,
  motor_hacmi text,
  sasi_no text,
  motor_no text,
  km int check (km >= 0),
  renk text,
  ruhsat_foto_yolu text,
  muayene_bitis date,
  sigorta_bitis date,
  kasko_bitis date,
  not_metni text,
  guncel_sahip_id uuid references musteriler on delete set null,
  olusturma timestamptz not null default now(),
  guncelleme timestamptz not null default now(),
  unique (dukkan_id, plaka)
);

create table if not exists arac_sahiplikleri (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  arac_id uuid not null references araclar on delete cascade,
  musteri_id uuid not null references musteriler on delete cascade,
  baslangic timestamptz not null default now(),
  bitis timestamptz,
  check (bitis is null or bitis >= baslangic)
);
create unique index if not exists arac_tek_acik_donem on arac_sahiplikleri (arac_id) where bitis is null;
create index if not exists arac_sahiplikleri_musteri on arac_sahiplikleri (musteri_id);

-- =====================================================================
-- Davetler (müşteri hesabı bağlama). Kodun kendisi saklanmaz, yalnız özeti.
-- =====================================================================
create table if not exists davetler (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  musteri_id uuid not null references musteriler on delete cascade,
  kod_ozeti text not null,
  son_kullanma timestamptz not null default now() + interval '7 days',
  kullanildi timestamptz,
  olusturan uuid references auth.users on delete set null,
  olusturma timestamptz not null default now()
);
create index if not exists davetler_musteri on davetler (musteri_id);

-- =====================================================================
-- Defter: iş emri, kalem, teklif, onay, durum geçmişi, takip linki
-- (src/domain/types.ts modelinin Türkçe karşılığı; para kuruş, KDV hariç birim fiyat)
-- =====================================================================
create table if not exists is_emirleri (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  no text not null,
  arac_id uuid not null references araclar on delete restrict,
  musteri_id uuid not null references musteriler on delete restrict, -- açıldığı andaki sahip; borç buna yazılır
  durum text not null default 'kabul' check (durum in ('kabul', 'serviste', 'onay_bekliyor', 'hazir', 'teslim')),
  sikayet text not null default '',
  km int check (km >= 0),
  hazir_tarihi timestamptz,
  teslim_tarihi timestamptz,
  olusturma timestamptz not null default now(),
  guncelleme timestamptz not null default now(),
  unique (dukkan_id, no)
);
create index if not exists is_emirleri_musteri on is_emirleri (musteri_id);

create table if not exists is_emri_kalemleri (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  is_emri_id uuid not null references is_emirleri on delete cascade,
  tur text not null check (tur in ('parca', 'iscilik')),
  aciklama text not null,
  adet numeric not null check (adet > 0),
  birim_fiyat bigint not null check (birim_fiyat >= 0),
  kdv_orani int not null default 20 check (kdv_orani between 0 and 100),
  onayli boolean not null default true,
  kaynak text check (kaynak in ('stok', 'disaridan')),
  stok_karti_id uuid,
  olusturma timestamptz not null default now(),
  guncelleme timestamptz not null default now()
);
create index if not exists kalemler_is_emri on is_emri_kalemleri (is_emri_id);

-- Maliyet ayrı tabloda: RLS satır bazlı, sütun gizleyemez
create table if not exists kalem_maliyetleri (
  kalem_id uuid primary key references is_emri_kalemleri on delete cascade,
  dukkan_id uuid not null references dukkanlar on delete cascade,
  alis_fiyati bigint check (alis_fiyati >= 0),
  parcaci_id uuid
);

create table if not exists teklifler (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  is_emri_id uuid not null references is_emirleri on delete cascade,
  kalem_idler uuid[] not null default '{}',
  durum text not null default 'bekliyor' check (durum in ('bekliyor', 'onaylandi', 'reddedildi')),
  gonderim timestamptz not null default now(),
  karar_tarihi timestamptz,
  karar_yolu text check (karar_yolu in ('usta', 'musteri_link', 'musteri_uygulama'))
);

create table if not exists onay_kayitlari (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  teklif_id uuid not null references teklifler on delete cascade,
  is_emri_id uuid not null references is_emirleri on delete cascade,
  karar_yolu text not null check (karar_yolu in ('usta', 'musteri_link', 'musteri_uygulama')),
  karar text not null check (karar in ('onaylandi', 'reddedildi')),
  karar_tarihi timestamptz not null default now(),
  kullanici_bilgisi text not null default '',
  onay_metni text not null
);

create table if not exists is_emri_durum_gecmisi (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  is_emri_id uuid not null references is_emirleri on delete cascade,
  durum text not null check (durum in ('kabul', 'serviste', 'onay_bekliyor', 'hazir', 'teslim')),
  degisim timestamptz not null default now()
);

create table if not exists takip_linkleri (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  token text not null unique,
  is_emri_id uuid not null references is_emirleri on delete cascade,
  son_kullanma timestamptz,
  iptal timestamptz,
  olusturma timestamptz not null default now()
);

-- =====================================================================
-- Defter: cari, stok, parçacı, kasa, gün sonu, mesaj şablonları
-- =====================================================================
create table if not exists cari_hareketler (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  musteri_id uuid not null references musteriler on delete restrict,
  is_emri_id uuid references is_emirleri on delete set null,
  tur text not null check (tur in ('borc', 'odeme')),
  tutar bigint not null check (tutar > 0),
  yontem text check (yontem in ('nakit', 'kart', 'havale')),
  tarih timestamptz not null default now(),
  not_metni text,
  olusturma timestamptz not null default now()
);
create index if not exists cari_musteri on cari_hareketler (musteri_id);

create table if not exists stok_kartlari (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  ad text not null,
  parca_kodu text,
  marka text not null default '',
  birim text not null default 'adet' check (birim in ('adet', 'litre', 'takim', 'metre')),
  satis_fiyati bigint not null default 0 check (satis_fiyati >= 0),
  min_miktar numeric not null default 0,
  aktif boolean not null default true,
  olusturma timestamptz not null default now(),
  guncelleme timestamptz not null default now()
);

create table if not exists stok_maliyetleri (
  stok_karti_id uuid primary key references stok_kartlari on delete cascade,
  dukkan_id uuid not null references dukkanlar on delete cascade,
  alis_fiyati bigint not null default 0 check (alis_fiyati >= 0)
);

create table if not exists parcacilar (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  ad text not null,
  telefon text not null default '',
  not_metni text not null default '',
  olusturma timestamptz not null default now()
);

-- Hareketler silinmez; düzeltme ters hareketle (mevcut kural)
create table if not exists stok_hareketleri (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  stok_karti_id uuid not null references stok_kartlari on delete restrict,
  degisim numeric not null,
  neden text not null check (neden in ('alis', 'is_emri', 'iade', 'duzeltme')),
  is_emri_id uuid references is_emirleri on delete set null,
  kalem_id uuid references is_emri_kalemleri on delete set null,
  birim_maliyet bigint not null default 0 check (birim_maliyet >= 0),
  parcaci_id uuid references parcacilar on delete set null,
  tarih timestamptz not null default now(),
  not_metni text
);

create table if not exists parcaci_hareketleri (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  parcaci_id uuid not null references parcacilar on delete restrict,
  tur text not null check (tur in ('borc', 'odeme')),
  tutar bigint not null check (tutar > 0),
  yontem text check (yontem in ('nakit', 'kart', 'havale')),
  tarih timestamptz not null default now(),
  not_metni text,
  stok_hareketi_id uuid references stok_hareketleri on delete set null,
  kalem_id uuid references is_emri_kalemleri on delete set null
);

create table if not exists kasa_hareketleri (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  yon text not null check (yon in ('giris', 'cikis')),
  tutar bigint not null check (tutar > 0),
  yontem text not null check (yontem in ('nakit', 'kart', 'havale')),
  kategori text not null check (kategori in ('tahsilat', 'parca_alis', 'parcaci_odeme', 'kira', 'fatura', 'personel', 'yemek_cay', 'diger')),
  aciklama text not null default '',
  tarih timestamptz not null default now(),
  cari_hareket_id uuid references cari_hareketler on delete cascade,
  parcaci_hareketi_id uuid references parcaci_hareketleri on delete cascade,
  is_emri_id uuid references is_emirleri on delete set null,
  kalem_id uuid references is_emri_kalemleri on delete set null,
  stok_hareketi_id uuid references stok_hareketleri on delete set null
);

create table if not exists gun_sonlari (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  gun date not null,
  beklenen_nakit bigint not null,
  sayilan_nakit bigint not null,
  fark bigint not null,
  not_metni text not null default '',
  kapanis timestamptz not null default now(),
  unique (dukkan_id, gun)
);
alter table gun_sonlari add column if not exists kapatan uuid references auth.users on delete set null;

-- Gün yeniden kapatılınca önceki kapanış buraya kopyalanır (iz). Yalnız gun_sonu_kapat yazar.
create table if not exists gun_sonu_gecmisi (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  gun date not null,
  beklenen_nakit bigint not null,
  sayilan_nakit bigint not null,
  fark bigint not null,
  not_metni text not null default '',
  kapanis timestamptz not null,
  kapatan uuid references auth.users on delete set null,
  kayit timestamptz not null default now()
);
create index if not exists gun_sonu_gecmisi_gun on gun_sonu_gecmisi (dukkan_id, gun);

-- Çalışan adı (Plan 3): sahip davet ederken yazar; çalışanlar ekranında görünür
alter table dukkan_uyeleri add column if not exists ad text;

-- Çalışan davetleri (Plan 3). Kodun kendisi saklanmaz, yalnız özeti. Yalnız security definer fonksiyonlar erişir.
create table if not exists calisan_davetleri (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  ad text not null check (length(trim(ad)) > 0),
  eposta text not null,
  kasa_gorur boolean not null default false,
  kod_ozeti text not null,
  son_kullanma timestamptz not null default now() + interval '7 days',
  kullanildi timestamptz,
  olusturan uuid references auth.users on delete set null,
  olusturma timestamptz not null default now()
);
create index if not exists calisan_davetleri_eposta on calisan_davetleri (eposta);
create index if not exists calisan_davetleri_dukkan on calisan_davetleri (dukkan_id);

create table if not exists mesaj_sablonlari (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  anahtar text not null,
  baslik text not null,
  govde text not null,
  unique (dukkan_id, anahtar)
);

create table if not exists mesaj_kayitlari (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  musteri_id uuid not null references musteriler on delete cascade,
  is_emri_id uuid references is_emirleri on delete set null,
  sablon_anahtari text not null,
  metin text not null,
  olusturma timestamptz not null default now()
);

-- =====================================================================
-- Talepler (müşterinin arıza bildirimi / genel sorusu), cevaplar, mesajlar, medya
-- =====================================================================
create table if not exists talepler (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  musteri_id uuid not null references musteriler on delete cascade,
  arac_id uuid references araclar on delete set null,
  tur text not null check (tur in ('ariza', 'genel_soru')),
  aciklama text not null check (length(trim(aciklama)) > 0),
  durum text not null default 'yeni' check (durum in ('yeni', 'cevaplandi', 'randevu_alindi', 'kapandi', 'is_emrine_dondu', 'iptal')),
  is_emri_id uuid references is_emirleri on delete set null,
  olusturma timestamptz not null default now(),
  guncelleme timestamptz not null default now(),
  check (tur = 'genel_soru' or arac_id is not null)
);
-- Plan 4: talebi kim kaydetti (müşteri uygulaması ya da usta telefonla), okunmamış mesaj işaretleri
alter table talepler add column if not exists kaynak text not null default 'musteri' check (kaynak in ('musteri', 'dukkan'));
alter table talepler add column if not exists dukkan_okuma timestamptz;
alter table talepler add column if not exists musteri_okuma timestamptz;
create index if not exists talepler_dukkan_durum on talepler (dukkan_id, durum);
create index if not exists talepler_dukkan_guncelleme on talepler (dukkan_id, guncelleme desc, id desc);
create index if not exists talepler_musteri on talepler (musteri_id);

create table if not exists talep_cevaplari (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  talep_id uuid not null references talepler on delete cascade,
  tur text not null check (tur in ('net', 'yaklasik', 'randevu')),
  tutar bigint check (tutar > 0),
  alt_tutar bigint check (alt_tutar > 0),
  ust_tutar bigint check (ust_tutar > 0),
  not_metni text,
  onerilen_gun date,
  onerilen_aralik text check (onerilen_aralik in ('sabah', 'ogle')),
  cevaplayan uuid references auth.users on delete set null,
  olusturma timestamptz not null default now(),
  kabul_tarihi timestamptz,
  kabul_metni text,
  check (
    (tur = 'net' and tutar is not null and alt_tutar is null and ust_tutar is null) or
    (tur = 'yaklasik' and tutar is null and alt_tutar is not null and ust_tutar is not null and alt_tutar < ust_tutar) or
    (tur = 'randevu' and tutar is null and alt_tutar is null and ust_tutar is null)
  )
);
create index if not exists cevaplar_talep on talep_cevaplari (talep_id);

create table if not exists talep_mesajlari (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  talep_id uuid not null references talepler on delete cascade,
  gonderen_tur text not null check (gonderen_tur in ('musteri', 'dukkan')),
  gonderen uuid references auth.users on delete set null,
  metin text not null check (length(trim(metin)) > 0),
  olusturma timestamptz not null default now()
);
create index if not exists mesajlar_talep on talep_mesajlari (talep_id);

create table if not exists talep_medyalari (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  talep_id uuid not null references talepler on delete cascade,
  tur text not null check (tur in ('foto', 'video')),
  yol text not null, -- Storage: <dukkan_id>/<talep_id>/<dosya>
  olusturma timestamptz not null default now()
);

-- =====================================================================
-- Randevular (gün + sabah/öğle aralığı; dakika takvimi yok)
-- =====================================================================
create table if not exists randevular (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  musteri_id uuid not null references musteriler on delete cascade,
  arac_id uuid not null references araclar on delete cascade,
  talep_id uuid references talepler on delete set null,
  gun date not null,
  aralik text not null check (aralik in ('sabah', 'ogle')),
  durum text not null default 'istendi' check (durum in ('istendi', 'onaylandi', 'baska_zaman_onerildi', 'geldi', 'gelmedi', 'iptal')),
  onerilen_gun date,
  onerilen_aralik text check (onerilen_aralik in ('sabah', 'ogle')),
  not_metni text,
  is_emri_id uuid references is_emirleri on delete set null,
  olusturma timestamptz not null default now(),
  guncelleme timestamptz not null default now()
);
create index if not exists randevular_gun on randevular (dukkan_id, gun, aralik, durum);
create index if not exists randevular_musteri on randevular (musteri_id);

-- =====================================================================
-- Acil çağrılar, kampanyalar, bildirimler
-- =====================================================================
create table if not exists acil_cagrilar (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  musteri_id uuid not null references musteriler on delete cascade,
  arac_id uuid references araclar on delete set null,
  enlem numeric check (enlem between -90 and 90),
  boylam numeric check (boylam between -180 and 180),
  not_metni text,
  durum text not null default 'acik' check (durum in ('acik', 'ilgileniliyor', 'kapandi')),
  ilgilenen uuid references auth.users on delete set null,
  olusturma timestamptz not null default now(),
  guncelleme timestamptz not null default now()
);
create index if not exists acil_dukkan_durum on acil_cagrilar (dukkan_id, durum);

create table if not exists kampanyalar (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid not null references dukkanlar on delete cascade,
  baslik text not null check (length(trim(baslik)) > 0),
  metin text not null check (length(trim(metin)) > 0),
  gorsel_yolu text,
  gonderen uuid references auth.users on delete set null,
  gonderim timestamptz not null default now(),
  hedef_sayisi int not null default 0
);
create index if not exists kampanyalar_dukkan on kampanyalar (dukkan_id, gonderim);

create table if not exists bildirim_cihazlari (
  id uuid primary key default gen_random_uuid(),
  kullanici_id uuid not null references auth.users on delete cascade,
  token text not null unique,
  platform text not null check (platform in ('android', 'ios', 'web')),
  son_gorulme timestamptz not null default now()
);

create table if not exists bildirim_kayitlari (
  id uuid primary key default gen_random_uuid(),
  dukkan_id uuid references dukkanlar on delete cascade,
  kullanici_id uuid not null references auth.users on delete cascade,
  tur text not null,
  baslik text not null,
  metin text not null,
  ilgili_id uuid,
  olusturma timestamptz not null default now(),
  okundu timestamptz
);
create index if not exists bildirimler_kullanici on bildirim_kayitlari (kullanici_id, olusturma desc);

create table if not exists platform_ayarlari (
  id int primary key default 1 check (id = 1),
  aylik_kampanya_siniri int not null default 1 check (aylik_kampanya_siniri >= 0)
);
insert into platform_ayarlari (id) values (1) on conflict do nothing;
alter table takip_linkleri drop constraint if exists takip_token_uzunlugu;
alter table takip_linkleri add constraint takip_token_uzunlugu check (length(token) >= 40);
