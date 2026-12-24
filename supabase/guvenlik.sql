-- Usta Defteri: yetki yardımcı fonksiyonları, RLS politikaları, izinler, realtime yayını.

-- =====================================================================
-- Yetki yardımcıları (security definer: RLS içinde özyineleme olmadan çağrılır)
-- =====================================================================
create or replace function uye_oldugum_dukkanlar() returns setof uuid
  language sql stable security definer set search_path = public as $$
  select dukkan_id from dukkan_uyeleri where kullanici_id = auth.uid() and aktif
$$;

create or replace function dukkan_uyesi_mi(p_dukkan uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from dukkan_uyeleri where dukkan_id = p_dukkan and kullanici_id = auth.uid() and aktif)
$$;

create or replace function dukkan_sahibi_mi(p_dukkan uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from dukkan_uyeleri
                 where dukkan_id = p_dukkan and kullanici_id = auth.uid() and aktif and rol = 'sahip')
$$;

create or replace function kasa_gorebilir_mi(p_dukkan uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from dukkan_uyeleri
                 where dukkan_id = p_dukkan and kullanici_id = auth.uid() and aktif
                   and (rol = 'sahip' or kasa_gorur))
$$;

create or replace function dukkan_aktif_mi(p_dukkan uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select abonelik_durumu = 'aktif' and (deneme_bitis is null or deneme_bitis > now()) from dukkanlar where id = p_dukkan), false)
$$;

create or replace function platform_yoneticisi_mi() returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_yoneticileri where kullanici_id = auth.uid())
$$;

-- =====================================================================
-- RLS: dükkânlar ve üyelik
-- =====================================================================
alter table dukkanlar enable row level security;
alter table dukkan_ayarlari enable row level security;
alter table dukkan_uyeleri enable row level security;
alter table platform_yoneticileri enable row level security;

drop policy if exists dukkanlar_okuma on dukkanlar;
create policy dukkanlar_okuma on dukkanlar for select to authenticated
  using (id in (select uye_oldugum_dukkanlar()) or platform_yoneticisi_mi());
drop policy if exists dukkanlar_sahip_gunceller on dukkanlar;
create policy dukkanlar_sahip_gunceller on dukkanlar for update to authenticated
  using (dukkan_sahibi_mi(id)) with check (dukkan_sahibi_mi(id));
drop policy if exists dukkanlar_platform on dukkanlar;
create policy dukkanlar_platform on dukkanlar for all to authenticated
  using (platform_yoneticisi_mi()) with check (platform_yoneticisi_mi());

drop policy if exists ayar_okuma on dukkan_ayarlari;
create policy ayar_okuma on dukkan_ayarlari for select to authenticated
  using (dukkan_uyesi_mi(dukkan_id));
drop policy if exists ayar_sahip on dukkan_ayarlari;
create policy ayar_sahip on dukkan_ayarlari for update to authenticated
  using (dukkan_sahibi_mi(dukkan_id)) with check (dukkan_sahibi_mi(dukkan_id));

drop policy if exists uyeler_okuma on dukkan_uyeleri;
create policy uyeler_okuma on dukkan_uyeleri for select to authenticated
  using (dukkan_id in (select uye_oldugum_dukkanlar()));
drop policy if exists uyeler_ekle on dukkan_uyeleri;
create policy uyeler_ekle on dukkan_uyeleri for insert to authenticated
  with check (dukkan_sahibi_mi(dukkan_id));
drop policy if exists uyeler_guncelle on dukkan_uyeleri;
create policy uyeler_guncelle on dukkan_uyeleri for update to authenticated
  using (dukkan_sahibi_mi(dukkan_id) and kullanici_id <> auth.uid())
  with check (dukkan_sahibi_mi(dukkan_id));
drop policy if exists uyeler_sil on dukkan_uyeleri;
create policy uyeler_sil on dukkan_uyeleri for delete to authenticated
  using (dukkan_sahibi_mi(dukkan_id) and kullanici_id <> auth.uid());

drop policy if exists platform_kendini_gorur on platform_yoneticileri;
create policy platform_kendini_gorur on platform_yoneticileri for select to authenticated
  using (kullanici_id = auth.uid());

-- =====================================================================
-- Müşteri tarafı yardımcıları
-- =====================================================================
create or replace function benim_musteri_kayitlarim() returns setof uuid
  language sql stable security definer set search_path = public as $$
  select id from musteriler where hesap_id = auth.uid() and kayit_durumu = 'aktif'
$$;

create or replace function arac_benim_mi(p_arac uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from arac_sahiplikleri s
                 where s.arac_id = p_arac and s.musteri_id in (select benim_musteri_kayitlarim()))
$$;

-- Bağlı müşteri, kaydının bulunduğu dükkânı görür
drop policy if exists dukkanlar_musteri on dukkanlar;
create policy dukkanlar_musteri on dukkanlar for select to authenticated
  using (id in (select dukkan_id from musteriler where id in (select benim_musteri_kayitlarim())));

-- =====================================================================
-- RLS: müşteriler, araçlar, sahiplik dönemleri
-- =====================================================================
alter table musteriler enable row level security;
alter table araclar enable row level security;
alter table arac_sahiplikleri enable row level security;

drop policy if exists musteriler_uye on musteriler;
create policy musteriler_uye on musteriler for select to authenticated using (dukkan_uyesi_mi(dukkan_id));
drop policy if exists musteriler_uye_ekle on musteriler;
create policy musteriler_uye_ekle on musteriler for insert to authenticated with check (dukkan_uyesi_mi(dukkan_id));
drop policy if exists musteriler_uye_guncelle on musteriler;
create policy musteriler_uye_guncelle on musteriler for update to authenticated
  using (dukkan_uyesi_mi(dukkan_id)) with check (dukkan_uyesi_mi(dukkan_id));
drop policy if exists musteriler_sahip_sil on musteriler;
create policy musteriler_sahip_sil on musteriler for delete to authenticated using (dukkan_sahibi_mi(dukkan_id));
drop policy if exists musteriler_kendisi on musteriler;
create policy musteriler_kendisi on musteriler for select to authenticated using (id in (select benim_musteri_kayitlarim()));

drop policy if exists araclar_uye on araclar;
create policy araclar_uye on araclar for select to authenticated using (dukkan_uyesi_mi(dukkan_id));
drop policy if exists araclar_uye_ekle on araclar;
create policy araclar_uye_ekle on araclar for insert to authenticated with check (dukkan_uyesi_mi(dukkan_id));
drop policy if exists araclar_uye_guncelle on araclar;
create policy araclar_uye_guncelle on araclar for update to authenticated
  using (dukkan_uyesi_mi(dukkan_id)) with check (dukkan_uyesi_mi(dukkan_id));
drop policy if exists araclar_sahip_sil on araclar;
create policy araclar_sahip_sil on araclar for delete to authenticated using (dukkan_sahibi_mi(dukkan_id));
drop policy if exists araclar_musteri on araclar;
create policy araclar_musteri on araclar for select to authenticated using (arac_benim_mi(id));

drop policy if exists sahiplik_uye on arac_sahiplikleri;
create policy sahiplik_uye on arac_sahiplikleri for all to authenticated
  using (dukkan_uyesi_mi(dukkan_id)) with check (dukkan_uyesi_mi(dukkan_id));
drop policy if exists sahiplik_musteri on arac_sahiplikleri;
create policy sahiplik_musteri on arac_sahiplikleri for select to authenticated
  using (musteri_id in (select benim_musteri_kayitlarim()));

-- Onay bekleyen (kendi kendine kayıt) kayıtlarım
create or replace function bekleyen_kayitlarim() returns setof uuid
  language sql stable security definer set search_path = public as $$
  select id from musteriler where hesap_id = auth.uid() and kayit_durumu = 'onay_bekliyor'
$$;

alter table davetler enable row level security;
drop policy if exists davetler_uye on davetler;
create policy davetler_uye on davetler for select to authenticated using (dukkan_uyesi_mi(dukkan_id));

-- =====================================================================
-- RLS: defter
-- =====================================================================
create or replace function benim_is_emirlerim() returns setof uuid
  language sql stable security definer set search_path = public as $$
  select id from is_emirleri where musteri_id in (select benim_musteri_kayitlarim())
$$;

-- Üyelerin tam yönettiği tablolar
do $$ declare t text; begin
  foreach t in array array['is_emirleri','is_emri_kalemleri','teklifler','onay_kayitlari','is_emri_durum_gecmisi',
                           'takip_linkleri','stok_kartlari','parcacilar','mesaj_sablonlari','mesaj_kayitlari'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_uye', t);
    execute format('create policy %I on %I for all to authenticated using (dukkan_uyesi_mi(dukkan_id)) with check (dukkan_uyesi_mi(dukkan_id))', t || '_uye', t);
  end loop;
end $$;

-- Yalnız sahip ya da kasa yetkilisinin gördüğü tablolar (maliyet ve para)
do $$ declare t text; begin
  foreach t in array array['kalem_maliyetleri','stok_maliyetleri','stok_hareketleri','parcaci_hareketleri','kasa_hareketleri','gun_sonlari'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_kasa', t);
    execute format('create policy %I on %I for all to authenticated using (kasa_gorebilir_mi(dukkan_id)) with check (kasa_gorebilir_mi(dukkan_id))', t || '_kasa', t);
  end loop;
end $$;

-- Gün sonu geçmişi (Plan 3): kasa yetkilisi okur; yazma yalnız gun_sonu_kapat (security definer) ile
alter table gun_sonu_gecmisi enable row level security;
drop policy if exists gun_sonu_gecmisi_kasa_okur on gun_sonu_gecmisi;
create policy gun_sonu_gecmisi_kasa_okur on gun_sonu_gecmisi for select to authenticated using (kasa_gorebilir_mi(dukkan_id));

-- Çalışan davetleri (Plan 3): doğrudan erişim yok (politika yok); yalnız panel.sql fonksiyonları
alter table calisan_davetleri enable row level security;
revoke all on calisan_davetleri from anon, authenticated;

-- Cari: üyeler görür ve ekler (tahsilat); düzeltme/silme kasa yetkisinde
alter table cari_hareketler enable row level security;
drop policy if exists cari_uye_okur on cari_hareketler;
create policy cari_uye_okur on cari_hareketler for select to authenticated using (dukkan_uyesi_mi(dukkan_id));
drop policy if exists cari_uye_ekler on cari_hareketler;
create policy cari_uye_ekler on cari_hareketler for insert to authenticated with check (dukkan_uyesi_mi(dukkan_id));
drop policy if exists cari_kasa_gunceller on cari_hareketler;
create policy cari_kasa_gunceller on cari_hareketler for update to authenticated
  using (kasa_gorebilir_mi(dukkan_id)) with check (kasa_gorebilir_mi(dukkan_id));
drop policy if exists cari_kasa_siler on cari_hareketler;
create policy cari_kasa_siler on cari_hareketler for delete to authenticated using (kasa_gorebilir_mi(dukkan_id));

-- Müşteri: yalnız kendi iş emirleri ve bunlara bağlı kayıtlar (okuma)
drop policy if exists is_emirleri_musteri on is_emirleri;
create policy is_emirleri_musteri on is_emirleri for select to authenticated using (musteri_id in (select benim_musteri_kayitlarim()));
do $$ declare t text; begin
  foreach t in array array['is_emri_kalemleri','teklifler','onay_kayitlari','is_emri_durum_gecmisi'] loop
    execute format('drop policy if exists %I on %I', t || '_musteri', t);
    execute format('create policy %I on %I for select to authenticated using (is_emri_id in (select benim_is_emirlerim()))', t || '_musteri', t);
  end loop;
end $$;
drop policy if exists cari_musteri on cari_hareketler;
create policy cari_musteri on cari_hareketler for select to authenticated using (musteri_id in (select benim_musteri_kayitlarim()));

-- =====================================================================
-- RLS: talepler (yalnız okuma; yazmalar islemler.sql fonksiyonlarıyla)
-- =====================================================================
create or replace function benim_taleplerim() returns setof uuid
  language sql stable security definer set search_path = public as $$
  select id from talepler
   where musteri_id in (select benim_musteri_kayitlarim()) or musteri_id in (select bekleyen_kayitlarim())
$$;

alter table talepler enable row level security;
drop policy if exists talepler_uye on talepler;
create policy talepler_uye on talepler for select to authenticated using (dukkan_uyesi_mi(dukkan_id));
drop policy if exists talepler_musteri on talepler;
create policy talepler_musteri on talepler for select to authenticated using (id in (select benim_taleplerim()));

do $$ declare t text; begin
  foreach t in array array['talep_cevaplari','talep_mesajlari','talep_medyalari'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_uye', t);
    execute format('create policy %I on %I for select to authenticated using (dukkan_uyesi_mi(dukkan_id))', t || '_uye', t);
    execute format('drop policy if exists %I on %I', t || '_musteri', t);
    execute format('create policy %I on %I for select to authenticated using (talep_id in (select benim_taleplerim()))', t || '_musteri', t);
  end loop;
end $$;

-- =====================================================================
-- RLS: randevular (yalnız okuma)
-- =====================================================================
alter table randevular enable row level security;
drop policy if exists randevular_uye on randevular;
create policy randevular_uye on randevular for select to authenticated using (dukkan_uyesi_mi(dukkan_id));
drop policy if exists randevular_musteri on randevular;
create policy randevular_musteri on randevular for select to authenticated
  using (musteri_id in (select benim_musteri_kayitlarim()) or musteri_id in (select bekleyen_kayitlarim()));

-- =====================================================================
-- RLS: acil çağrı, kampanya, bildirim (yalnız okuma; yazmalar fonksiyonlarla)
-- =====================================================================
alter table acil_cagrilar enable row level security;
drop policy if exists acil_uye on acil_cagrilar;
create policy acil_uye on acil_cagrilar for select to authenticated using (dukkan_uyesi_mi(dukkan_id));
drop policy if exists acil_musteri on acil_cagrilar;
create policy acil_musteri on acil_cagrilar for select to authenticated using (musteri_id in (select benim_musteri_kayitlarim()));

alter table kampanyalar enable row level security;
drop policy if exists kampanya_uye on kampanyalar;
create policy kampanya_uye on kampanyalar for select to authenticated using (dukkan_uyesi_mi(dukkan_id));
drop policy if exists kampanya_musteri on kampanyalar;
create policy kampanya_musteri on kampanyalar for select to authenticated
  using (dukkan_id in (select dukkan_id from musteriler where id in (select benim_musteri_kayitlarim())));

alter table bildirim_cihazlari enable row level security;
drop policy if exists cihaz_kendi on bildirim_cihazlari;
create policy cihaz_kendi on bildirim_cihazlari for select to authenticated using (kullanici_id = auth.uid());

alter table bildirim_kayitlari enable row level security;
drop policy if exists bildirim_kendi on bildirim_kayitlari;
create policy bildirim_kendi on bildirim_kayitlari for select to authenticated using (kullanici_id = auth.uid());
drop policy if exists bildirim_okundu on bildirim_kayitlari;
create policy bildirim_okundu on bildirim_kayitlari for update to authenticated
  using (kullanici_id = auth.uid()) with check (kullanici_id = auth.uid());

alter table platform_ayarlari enable row level security;
drop policy if exists platform_ayar on platform_ayarlari;
create policy platform_ayar on platform_ayarlari for all to authenticated
  using (platform_yoneticisi_mi()) with check (platform_yoneticisi_mi());

-- =====================================================================
-- Pasif abonelik: dükkân üyeleri yazamaz (salt okunur), müşteri işlemleri çalışır.
-- Tetikleyici hem doğrudan yazmaları hem SECURITY DEFINER fonksiyonları yakalar (auth.uid() çağırandır).
-- =====================================================================
create or replace function abonelik_yazma_denetimi() returns trigger
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid := case when tg_op = 'DELETE' then old.dukkan_id else new.dukkan_id end;
begin
  if auth.uid() is not null and not dukkan_aktif_mi(v_dukkan) and dukkan_uyesi_mi(v_dukkan) then
    raise exception 'abonelik_pasif';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

do $$ declare t text; begin
  for t in select c.table_name from information_schema.columns c
            join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name
           where c.table_schema = 'public' and c.column_name = 'dukkan_id' and tb.table_type = 'BASE TABLE' loop
    execute format('drop trigger if exists abonelik_yazma_denetimi on %I', t);
    execute format('create trigger abonelik_yazma_denetimi before insert or update or delete on %I for each row execute function abonelik_yazma_denetimi()', t);
  end loop;
end $$;

-- =====================================================================
-- Kayıt dükkân değiştiremez (Codex incelemesi 17.12.2026): iki dükkâna üye bir kullanıcı UPDATE politikasıyla
-- bir kaydın dukkan_id'sini öbür dükkânına çeviremesin; yoksa ona bağlı eski kayıtlar yeni dükkâna sızar.
-- Kimseye ayrıcalık yok (service_role ve SQL Editor dahil); taşıma gerekirse bilinçli olarak tetikleyici kapatılır.
-- dukkan_id'si olan bütün tablolara bağlanır; sonradan tablo ekleyen dosya (bakim.sql) kendi tablolarına bağlar.
-- Tetikleyici adı "a_" ile başlar: aynı anda çalışan tetikleyiciler ada göre sıralanır, bu en önce çalışıp açık hata kodunu verir
-- (yoksa ayni_dukkan_denetimi "dukkan_uyusmazligi" ile önce yakalar, bağlı alanı boş kayıtta hiç yakalamaz).
-- =====================================================================
create or replace function dukkan_degismez() returns trigger
  language plpgsql set search_path = public as $$
begin
  if new.dukkan_id is distinct from old.dukkan_id then
    raise exception 'dukkan_degistirilemez';
  end if;
  return new;
end $$;
revoke execute on function dukkan_degismez() from public, anon, authenticated;

do $$ declare t text; begin
  for t in select c.table_name from information_schema.columns c
            join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name
           where c.table_schema = 'public' and c.column_name = 'dukkan_id' and tb.table_type = 'BASE TABLE' loop
    execute format('drop trigger if exists a_dukkan_degismez on %I', t);
    execute format('create trigger a_dukkan_degismez before update on %I for each row execute function dukkan_degismez()', t);
  end loop;
end $$;

-- =====================================================================
-- Realtime yayını (tekrar çalışınca hata vermez)
-- =====================================================================
do $$ declare t text; begin
  foreach t in array array['is_emirleri','is_emri_durum_gecmisi','teklifler','talepler','talep_cevaplari',
                           'talep_mesajlari','randevular','acil_cagrilar','bildirim_kayitlari'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- =====================================================================
-- Bütünlük kuralları (Codex incelemesi, Plan 1 sonu)
-- =====================================================================
-- 1) Bağlı kayıt aynı dükkândan olmalı. Argümanlar: (sütun, tablo) çiftleri.
create or replace function ayni_dukkan_denetimi() returns trigger
  language plpgsql security definer set search_path = public as $$
declare i int := 0; v_kol text; v_tablo text; v_deger text; v_var boolean;
begin
  while i < tg_nargs loop
    v_kol := tg_argv[i]; v_tablo := tg_argv[i + 1]; i := i + 2;
    v_deger := to_jsonb(new) ->> v_kol;
    if v_deger is not null then
      execute format('select exists (select 1 from %I where id = $1::uuid and dukkan_id = $2)', v_tablo)
        into v_var using v_deger, new.dukkan_id;
      if not v_var then raise exception 'dukkan_uyusmazligi: %.%', tg_table_name, v_kol; end if;
    end if;
  end loop;
  return new;
end $$;

do $$ declare r record; begin
  for r in select * from (values
    ('araclar', array['guncel_sahip_id','musteriler']),
    ('arac_sahiplikleri', array['arac_id','araclar','musteri_id','musteriler']),
    ('davetler', array['musteri_id','musteriler']),
    ('is_emirleri', array['arac_id','araclar','musteri_id','musteriler']),
    ('is_emri_kalemleri', array['is_emri_id','is_emirleri','stok_karti_id','stok_kartlari']),
    ('kalem_maliyetleri', array['kalem_id','is_emri_kalemleri','parcaci_id','parcacilar']),
    ('teklifler', array['is_emri_id','is_emirleri']),
    ('onay_kayitlari', array['is_emri_id','is_emirleri','teklif_id','teklifler']),
    ('is_emri_durum_gecmisi', array['is_emri_id','is_emirleri']),
    ('takip_linkleri', array['is_emri_id','is_emirleri']),
    ('cari_hareketler', array['musteri_id','musteriler','is_emri_id','is_emirleri']),
    ('stok_maliyetleri', array['stok_karti_id','stok_kartlari']),
    ('stok_hareketleri', array['stok_karti_id','stok_kartlari','is_emri_id','is_emirleri','kalem_id','is_emri_kalemleri','parcaci_id','parcacilar']),
    ('parcaci_hareketleri', array['parcaci_id','parcacilar','stok_hareketi_id','stok_hareketleri','kalem_id','is_emri_kalemleri']),
    ('kasa_hareketleri', array['cari_hareket_id','cari_hareketler','parcaci_hareketi_id','parcaci_hareketleri','is_emri_id','is_emirleri','kalem_id','is_emri_kalemleri','stok_hareketi_id','stok_hareketleri']),
    ('mesaj_kayitlari', array['musteri_id','musteriler','is_emri_id','is_emirleri']),
    ('talepler', array['musteri_id','musteriler','arac_id','araclar','is_emri_id','is_emirleri']),
    ('talep_cevaplari', array['talep_id','talepler']),
    ('talep_mesajlari', array['talep_id','talepler']),
    ('talep_medyalari', array['talep_id','talepler']),
    ('randevular', array['musteri_id','musteriler','arac_id','araclar','talep_id','talepler','is_emri_id','is_emirleri']),
    ('acil_cagrilar', array['musteri_id','musteriler','arac_id','araclar'])
  ) as x(tablo, ciftler) loop
    execute format('drop trigger if exists ayni_dukkan_denetimi on %I', r.tablo);
    execute format('create trigger ayni_dukkan_denetimi before insert or update on %I for each row execute function ayni_dukkan_denetimi(%s)',
                   r.tablo, (select string_agg(quote_literal(c), ', ') from unnest(r.ciftler) c));
  end loop;
end $$;

-- 2) Teklif kalemleri teklifin iş emrine ait olmalı
create or replace function teklif_kalem_denetimi() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from unnest(new.kalem_idler) k
              where not exists (select 1 from is_emri_kalemleri where id = k and is_emri_id = new.is_emri_id)) then
    raise exception 'teklif_kalemi_uyusmuyor';
  end if;
  return new;
end $$;
drop trigger if exists teklif_kalem_denetimi on teklifler;
create trigger teklif_kalem_denetimi before insert or update on teklifler for each row execute function teklif_kalem_denetimi();

-- 3) Teslim edilmiş iş emri ve kalemleri kilitli (istemciden doğrudan yazmada)
create or replace function teslim_kilidi() returns trigger
  language plpgsql set search_path = public as $$ -- invoker: current_user istemci mi (authenticated) yoksa güvenilir fonksiyon mu ayırt edilir
begin
  if current_user = 'authenticated' then
    -- Kalem başka iş emrine taşınamaz (teslim edilmiş emrin kalemi açık emre kaçırılamaz)
    if tg_op = 'UPDATE' and new.is_emri_id is distinct from old.is_emri_id then raise exception 'dogrudan_degisiklik_yok'; end if;
    -- Hem eski hem yeni iş emri denetlenir
    if exists (select 1 from is_emirleri
                where durum = 'teslim'
                  and id in (case when tg_op = 'INSERT' then null else old.is_emri_id end,
                             case when tg_op = 'DELETE' then null else new.is_emri_id end)) then
      raise exception 'is_emri_kilitli';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists teslim_kilidi on is_emri_kalemleri;
create trigger teslim_kilidi before insert or update or delete on is_emri_kalemleri for each row execute function teslim_kilidi();

create or replace function is_emri_teslim_kilidi() returns trigger
  language plpgsql set search_path = public as $$ -- invoker: current_user istemci mi (authenticated) yoksa güvenilir fonksiyon mu ayırt edilir
begin
  if current_user = 'authenticated' and old.durum = 'teslim' then raise exception 'is_emri_kilitli'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists is_emri_teslim_kilidi on is_emirleri;
create trigger is_emri_teslim_kilidi before update or delete on is_emirleri for each row execute function is_emri_teslim_kilidi();

-- 3b) İş emrinin durumu, numarası, müşterisi, aracı ve tarihleri yalnız güvenli fonksiyonlarla değişir
-- (teslim: borç + durum geçmişi + takip süresi tek işlemde; doğrudan yazım bunları atlardı).
-- Fonksiyonlar security definer olduğu için current_user sahiptir, etkilenmez.
create or replace function is_emri_korunan_alanlar() returns trigger
  language plpgsql set search_path = public as $$ -- invoker: current_user istemci mi (authenticated) yoksa güvenilir fonksiyon mu ayırt edilir
begin
  if current_user = 'authenticated' and (
       new.durum is distinct from old.durum or new.no is distinct from old.no or
       new.musteri_id is distinct from old.musteri_id or new.arac_id is distinct from old.arac_id or
       new.hazir_tarihi is distinct from old.hazir_tarihi or new.teslim_tarihi is distinct from old.teslim_tarihi) then
    raise exception 'dogrudan_degisiklik_yok';
  end if;
  return new;
end $$;
drop trigger if exists is_emri_korunan_alanlar on is_emirleri;
create trigger is_emri_korunan_alanlar before update on is_emirleri for each row execute function is_emri_korunan_alanlar();

-- 4) Onay kanıtı değişmez: üyeler yalnız okur ve ekler
drop policy if exists onay_kayitlari_uye on onay_kayitlari;
drop policy if exists onay_kayitlari_uye_okur on onay_kayitlari;
create policy onay_kayitlari_uye_okur on onay_kayitlari for select to authenticated using (dukkan_uyesi_mi(dukkan_id));
drop policy if exists onay_kayitlari_uye_ekler on onay_kayitlari;
create policy onay_kayitlari_uye_ekler on onay_kayitlari for insert to authenticated with check (dukkan_uyesi_mi(dukkan_id));

-- 5) Üye doğrudan yalnız borç yazar; ödeme tahsilat_kaydet ile (kasa karşılığıyla) girer
drop policy if exists cari_uye_ekler on cari_hareketler;
create policy cari_uye_ekler on cari_hareketler for insert to authenticated with check (dukkan_uyesi_mi(dukkan_id) and tur = 'borc');

-- 6) Korunan alanlar: hesap bağlama, kayıt durumu, abonelik ve sayaç yalnız kontrollü fonksiyonlarla
create or replace function musteri_korunan_alanlar() returns trigger
  language plpgsql set search_path = public as $$ -- invoker: current_user istemci mi (authenticated) yoksa güvenilir fonksiyon mu ayırt edilir
begin
  if current_user = 'authenticated' and (
       (tg_op = 'INSERT' and (new.hesap_id is not null or new.kayit_durumu <> 'aktif')) or
       (tg_op = 'UPDATE' and (new.hesap_id is distinct from old.hesap_id or new.kayit_durumu is distinct from old.kayit_durumu))) then
    raise exception 'korunan_alan';
  end if;
  return new;
end $$;
drop trigger if exists musteri_korunan_alanlar on musteriler;
create trigger musteri_korunan_alanlar before insert or update on musteriler for each row execute function musteri_korunan_alanlar();

create or replace function dukkan_korunan_alanlar() returns trigger
  language plpgsql set search_path = public as $$ -- invoker: current_user istemci mi (authenticated) yoksa güvenilir fonksiyon mu ayırt edilir
begin
  if current_user = 'authenticated' and not platform_yoneticisi_mi() and (
       new.abonelik_durumu is distinct from old.abonelik_durumu or new.deneme_bitis is distinct from old.deneme_bitis or new.kod is distinct from old.kod or
       new.is_emri_sayaci is distinct from old.is_emri_sayaci or new.is_emri_yili is distinct from old.is_emri_yili) then
    raise exception 'korunan_alan';
  end if;
  -- dukkanlar'da dukkan_id yok, abonelik tetikleyicisi buraya bağlanmaz
  if current_user = 'authenticated' and not platform_yoneticisi_mi() and not dukkan_aktif_mi(old.id) then
    raise exception 'abonelik_pasif';
  end if;
  return new;
end $$;
drop trigger if exists dukkan_korunan_alanlar on dukkanlar;
create trigger dukkan_korunan_alanlar before update on dukkanlar for each row execute function dukkan_korunan_alanlar();

-- 7) Müşteri güncel araç satırını yalnız şu an sahibiyken görür (geçmiş için gecmis_araclarim())
create or replace function arac_suan_benim_mi(p_arac uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from arac_sahiplikleri s
                 where s.arac_id = p_arac and s.bitis is null and s.musteri_id in (select benim_musteri_kayitlarim()))
$$;
drop policy if exists araclar_musteri on araclar;
create policy araclar_musteri on araclar for select to authenticated using (arac_suan_benim_mi(id));
