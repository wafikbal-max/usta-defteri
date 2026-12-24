-- Usta Defteri: Plan 3 (web paneli) fonksiyonları. Sıra: ... giris.sql → panel.sql → izinler.sql. Tekrar çalıştırılabilir.

-- =====================================================================
-- Ortak: sayfa sınırı (limit 1–200, offset ≥ 0)
-- =====================================================================
create or replace function sayfa_dogrula(p_sorgu jsonb, out o_limit int, out o_offset int)
  language plpgsql immutable set search_path = public as $$
begin
  begin
    o_limit := coalesce((p_sorgu->>'limit')::int, 50);
    o_offset := coalesce((p_sorgu->>'offset')::int, 0);
  exception when others then raise exception 'gecersiz_bilgi';
  end;
  if o_limit < 1 or o_limit > 200 or o_offset < 0 then raise exception 'gecersiz_bilgi'; end if;
end $$;

-- =====================================================================
-- İş emri sayaçları ve sayfalı liste
-- =====================================================================
-- Açık iş emirleri durum başına (rozet ve Bugün sayfası; tam liste indirilmez)
create or replace function is_emri_sayilari(p_dukkan uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  return jsonb_build_object('kabul', 0, 'serviste', 0, 'onay_bekliyor', 0, 'hazir', 0)
      || coalesce((select jsonb_object_agg(durum, n) from (
            select durum, count(*)::int as n from is_emirleri
             where dukkan_id = p_dukkan and durum <> 'teslim' group by durum) x), '{}'::jsonb);
end $$;

-- Sorgu: { limit, offset, status?: durum | 'acik', search? }. Satır biçimi acik_is_emirleri ile aynı.
-- Arama: iş emri no, plaka (boşluksuz büyük harf) ya da müşteri adı (Türkçe küçük harf).
create or replace function is_emirleri_listele(p_dukkan uuid, p_sorgu jsonb) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare v_limit int; v_offset int; v_durum text := nullif(p_sorgu->>'status', '');
        v_ara text := nullif(btrim(coalesce(p_sorgu->>'search', '')), '');
        v_plaka text; v_ad text;
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  select o_limit, o_offset into v_limit, v_offset from sayfa_dogrula(p_sorgu);
  if v_durum is not null and v_durum not in ('acik', 'kabul', 'serviste', 'onay_bekliyor', 'hazir', 'teslim') then
    raise exception 'gecersiz_bilgi';
  end if;
  v_plaka := upper(regexp_replace(coalesce(v_ara, ''), '\s', '', 'g'));
  v_ad := tr_kucuk(coalesce(v_ara, ''));
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'workOrder', j_is_emri(w),
             'vehicle', j_arac(a),
             'customer', j_musteri(m),
             'items', coalesce((select jsonb_agg(j_kalem(k) order by k.olusturma, k.id)
                                  from is_emri_kalemleri k where k.is_emri_id = w.id), '[]'::jsonb),
             'hasPendingQuote', exists (select 1 from teklifler t where t.is_emri_id = w.id and t.durum = 'bekliyor'))
           order by w.olusturma desc, w.id desc)
      from (select w.* from is_emirleri w
              join araclar a on a.id = w.arac_id
              join musteriler m on m.id = w.musteri_id
             where w.dukkan_id = p_dukkan
               and (v_durum is null or (v_durum = 'acik' and w.durum <> 'teslim') or w.durum = v_durum)
               and (v_ara is null or strpos(lower(w.no), lower(v_ara)) > 0
                    or (v_plaka <> '' and strpos(a.plaka, v_plaka) > 0)
                    or strpos(tr_kucuk(m.ad), v_ad) > 0)
             order by w.olusturma desc, w.id desc
             limit v_limit offset v_offset) w
      join araclar a on a.id = w.arac_id
      join musteriler m on m.id = w.musteri_id
  ), '[]'::jsonb);
end $$;

-- =====================================================================
-- Müşteriler: oluşturma (araçsız), telefonla bulma, sayfalı özetler
-- =====================================================================
create or replace function musteri_olustur(p_dukkan uuid, p_bilgi jsonb) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare v_id uuid; m musteriler;
begin
  v_id := musteri_coz(p_dukkan, jsonb_build_object('create', p_bilgi)); -- üyelik, ad/telefon ve mükerrer denetimi
  perform musteri_ayrinti_yaz(v_id, p_bilgi);
  select * into m from musteriler where id = v_id;
  return j_musteri(m);
end $$;

-- Mükerrer uyarısı: dükkândaki aktif kayıt (yoksa null)
create or replace function musteri_telefonla(p_dukkan uuid, p_telefon text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  return (select j_musteri(m) from musteriler m
           where m.dukkan_id = p_dukkan and m.telefon = p_telefon and m.kayit_durumu = 'aktif' limit 1);
end $$;

-- Uygulama durumu: hesap bağlı → kullaniyor; süresi dolmamış kullanılmamış davet → davet_edildi; değilse yok
create or replace function musteri_uygulama_durumu(p_musteri uuid, p_hesap uuid) returns text
  language sql stable security definer set search_path = public as $$
  select case
    when p_hesap is not null then 'kullaniyor'
    when exists (select 1 from davetler d where d.musteri_id = p_musteri and d.kullanildi is null and d.son_kullanma > now()) then 'davet_edildi'
    else 'yok' end
$$;
revoke execute on function musteri_uygulama_durumu(uuid, uuid) from public, anon, authenticated;

-- Sorgu: { limit, offset, search?, filter?: 'tumu' | 'borclu' }. Sıra: ad (Türkçe küçük harf) + id.
-- Arama: ad, telefon rakamları (en az 3) ya da şu an sahibi olduğu araçların plakası.
create or replace function musteri_ozetleri(p_dukkan uuid, p_sorgu jsonb) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare v_limit int; v_offset int; v_ara text := nullif(btrim(coalesce(p_sorgu->>'search', '')), '');
        v_borclu boolean := coalesce(p_sorgu->>'filter', 'tumu') = 'borclu';
        v_ad text; v_rakam text; v_plaka text;
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  select o_limit, o_offset into v_limit, v_offset from sayfa_dogrula(p_sorgu);
  v_ad := tr_kucuk(coalesce(v_ara, ''));
  v_rakam := regexp_replace(coalesce(v_ara, ''), '[^0-9]', '', 'g');
  v_plaka := upper(regexp_replace(coalesce(v_ara, ''), '\s', '', 'g'));
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'customer', j_musteri(m),
             'balance', x.bakiye,
             'plates', coalesce((select jsonb_agg(a.plaka order by a.plaka) from araclar a where a.guncel_sahip_id = m.id), '[]'::jsonb),
             'lastVisit', (select iso(max(w.olusturma)) from is_emirleri w where w.musteri_id = m.id),
             'appStatus', musteri_uygulama_durumu(m.id, m.hesap_id))
           order by tr_kucuk(m.ad), m.id)
      from (select m2.id, coalesce((select sum(case when c.tur = 'borc' then c.tutar else -c.tutar end)
                                      from cari_hareketler c where c.musteri_id = m2.id), 0)::bigint as bakiye
              from musteriler m2
             where m2.dukkan_id = p_dukkan and m2.kayit_durumu = 'aktif'
               and (v_ara is null
                    or strpos(tr_kucuk(m2.ad), v_ad) > 0
                    or (length(v_rakam) >= 3 and strpos(m2.telefon, v_rakam) > 0)
                    or (v_plaka <> '' and exists (select 1 from araclar a where a.guncel_sahip_id = m2.id and strpos(a.plaka, v_plaka) > 0)))
               and (not v_borclu or (select coalesce(sum(case when c.tur = 'borc' then c.tutar else -c.tutar end), 0)
                                       from cari_hareketler c where c.musteri_id = m2.id) > 0)
             order by tr_kucuk(m2.ad), m2.id
             limit v_limit offset v_offset) x
      join musteriler m on m.id = x.id
  ), '[]'::jsonb);
end $$;

-- =====================================================================
-- Müşteri detayı: zaman çizelgesinin ham verisi (çizelge TypeScript'te domain ile kurulur)
-- İş emirleri, durum geçmişi, teklif kararları, cari, WhatsApp mesaj kayıtları, araç dönemleri, davet tarihleri,
-- talepler, talep cevapları ve randevular (talep mesaj metinleri dönmez).
-- Davetlerden yalnız tarih döner (kod özeti asla). Kasa yetkisi gerekmez (bakiye çalışana açık).
-- =====================================================================
create or replace function musteri_detay(p_musteri uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare m musteriler;
begin
  select * into m from musteriler where id = p_musteri;
  if m.id is null then return null; end if;
  if not dukkan_uyesi_mi(m.dukkan_id) then raise exception 'yetki_yok'; end if;
  return jsonb_build_object(
    'customer', j_musteri(m),
    'appStatus', musteri_uygulama_durumu(m.id, m.hesap_id),
    'vehicles', coalesce((
      select jsonb_agg(jsonb_build_object('vehicle', j_arac(a), 'current', a.guncel_sahip_id = m.id) order by a.plaka)
        from araclar a where a.id in (select s.arac_id from arac_sahiplikleri s where s.musteri_id = m.id)), '[]'::jsonb),
    'workOrders', coalesce((
      select jsonb_agg(jsonb_build_object(
               'workOrder', j_is_emri(w),
               'vehicle', j_arac(a),
               'customer', j_musteri(m),
               'items', coalesce((select jsonb_agg(j_kalem(k) order by k.olusturma, k.id)
                                    from is_emri_kalemleri k where k.is_emri_id = w.id), '[]'::jsonb),
               'hasPendingQuote', exists (select 1 from teklifler t where t.is_emri_id = w.id and t.durum = 'bekliyor'))
             order by w.olusturma desc, w.id desc)
        from is_emirleri w join araclar a on a.id = w.arac_id where w.musteri_id = m.id), '[]'::jsonb),
    'statusHistory', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'shopId', g.dukkan_id, 'createdAt', iso(g.degisim), 'updatedAt', iso(g.degisim),
                                          'workOrderId', g.is_emri_id, 'status', g.durum, 'changedAt', iso(g.degisim)) order by g.degisim)
        from is_emri_durum_gecmisi g join is_emirleri w on w.id = g.is_emri_id where w.musteri_id = m.id), '[]'::jsonb),
    'approvals', coalesce((
      select jsonb_agg(j_onay(r) order by r.karar_tarihi)
        from onay_kayitlari r join is_emirleri w on w.id = r.is_emri_id where w.musteri_id = m.id), '[]'::jsonb),
    'ledger', coalesce((select jsonb_agg(j_cari(c) order by c.tarih, c.tur, c.olusturma)
                          from cari_hareketler c where c.musteri_id = m.id), '[]'::jsonb),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'shopId', r.dukkan_id, 'createdAt', iso(r.olusturma), 'updatedAt', iso(r.olusturma),
                                          'customerId', r.musteri_id, 'templateKey', r.sablon_anahtari, 'text', r.metin)
                       || jsonb_strip_nulls(jsonb_build_object('workOrderId', r.is_emri_id)) order by r.olusturma)
        from mesaj_kayitlari r where r.musteri_id = m.id), '[]'::jsonb),
    'ownerships', coalesce((
      select jsonb_agg(jsonb_build_object('vehicleId', s.arac_id, 'plate', a.plaka, 'from', iso(s.baslangic), 'to', iso(s.bitis)) order by s.baslangic)
        from arac_sahiplikleri s join araclar a on a.id = s.arac_id where s.musteri_id = m.id), '[]'::jsonb),
    'invites', coalesce((
      select jsonb_agg(jsonb_build_object('createdAt', iso(d.olusturma), 'usedAt', iso(d.kullanildi)) order by d.olusturma)
        from davetler d where d.musteri_id = m.id), '[]'::jsonb),
    -- Talep, cevap ve randevu: zaman çizelgesi için (talep mesaj metinleri dönmez)
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'createdAt', iso(t.olusturma), 'tur', t.tur, 'aciklama', t.aciklama,
                                          'durum', t.durum, 'kaynak', t.kaynak) order by t.olusturma)
        from talepler t where t.musteri_id = m.id), '[]'::jsonb),
    'requestAnswers', coalesce((
      select jsonb_agg(jsonb_build_object('requestId', c.talep_id, 'createdAt', iso(c.olusturma), 'tur', c.tur, 'tutar', c.tutar,
                                          'altTutar', c.alt_tutar, 'ustTutar', c.ust_tutar, 'acceptedAt', iso(c.kabul_tarihi)) order by c.olusturma)
        from talep_cevaplari c join talepler t on t.id = c.talep_id where t.musteri_id = m.id), '[]'::jsonb),
    'appointments', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'createdAt', iso(r.olusturma), 'gun', r.gun, 'aralik', r.aralik, 'durum', r.durum)
                       order by r.olusturma)
        from randevular r where r.musteri_id = m.id), '[]'::jsonb));
end $$;

-- =====================================================================
-- Alış fiyatı sonradan girilen dışarıdan parça (kasa yetkisiz çalışan alış fiyatsız ekler, yetkili sonra girer)
-- =====================================================================
-- p_bilgi: { purchasePrice, supplierId?, purchasePayment: { mode: 'kasa', method } | { mode: 'borc' } }
-- Para hareketi kalem_ekle ile aynı: tutar = round(adet × alış); 0 ise hareket yok. Teslim edilmiş iş emrinde de çalışır
-- (maliyet müşteri tutarını değiştirmez).
create or replace function kalem_maliyeti_tamamla(p_kalem uuid, p_bilgi jsonb) returns void
  language plpgsql security definer set search_path = public as $$
declare k is_emri_kalemleri; w is_emirleri; v_alis bigint; v_parcaci uuid := nullif(p_bilgi->>'supplierId', '')::uuid;
        v_odeme jsonb := p_bilgi->'purchasePayment'; v_tutar bigint; v_aciklama text;
begin
  select * into k from is_emri_kalemleri where id = p_kalem for update;
  if k.id is null then raise exception 'kalem_bulunamadi'; end if;
  if not dukkan_uyesi_mi(k.dukkan_id) then raise exception 'yetki_yok'; end if;
  if not dukkan_aktif_mi(k.dukkan_id) then raise exception 'abonelik_pasif'; end if;
  if not kasa_gorebilir_mi(k.dukkan_id) then raise exception 'kasa_yetkisi_yok'; end if;
  if k.tur <> 'parca' or coalesce(k.kaynak, '') <> 'disaridan' then raise exception 'gecersiz_bilgi'; end if;
  if exists (select 1 from kalem_maliyetleri c where c.kalem_id = k.id and c.alis_fiyati is not null) then raise exception 'maliyet_var'; end if;
  begin
    v_alis := (p_bilgi->>'purchasePrice')::bigint;
  exception when others then raise exception 'gecersiz_bilgi';
  end;
  if v_alis is null or v_alis < 0 then raise exception 'gecersiz_bilgi'; end if;
  if jsonb_typeof(v_odeme) is distinct from 'object' then raise exception 'gecersiz_bilgi'; end if;
  if v_odeme->>'mode' = 'borc' then
    if v_parcaci is null then raise exception 'parcaci_gerekli'; end if;
  elsif v_odeme->>'mode' = 'kasa' then
    if coalesce(v_odeme->>'method', '') not in ('nakit', 'kart', 'havale') then raise exception 'gecersiz_bilgi'; end if;
  else
    raise exception 'gecersiz_bilgi';
  end if;
  if v_parcaci is not null and not exists (select 1 from parcacilar where id = v_parcaci and dukkan_id = k.dukkan_id) then
    raise exception 'parcaci_bulunamadi';
  end if;

  insert into kalem_maliyetleri (kalem_id, dukkan_id, alis_fiyati, parcaci_id) values (k.id, k.dukkan_id, v_alis, v_parcaci)
    on conflict (kalem_id) do update set alis_fiyati = excluded.alis_fiyati, parcaci_id = coalesce(excluded.parcaci_id, kalem_maliyetleri.parcaci_id);

  select * into w from is_emirleri where id = k.is_emri_id;
  v_tutar := round(k.adet * v_alis);
  v_aciklama := k.aciklama || ' (' || w.no || ')';
  if v_tutar > 0 and v_odeme->>'mode' = 'borc' then
    insert into parcaci_hareketleri (dukkan_id, parcaci_id, tur, tutar, tarih, not_metni, kalem_id)
      values (k.dukkan_id, v_parcaci, 'borc', v_tutar, now(), v_aciklama, k.id);
  elsif v_tutar > 0 then
    insert into kasa_hareketleri (dukkan_id, yon, tutar, yontem, kategori, aciklama, tarih, is_emri_id, kalem_id)
      values (k.dukkan_id, 'cikis', v_tutar, v_odeme->>'method', 'parca_alis', v_aciklama, now(), w.id, k.id);
  end if;
end $$;

-- Alış fiyatı girilmemiş dışarıdan parçalar (eskiden yeniye, en çok 100). Kasa yetkisi yoksa boş liste.
create or replace function maliyetsiz_kalemler(p_dukkan uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  if not dukkan_uyesi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if not kasa_gorebilir_mi(p_dukkan) then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('item', j_kalem(x.k), 'workOrderId', x.wid, 'workOrderNo', x.no, 'plate', x.plaka)
                     order by (x.k).olusturma, (x.k).id)
      from (select k, w.id as wid, w.no, a.plaka
              from is_emri_kalemleri k
              join is_emirleri w on w.id = k.is_emri_id
              join araclar a on a.id = w.arac_id
             where k.dukkan_id = p_dukkan and k.tur = 'parca' and k.kaynak = 'disaridan'
               and not exists (select 1 from kalem_maliyetleri c where c.kalem_id = k.id and c.alis_fiyati is not null)
             order by k.olusturma, k.id
             limit 100) x), '[]'::jsonb);
end $$;

-- =====================================================================
-- Çalışanlar ve çalışan davetleri (yalnız sahip yönetir)
-- =====================================================================
-- Kod özeti: davet kimliği + kod (müşteri davetindeki davet_kod_ozeti'nin eşi)
create or replace function calisan_davet_kod_ozeti(p_davet uuid, p_kod text) returns text
  language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest(p_davet::text || ':' || p_kod, 'sha256'), 'hex')
$$;

-- E-posta + kod için geçerli (kullanılmamış, süresi dolmamış) en yeni davet. Yalnız iç yardımcı.
create or replace function calisan_davet_eslesen(p_eposta text, p_kod text) returns uuid
  language sql stable set search_path = public, extensions as $$
  select id from calisan_davetleri
   where eposta = lower(trim(p_eposta)) and kullanildi is null and son_kullanma > now()
     and kod_ozeti = calisan_davet_kod_ozeti(id, p_kod)
   order by olusturma desc limit 1
$$;

create or replace function calisanlari_listele(p_dukkan uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  if not dukkan_sahibi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'kullaniciId', u.kullanici_id,
             'ad', coalesce(nullif(trim(u.ad), ''), split_part(coalesce(a.email, ''), '@', 1)),
             'eposta', coalesce(a.email, ''),
             'rol', u.rol,
             'kasaGorur', (u.rol = 'sahip' or u.kasa_gorur),
             'aktif', u.aktif)
           order by (u.rol = 'sahip') desc, u.aktif desc, lower(coalesce(u.ad, a.email)), u.kullanici_id)
      from dukkan_uyeleri u left join auth.users a on a.id = u.kullanici_id
     where u.dukkan_id = p_dukkan), '[]'::jsonb);
end $$;

-- Davet üretir: { davetId, kod, sonKullanma }. Kod bir kez gösterilir; aynı e-postanın açık daveti kapanır.
create or replace function calisan_davet_et(p_dukkan uuid, p_ad text, p_eposta text, p_kasa_gorur boolean) returns jsonb
  language plpgsql security definer set search_path = public, extensions as $$
declare v_eposta text := lower(trim(coalesce(p_eposta, ''))); v_ad text := trim(coalesce(p_ad, ''));
        v_kod text; v_id uuid := gen_random_uuid(); v_son timestamptz;
begin
  if not dukkan_sahibi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if v_eposta !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or v_eposta like '%.invalid' then raise exception 'eposta_gecersiz'; end if;
  if v_ad = '' then raise exception 'gecersiz_bilgi'; end if;
  if exists (select 1 from dukkan_uyeleri u join auth.users a on a.id = u.kullanici_id
              where u.dukkan_id = p_dukkan and u.aktif and lower(a.email) = v_eposta) then
    raise exception 'zaten_uye';
  end if;
  -- Dükkân satırını kilitle: paralel davetler tek geçerli kod bırakır
  perform 1 from dukkanlar where id = p_dukkan for update;
  update calisan_davetleri set son_kullanma = least(son_kullanma, now())
   where dukkan_id = p_dukkan and eposta = v_eposta and kullanildi is null and son_kullanma > now();
  v_kod := lpad((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0');
  insert into calisan_davetleri (id, dukkan_id, ad, eposta, kasa_gorur, kod_ozeti, olusturan)
    values (v_id, p_dukkan, v_ad, v_eposta, coalesce(p_kasa_gorur, false), calisan_davet_kod_ozeti(v_id, v_kod), auth.uid())
  returning son_kullanma into v_son;
  return jsonb_build_object('davetId', v_id, 'kod', v_kod, 'sonKullanma', v_son);
end $$;

-- Bekleyen (kullanılmamış, süresi dolmamış) davetler; kod ve özeti dönmez
create or replace function calisan_davetleri_listele(p_dukkan uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  if not dukkan_sahibi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', id, 'ad', ad, 'eposta', eposta, 'kasaGorur', kasa_gorur, 'sonKullanma', son_kullanma)
           order by olusturma desc, id)
      from calisan_davetleri
     where dukkan_id = p_dukkan and kullanildi is null and son_kullanma > now()), '[]'::jsonb);
end $$;

create or replace function calisan_daveti_iptal(p_davet uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare v_dukkan uuid;
begin
  select dukkan_id into v_dukkan from calisan_davetleri where id = p_davet;
  if v_dukkan is null or not dukkan_sahibi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  update calisan_davetleri set son_kullanma = least(son_kullanma, now()) where id = p_davet and kullanildi is null;
end $$;

-- Bilgi anahtarları: kasaGorur, aktif (boolean), ad (boş olmayan metin). Sahip kendini ve başka sahibi değiştiremez.
create or replace function calisan_guncelle(p_dukkan uuid, p_kullanici uuid, p_bilgi jsonb) returns void
  language plpgsql security definer set search_path = public as $$
declare v_rol text;
begin
  if not dukkan_sahibi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  if p_kullanici = auth.uid() then raise exception 'kendini_degistiremez'; end if;
  select rol into v_rol from dukkan_uyeleri where dukkan_id = p_dukkan and kullanici_id = p_kullanici for update;
  if v_rol is null then raise exception 'calisan_bulunamadi'; end if;
  if v_rol = 'sahip' then raise exception 'sahip_degistirilemez'; end if;
  if jsonb_typeof(coalesce(p_bilgi, 'null'::jsonb)) <> 'object'
     or (p_bilgi ? 'kasaGorur' and jsonb_typeof(p_bilgi->'kasaGorur') <> 'boolean')
     or (p_bilgi ? 'aktif' and jsonb_typeof(p_bilgi->'aktif') <> 'boolean')
     or (p_bilgi ? 'ad' and (jsonb_typeof(p_bilgi->'ad') <> 'string' or trim(p_bilgi->>'ad') = '')) then
    raise exception 'gecersiz_bilgi';
  end if;
  update dukkan_uyeleri set
    kasa_gorur = case when p_bilgi ? 'kasaGorur' then (p_bilgi->>'kasaGorur')::boolean else kasa_gorur end,
    aktif = case when p_bilgi ? 'aktif' then (p_bilgi->>'aktif')::boolean else aktif end,
    ad = case when p_bilgi ? 'ad' then trim(p_bilgi->>'ad') else ad end
   where dukkan_id = p_dukkan and kullanici_id = p_kullanici;
end $$;

-- Yalnız service_role (Edge Function calisan-katil): kodu TÜKETMEDEN bakar
create or replace function calisan_davet_kontrol(p_eposta text, p_kod text) returns boolean
  language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'yetki_yok'; end if;
  return calisan_davet_eslesen(p_eposta, p_kod) is not null;
end $$;
revoke execute on function calisan_davet_kontrol(text, text) from public, anon, authenticated;

-- Yalnız service_role: kodu tüketir, hesabı dükkâna çalışan olarak bağlar (pasif üyelik yeniden aktif olur).
-- Hesabın e-postası davetteki e-posta olmalı. Dükkân kimliğini döner.
create or replace function calisan_davet_kullan(p_eposta text, p_kod text, p_kullanici uuid) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_eposta text := lower(trim(coalesce(p_eposta, ''))); v_davet calisan_davetleri;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'yetki_yok'; end if;
  if p_kullanici is null then raise exception 'davet_gecersiz'; end if;
  perform pg_advisory_xact_lock(hashtextextended('hesap:' || p_kullanici::text, 0));
  if not exists (select 1 from auth.users where id = p_kullanici and lower(email) = v_eposta) then
    raise exception 'davet_gecersiz';
  end if;
  -- Tek ve koşullu UPDATE: aynı kod eşzamanlı iki istekte yalnız bir kez başarılı olur
  update calisan_davetleri set kullanildi = now()
   where id = calisan_davet_eslesen(v_eposta, p_kod) and kullanildi is null and son_kullanma > now()
  returning * into v_davet;
  if v_davet.id is null then raise exception 'davet_gecersiz'; end if;
  -- service_role çağırır, abonelik tetikleyicisi devreye girmez. Hata kodun tüketilmesini de geri alır.
  if not dukkan_aktif_mi(v_davet.dukkan_id) then raise exception 'abonelik_pasif'; end if;
  insert into dukkan_uyeleri (dukkan_id, kullanici_id, rol, kasa_gorur, aktif, ad)
    values (v_davet.dukkan_id, p_kullanici, 'calisan', v_davet.kasa_gorur, true, v_davet.ad)
  on conflict (dukkan_id, kullanici_id) do update
    set aktif = true, kasa_gorur = excluded.kasa_gorur, ad = excluded.ad
    where dukkan_uyeleri.rol = 'calisan';
  return v_davet.dukkan_id;
end $$;
revoke execute on function calisan_davet_kullan(text, text, uuid) from public, anon, authenticated;

-- =====================================================================
-- Müşteriye uygulama daveti (panel): kod + son kullanma. Kasa yetkisi gerekmez.
-- =====================================================================
create or replace function musteri_daveti_olustur(p_musteri uuid) returns jsonb
  language plpgsql security definer set search_path = public, extensions as $$
declare v_dukkan uuid; v_durum text; v_kod text; v_son timestamptz;
begin
  select dukkan_id, kayit_durumu into v_dukkan, v_durum from musteriler where id = p_musteri;
  if v_dukkan is null or not dukkan_uyesi_mi(v_dukkan) then raise exception 'yetki_yok'; end if;
  if v_durum = 'onay_bekliyor' then raise exception 'kayit_onay_bekliyor'; end if;
  v_kod := davet_olustur(p_musteri);
  select son_kullanma into v_son from davetler
   where musteri_id = p_musteri and kod_ozeti = davet_kod_ozeti(p_musteri, v_kod)
   order by olusturma desc limit 1;
  return jsonb_build_object('kod', v_kod, 'sonKullanma', v_son);
end $$;
