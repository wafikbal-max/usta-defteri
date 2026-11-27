// Plan 3: web paneli fonksiyonları — sayfalı listeler, sayaç, müşteri detayı, maliyet, çalışanlar, davetler. RLS ve yetki.
import { kur, engellendi } from './ortam.mjs';
import { U, D, M, A, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);

const hata = (r, anahtar) => new RegExp(anahtar).test(r.hata ?? '');
const cagir = (kullanici, fn, imza, ...p) => o.olarak(kullanici, `select ${fn}(${imza}) as s`, p);
const deger = (r) => r.rows?.[0]?.s;

// ---------- Task 2: iş emri sayaçları ve sayfalı liste ----------
const SAYFA = JSON.stringify({ limit: 50, offset: 0 });
o.sonuc('B üyesi is_emri_sayilari(A) → yetki_yok', hata(await cagir(U.sahipB, 'is_emri_sayilari', '$1::uuid', D.A), 'yetki_yok'));
o.sonuc('B üyesi is_emirleri_listele(A) → yetki_yok',
  hata(await cagir(U.sahipB, 'is_emirleri_listele', '$1::uuid, $2::jsonb', D.A, SAYFA), 'yetki_yok'));
o.sonuc('müşteri hesabı sayaç ve listeyi çağıramaz',
  hata(await cagir(U.m1, 'is_emri_sayilari', '$1::uuid', D.A), 'yetki_yok') &&
  hata(await cagir(U.m1, 'is_emirleri_listele', '$1::uuid, $2::jsonb', D.A, SAYFA), 'yetki_yok'));
o.sonuc('limit 500 → gecersiz_bilgi',
  hata(await cagir(U.sahipA, 'is_emirleri_listele', '$1::uuid, $2::jsonb', D.A, JSON.stringify({ limit: 500, offset: 0 })), 'gecersiz_bilgi'));
o.sonuc('kasa yetkisiz çalışan sayaç görür (dört anahtar)',
  Object.keys(deger(await cagir(U.calisanA, 'is_emri_sayilari', '$1::uuid', D.A)) ?? {}).sort().join() === 'hazir,kabul,onay_bekliyor,serviste');

// ---------- Task 3: detaylı müşteri ve müşteri özetleri ----------
const MUSTERI = JSON.stringify({ name: 'Yeni', phone: '905550000301', whatsappConsent: true });
o.sonuc("B üyesi A'ya musteri_olustur → yetki_yok", hata(await cagir(U.sahipB, 'musteri_olustur', '$1::uuid, $2::jsonb', D.A, MUSTERI), 'yetki_yok'));
o.sonuc('B üyesi musteri_ozetleri(A) → yetki_yok', hata(await cagir(U.sahipB, 'musteri_ozetleri', '$1::uuid, $2::jsonb', D.A, SAYFA), 'yetki_yok'));
o.sonuc('müşteri hesabı musteri_ozetleri / musteri_telefonla çağıramaz',
  hata(await cagir(U.m1, 'musteri_ozetleri', '$1::uuid, $2::jsonb', D.A, SAYFA), 'yetki_yok') &&
  hata(await cagir(U.m1, 'musteri_telefonla', '$1::uuid, $2::text', D.A, '905550000001'), 'yetki_yok'));
o.sonuc('SQL de geçersiz doğum gününü reddeder',
  hata(await cagir(U.sahipA, 'musteri_guncelle', `$1::uuid, '{"birthday":"2026-02-30"}'::jsonb`, M.m1A), 'gecersiz_bilgi'));
o.sonuc("SQL de rakam olmayan vergi no'yu reddeder",
  hata(await cagir(U.sahipA, 'musteri_guncelle', `$1::uuid, '{"taxNo":"12ab"}'::jsonb`, M.m1A), 'gecersiz_bilgi'));
{
  const ozet = async () => Object.fromEntries((deger(await cagir(U.sahipA, 'musteri_ozetleri', '$1::uuid, $2::jsonb', D.A, SAYFA)) ?? [])
    .map((r) => [r.customer.id, r.appStatus]));
  const m3 = '00000000-0000-0000-0000-0000000c3a01';
  await o.q(`insert into musteriler (id, dukkan_id, ad, telefon) values ($1, $2, 'Davetli', '905550000302')`, [m3, D.A]);
  let d = await ozet();
  o.sonuc('hesabı bağlı müşteri: kullaniyor; davetsiz: yok', d[M.m1A] === 'kullaniyor' && d[m3] === 'yok');
  await cagir(U.sahipA, 'davet_olustur', '$1::uuid', m3);
  d = await ozet();
  o.sonuc('yeni davet: davet_edildi', d[m3] === 'davet_edildi');
  await o.q(`update davetler set son_kullanma = now() - interval '1 minute' where musteri_id = $1`, [m3]);
  d = await ozet();
  o.sonuc('süresi geçmiş davet: yok', d[m3] === 'yok');
}

// ---------- Task 4: detaylı araç ----------
o.sonuc('kasa yetkisiz çalışan araç bilgisini güncelleyebilir',
  !(await cagir(U.calisanA, 'arac_guncelle', `$1::uuid, '{"color":"Kırmızı","inspectionUntil":"2027-01-01"}'::jsonb`, A.arac1)).hata &&
  (await o.q(`select renk, muayene_bitis::text as m from araclar where id = $1`, [A.arac1]))[0].m === '2027-01-01');
o.sonuc('B üyesi A aracını güncelleyemez',
  hata(await cagir(U.sahipB, 'arac_guncelle', `$1::uuid, '{"color":"X"}'::jsonb`, A.arac1), 'yetki_yok'));
o.sonuc('SQL geçersiz muayene tarihini reddeder',
  hata(await cagir(U.sahipA, 'arac_guncelle', `$1::uuid, '{"inspectionUntil":"2026-13-01"}'::jsonb`, A.arac1), 'gecersiz_bilgi'));

// ---------- Task 5: müşteri detayı ----------
o.sonuc('B üyesi musteri_detay(A müşterisi) → yetki_yok', hata(await cagir(U.sahipB, 'musteri_detay', '$1::uuid', M.m1A), 'yetki_yok'));
{
  const r = await cagir(U.calisanA, 'musteri_detay', '$1::uuid', M.m1A);
  const d = deger(r);
  o.sonuc('kasa yetkisiz çalışan müşteri detayını görür, cari gelir', !r.hata && Array.isArray(d?.ledger) && d.customer.id === M.m1A);
  o.sonuc('müşteri detayında kod özeti yok', !JSON.stringify(d ?? {}).includes('kod_ozeti') && !JSON.stringify(d ?? {}).includes('kodOzeti'));
}
o.sonuc('müşteri hesabı musteri_detay çağıramaz', hata(await cagir(U.m1, 'musteri_detay', '$1::uuid', M.m1A), 'yetki_yok'));

// ---------- Task 6: kasa yetkisiz çalışan — dışarıdan parça, maliyet tamamlama, parçacı bakiyesi ----------
{
  const wo = deger(await cagir(U.sahipA, 'is_emri_ac', '$1::uuid, $2::text, null::int', A.arac2, 'Ayna'));
  const r = await cagir(U.calisanA, 'kalem_ekle', '$1::jsonb', JSON.stringify({ workOrderId: wo.id, type: 'parca', description: 'Ayna', qty: 1, unitPrice: 50000, source: 'disaridan' }));
  o.sonuc('kasa yetkisiz çalışan alış fiyatsız dışarıdan kalem ekler', !r.hata, r.hata);
  const kalem = deger(r);
  const BILGI = JSON.stringify({ purchasePrice: 30000, purchasePayment: { mode: 'kasa', method: 'nakit' } });
  o.sonuc('çalışan kalem_maliyeti_tamamla → kasa_yetkisi_yok',
    hata(await cagir(U.calisanA, 'kalem_maliyeti_tamamla', '$1::uuid, $2::jsonb', kalem?.id, BILGI), 'kasa_yetkisi_yok'));
  o.sonuc('çalışan maliyetsiz_kalemler → boş liste', JSON.stringify(deger(await cagir(U.calisanA, 'maliyetsiz_kalemler', '$1::uuid', D.A))) === '[]');
  o.sonuc('sahip maliyetsiz kalemi görür',
    (deger(await cagir(U.sahipA, 'maliyetsiz_kalemler', '$1::uuid', D.A)) ?? []).some((x) => x.item.id === kalem?.id));
  o.sonuc('B üyesi A kalemine maliyet yazamaz',
    hata(await cagir(U.sahipB, 'kalem_maliyeti_tamamla', '$1::uuid, $2::jsonb', kalem?.id, BILGI), 'yetki_yok'));
  o.sonuc('sahip maliyeti tamamlar, kasa çıkışı yazılır',
    !(await cagir(U.sahipA, 'kalem_maliyeti_tamamla', '$1::uuid, $2::jsonb', kalem?.id, BILGI)).hata &&
    (await o.q(`select count(*)::int as n from kasa_hareketleri where kalem_id = $1 and tutar = 30000`, [kalem?.id]))[0].n === 1);
  o.sonuc('ikinci tamamlama → maliyet_var', hata(await cagir(U.sahipA, 'kalem_maliyeti_tamamla', '$1::uuid, $2::jsonb', kalem?.id, BILGI), 'maliyet_var'));
}
await o.q(`insert into parcacilar (dukkan_id, ad) values ($1, 'Test Parçacı')`, [D.A]);
o.sonuc('kasa yetkisiz çalışana parçacı bakiyesi null',
  (deger(await cagir(U.calisanA, 'parcacilari_listele', '$1::uuid', D.A)) ?? []).every((x) => x.balance === null) &&
  (deger(await cagir(U.sahipA, 'parcacilari_listele', '$1::uuid', D.A)) ?? []).every((x) => typeof x.balance === 'number'));

// ---------- Task 7: gün sonu izi ----------
await cagir(U.sahipA, 'gun_sonu_kapat', `$1::uuid, '2026-11-20'::date, 1000::bigint, 'ilk'::text`, D.A);
await cagir(U.sahipA, 'gun_sonu_kapat', `$1::uuid, '2026-11-20'::date, 2000::bigint, 'ikinci'::text`, D.A);
o.sonuc('yeniden kapatma geçmişe yazıldı',
  (await o.q(`select sayilan_nakit, kapatan from gun_sonu_gecmisi where dukkan_id = $1 and gun = '2026-11-20'`, [D.A]))
    .map((r) => r.sayilan_nakit).join() === '1000');
o.sonuc('kasa yetkisiz çalışan gün sonu geçmişini okuyamaz',
  ((await o.olarak(U.calisanA, `select count(*)::int as n from gun_sonu_gecmisi`)).rows?.[0]?.n ?? -1) === 0);
o.sonuc('kasa yetkili çalışan geçmişi okur',
  ((await o.olarak(U.kasaciA, `select count(*)::int as n from gun_sonu_gecmisi`)).rows?.[0]?.n ?? -1) === 1);
o.sonuc('üye gün sonu geçmişine doğrudan yazamaz',
  !!(await o.olarak(U.sahipA, `insert into gun_sonu_gecmisi (dukkan_id, gun, beklenen_nakit, sayilan_nakit, fark, kapanis) values ($1, '2026-11-21', 0, 0, 0, now())`, [D.A])).hata);

// ---------- Task 8: çalışan daveti ve yetkiler ----------
{
  const YENI = '00000000-0000-0000-0000-0000000008a1';
  const DIGER = '00000000-0000-0000-0000-0000000008a2';
  await o.kullaniciEkle(YENI, 'yeni.calisan@test.test');
  await o.kullaniciEkle(DIGER, 'diger.calisan@test.test');
  const davetEt = (kim, dukkan, ad, eposta, kasa) =>
    cagir(kim, 'calisan_davet_et', '$1::uuid, $2::text, $3::text, $4::boolean', dukkan, ad, eposta, kasa);
  const kullan = (eposta, kod, kim) => o.servis('select calisan_davet_kullan($1, $2, $3::uuid) as s', [eposta, kod, kim]);
  const kontrol = async (eposta, kod) => (await o.servis('select calisan_davet_kontrol($1, $2) as s', [eposta, kod])).rows?.[0]?.s;
  const uyelik = async (kim) => deger(await o.olarak(kim, 'select uyeliklerim() as s')) ?? [];

  o.sonuc('müşteri iç adresi davet edilemez',
    hata(await davetEt(U.sahipA, D.A, 'X', 'm905@musteri.usta-defteri.invalid', false), 'eposta_gecersiz'));
  o.sonuc('biçimsiz e-posta davet edilemez', hata(await davetEt(U.sahipA, D.A, 'X', 'kotu', false), 'eposta_gecersiz'));
  o.sonuc('aktif üye tekrar davet edilemez', hata(await davetEt(U.sahipA, D.A, 'X', 'CALISANA@test.test', false), 'zaten_uye'));
  o.sonuc('çalışan davet edemez', hata(await davetEt(U.calisanA, D.A, 'X', 'a@b.co', false), 'yetki_yok'));
  o.sonuc('kasa yetkili çalışan da davet edemez', hata(await davetEt(U.kasaciA, D.A, 'X', 'a@b.co', false), 'yetki_yok'));
  o.sonuc('B sahibi A için davet edemez', hata(await davetEt(U.sahipB, D.A, 'X', 'a@b.co', false), 'yetki_yok'));

  const r = await davetEt(U.sahipA, D.A, 'Yeni Çalışan', ' Yeni.Calisan@TEST.test ', true);
  const davet = deger(r);
  o.sonuc('sahip davet eder, 6 haneli kod döner', /^[0-9]{6}$/.test(davet?.kod ?? '') && !!davet?.sonKullanma && !!davet?.davetId, r.hata);
  o.sonuc('kodun kendisi saklanmaz',
    (await o.q(`select count(*)::int as n from calisan_davetleri where kod_ozeti = $1`, [davet?.kod]))[0].n === 0);
  const liste = deger(await cagir(U.sahipA, 'calisan_davetleri_listele', '$1::uuid', D.A)) ?? [];
  o.sonuc('bekleyen davet listede (küçük harf e-posta)',
    liste.length === 1 && liste[0].eposta === 'yeni.calisan@test.test' && liste[0].kasaGorur === true && !('kod' in liste[0]), JSON.stringify(liste));
  o.sonuc('çalışan davet listesini göremez', hata(await cagir(U.calisanA, 'calisan_davetleri_listele', '$1::uuid', D.A), 'yetki_yok'));
  o.sonuc('üye calisan_davetleri tablosunu doğrudan okuyamaz',
    engellendi(await o.olarak(U.sahipA, `select id from calisan_davetleri`)));

  o.sonuc('authenticated calisan_davet_kontrol çağıramaz',
    !!(await o.olarak(YENI, 'select calisan_davet_kontrol($1, $2)', ['yeni.calisan@test.test', davet?.kod])).hata);
  o.sonuc('authenticated calisan_davet_kullan çağıramaz',
    !!(await o.olarak(YENI, 'select calisan_davet_kullan($1, $2, $3::uuid)', ['yeni.calisan@test.test', davet?.kod, YENI])).hata);
  o.sonuc('kontrol doğru kodda true ve tüketmez',
    (await kontrol('yeni.calisan@test.test', davet?.kod)) === true && (await kontrol('yeni.calisan@test.test', davet?.kod)) === true);
  o.sonuc('kontrol yanlış e-postada false', (await kontrol('diger.calisan@test.test', davet?.kod)) === false);

  const davetB = deger(await davetEt(U.sahipB, D.B, 'Diğer', 'diger.calisan@test.test', false));
  o.sonuc("A'nın kodu B davetindeki e-postayla kullanılamaz", hata(await kullan('diger.calisan@test.test', davet?.kod, DIGER), 'davet_gecersiz'));

  const k = await kullan('yeni.calisan@test.test', davet?.kod, YENI);
  o.sonuc('calisan_davet_kullan dükkân kimliğini döner', k.rows?.[0]?.s === D.A, k.hata);
  const uy = await uyelik(YENI);
  o.sonuc("yeni üye uyeliklerim()'de calisan + kasaGorur + ad",
    uy.length === 1 && uy[0].rol === 'calisan' && uy[0].kasaGorur === true && uy[0].ad === 'Yeni Çalışan', JSON.stringify(uy));
  o.sonuc('aynı kod ikinci kez → davet_gecersiz', hata(await kullan('yeni.calisan@test.test', davet?.kod, YENI), 'davet_gecersiz'));
  o.sonuc('kullanılan davet listeden düşer',
    (deger(await cagir(U.sahipA, 'calisan_davetleri_listele', '$1::uuid', D.A)) ?? []).length === 0);

  await o.q(`update calisan_davetleri set son_kullanma = now() - interval '1 minute' where id = $1`, [davetB?.davetId]);
  o.sonuc('süresi dolmuş davet kullanılamaz', hata(await kullan('diger.calisan@test.test', davetB?.kod, DIGER), 'davet_gecersiz'));

  const d1 = deger(await davetEt(U.sahipA, D.A, 'Üç', 'uc@test.test', false));
  const d2 = deger(await davetEt(U.sahipA, D.A, 'Üç', 'uc@test.test', false));
  o.sonuc('aynı e-postaya yeni davet eskisini kapatır', d1?.kod === d2?.kod || (await kontrol('uc@test.test', d1?.kod)) === false);
  o.sonuc('çalışan daveti iptal edemez', hata(await cagir(U.calisanA, 'calisan_daveti_iptal', '$1::uuid', d2?.davetId), 'yetki_yok'));
  await cagir(U.sahipA, 'calisan_daveti_iptal', '$1::uuid', d2?.davetId);
  o.sonuc('iptal edilen davet kullanılamaz', (await kontrol('uc@test.test', d2?.kod)) === false);

  const uyeler = deger(await cagir(U.sahipA, 'calisanlari_listele', '$1::uuid', D.A)) ?? [];
  o.sonuc('calisanlari_listele yalnız A üyeleri ve e-posta',
    uyeler.length === 4 && !uyeler.some((x) => x.kullaniciId === U.sahipB) && uyeler.some((x) => x.eposta === 'sahipA@test.test'), JSON.stringify(uyeler));
  o.sonuc('çalışan listeyi göremez', hata(await cagir(U.calisanA, 'calisanlari_listele', '$1::uuid', D.A), 'yetki_yok'));
  const guncelle = (kim, hedef, bilgi) => cagir(kim, 'calisan_guncelle', '$1::uuid, $2::uuid, $3::jsonb', D.A, hedef, JSON.stringify(bilgi));
  o.sonuc('çalışan calisan_guncelle çağıramaz', hata(await guncelle(U.kasaciA, U.calisanA, { kasaGorur: true }), 'yetki_yok'));
  o.sonuc('sahip kendini güncelleyemez', hata(await guncelle(U.sahipA, U.sahipA, { kasaGorur: false }), 'kendini_degistiremez'));
  o.sonuc('B sahibi A çalışanını güncelleyemez', hata(await guncelle(U.sahipB, U.calisanA, { aktif: false }), 'yetki_yok'));

  o.sonuc('kasaGorur:false → kasa_gunu kasa_yetkisi_yok',
    !(await guncelle(U.sahipA, YENI, { kasaGorur: false })).hata &&
    hata(await cagir(YENI, 'kasa_gunu', `$1::uuid, '2026-11-20'::date`, D.A), 'kasa_yetkisi_yok'));
  o.sonuc('ad güncellenir', !(await guncelle(U.sahipA, YENI, { ad: 'Yeni Ad' })).hata && (await uyelik(YENI))[0]?.ad === 'Yeni Ad');
  o.sonuc('boş ad reddedilir', hata(await guncelle(U.sahipA, YENI, { ad: '  ' }), 'gecersiz_bilgi'));
  o.sonuc('aktif:false → araclari_listele yetki_yok, üyelik düşer',
    !(await guncelle(U.sahipA, YENI, { aktif: false })).hata &&
    hata(await cagir(YENI, 'araclari_listele', '$1::uuid', D.A), 'yetki_yok') && (await uyelik(YENI)).length === 0);
  o.sonuc('pasif üye listede aktif:false görünür',
    (deger(await cagir(U.sahipA, 'calisanlari_listele', '$1::uuid', D.A)) ?? []).find((x) => x.kullaniciId === YENI)?.aktif === false);

  const d3 = deger(await davetEt(U.sahipA, D.A, 'Geri', 'yeni.calisan@test.test', false));
  o.sonuc('pasif üye yeniden davet edilir ve aktif olur',
    !!d3?.kod && !(await kullan('yeni.calisan@test.test', d3.kod, YENI)).hata && (await uyelik(YENI))[0]?.kasaGorur === false);
}

// ---------- Task 10: müşteriye uygulama daveti ----------
{
  const M10 = '00000000-0000-0000-0000-0000000010a1';
  await o.q(`insert into musteriler (id, dukkan_id, ad, telefon) values ($1, $2, 'Davet On', '905550000410')`, [M10, D.A]);
  const uret = (kim) => cagir(kim, 'musteri_daveti_olustur', '$1::uuid', M10);
  const kontrol = async (kod) => (await o.servis('select davet_kontrol($1, $2) as s', ['905550000410', kod])).rows?.[0]?.s?.gecerli;
  const r1 = await uret(U.calisanA);
  const d1 = deger(r1);
  o.sonuc('kasa yetkisiz çalışan müşteri daveti üretir', /^[0-9]{6}$/.test(d1?.kod ?? '') && !!d1?.sonKullanma, r1.hata);
  o.sonuc('kod müşterinin telefonunda geçerli', (await kontrol(d1?.kod)) === true);
  const d2 = deger(await uret(U.sahipA));
  o.sonuc('ikinci üretim ilk kodu geçersiz kılar', d1?.kod === d2?.kod || (await kontrol(d1?.kod)) === false);
  o.sonuc('B üyesi A müşterisine üretemez', hata(await uret(U.sahipB), 'yetki_yok'));
  o.sonuc('müşteri hesabı üretemez', hata(await uret(U.m1), 'yetki_yok'));
  await o.q(`update musteriler set kayit_durumu = 'onay_bekliyor' where id = $1`, [M10]);
  o.sonuc('bekleyen kayıtta kayit_onay_bekliyor', hata(await uret(U.sahipA), 'kayit_onay_bekliyor'));
}

// ---------- Codex incelemesi: iç yardımcılar istemciye kapalı (izinler.sql son çalışınca) ----------
for (const imza of ['musteri_ayrinti_yaz(uuid,jsonb)', 'arac_ayrinti_yaz(uuid,jsonb)', 'musteri_uygulama_durumu(uuid,uuid)',
  'calisan_davet_eslesen(text,text)', 'calisan_davet_kod_ozeti(uuid,text)']) {
  const r = await o.q(`select has_function_privilege('authenticated', $1::regprocedure, 'execute') as e`, [imza]);
  o.sonuc(`authenticated ${imza} çağıramaz`, r[0].e === false);
}

o.bitir();
