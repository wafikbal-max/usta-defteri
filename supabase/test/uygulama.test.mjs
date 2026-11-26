// Task 2: uygulama (Repo sözleşmesi) fonksiyonları — dükkân, araç, müşteri. RLS ve yetki denetimleri.
import { kur } from './ortam.mjs';
import { U, D, M, A, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);

// B dükkânında müşteri + araç
const MB = '00000000-0000-0000-0000-0000000b1b01';
const AB = '00000000-0000-0000-0000-0000000b0001';
await o.q(`insert into musteriler (id, dukkan_id, ad, telefon) values ($1, $2, 'B Müşteri', '905550000101')`, [MB, D.B]);
await o.q(`insert into araclar (id, dukkan_id, plaka, marka, model, guncel_sahip_id) values ($1, $2, '34BB101', 'Fiat', 'Doblo', $3)`, [AB, D.B, MB]);
await o.q(`insert into arac_sahiplikleri (dukkan_id, arac_id, musteri_id) values ($1, $2, $3)`, [D.B, AB, MB]);

const hata = (r, anahtar) => new RegExp(anahtar).test(r.hata ?? '');
const cagir = (kullanici, fn, imza, ...p) => o.olarak(kullanici, `select ${fn}(${imza}) as s`, p);

// ---------- Başka dükkâna erişim ----------
o.sonuc('A üyesi araclari_listele(B) → yetki_yok', hata(await cagir(U.sahipA, 'araclari_listele', '$1::uuid', D.B), 'yetki_yok'));
o.sonuc('A üyesi arac_detay(B aracı) → yetki_yok', hata(await cagir(U.sahipA, 'arac_detay', '$1::uuid', AB), 'yetki_yok'));
o.sonuc('A üyesi musteri_guncelle(B müşterisi) → yetki_yok',
  hata(await cagir(U.sahipA, 'musteri_guncelle', `$1::uuid, '{"name":"X"}'::jsonb`, MB), 'yetki_yok'));
o.sonuc('A üyesi arac_guncelle(B aracı) → yetki_yok',
  hata(await cagir(U.sahipA, 'arac_guncelle', `$1::uuid, '{"km":5}'::jsonb`, AB), 'yetki_yok'));
o.sonuc('A üyesi sahip_degistir(B aracı) → yetki_yok',
  hata(await cagir(U.sahipA, 'sahip_degistir', `$1::uuid, jsonb_build_object('existingId', $2::text)`, AB, MB), 'yetki_yok'));
o.sonuc('A üyesi dukkan_getir(B) / musterileri_listele(B) → yetki_yok',
  hata(await cagir(U.sahipA, 'dukkan_getir', '$1::uuid', D.B), 'yetki_yok') &&
  hata(await cagir(U.sahipA, 'musterileri_listele', '$1::uuid', D.B), 'yetki_yok'));
o.sonuc('A üyesi arac_olustur(B) → yetki_yok',
  hata(await cagir(U.sahipA, 'arac_olustur', `$1::uuid, '{"plate":"06AA111","brand":"X","model":"Y","owner":{"create":{"name":"Z","phone":"905550000110","whatsappConsent":true}}}'::jsonb`, D.B), 'yetki_yok'));
o.sonuc('B\'ye dışarıdan müşteri yazılmadı', (await o.q(`select count(*)::int as n from musteriler where telefon = '905550000110'`))[0].n === 0);
o.sonuc('iç yardımcılar istemciden çağrılamaz (musteri_coz, musteri_bakiyesi)',
  !!(await o.olarak(U.sahipA, `select musteri_coz($1, '{"create":{"name":"Z","phone":"905550000111"}}'::jsonb)`, [D.B])).hata &&
  !!(await o.olarak(U.sahipA, `select musteri_bakiyesi($1)`, [MB])).hata);

// ---------- Müşteri hesabı ve anon ----------
for (const [ad, fn, imza, ...p] of [
  ['araclari_listele', 'araclari_listele', '$1::uuid', D.A],
  ['arac_detay', 'arac_detay', '$1::uuid', A.arac1],
  ['musteri_guncelle', 'musteri_guncelle', `$1::uuid, '{"name":"X"}'::jsonb`, M.m1A],
  ['musterileri_listele', 'musterileri_listele', '$1::uuid', D.A],
  ['dukkan_getir', 'dukkan_getir', '$1::uuid', D.A],
]) {
  o.sonuc(`müşteri hesabı ${ad} çağıramaz`, hata(await cagir(U.m1, fn, imza, ...p), 'yetki_yok'));
  const r = await o.anon(`select ${fn}(${imza.replace(/\$1::uuid/, '$1::uuid')}) as s`, p);
  o.sonuc(`anon ${ad} çağıramaz`, !!r.hata);
}

// ---------- Araç oluşturma ----------
const yeniArac = `{"plate":"42KLM777","brand":"Opel","model":"Astra","year":2015,"km":120000,
  "owner":{"create":{"name":"Hasan Test","phone":"905550000120","whatsappConsent":false}}}`;
const olustur = await cagir(U.sahipA, 'arac_olustur', '$1::uuid, $2::jsonb', D.A, yeniArac);
const arac = olustur.rows?.[0]?.s;
o.sonuc('arac_olustur Vehicle döner', arac?.plate === '42KLM777' && arac.year === 2015 && arac.km === 120000 && arac.vin === undefined, JSON.stringify(olustur));
const musteri = (await o.q(`select id, ad, telefon_whatsapp from musteriler where telefon = '905550000120'`))[0];
o.sonuc('arac_olustur müşteriyi de yazar', musteri?.ad === 'Hasan Test' && musteri.telefon_whatsapp === false);
const donemler = await o.q(`select musteri_id, bitis from arac_sahiplikleri where arac_id = $1`, [arac?.id]);
o.sonuc('arac_olustur açık sahiplik dönemi yazar', donemler.length === 1 && donemler[0].musteri_id === musteri?.id && donemler[0].bitis === null);
o.sonuc('currentOwnerId + ownerHistory', arac?.currentOwnerId === musteri?.id && arac.ownerHistory.length === 1 && arac.ownerHistory[0].to === null);
o.sonuc('tarihler ISO UTC (ms + Z)', /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(arac?.createdAt ?? ''));
const tekrar = await cagir(U.sahipA, 'arac_olustur', '$1::uuid, $2::jsonb', D.A, yeniArac.replace('905550000120', '905550000121'));
o.sonuc('aynı plaka ikinci kez → plaka_kayitli', hata(tekrar, 'plaka_kayitli'), JSON.stringify(tekrar));
o.sonuc('hatalı plakada ikinci kapı: gecersiz_bilgi',
  hata(await cagir(U.sahipA, 'arac_olustur', '$1::uuid, $2::jsonb', D.A, yeniArac.replace('42KLM777', 'abc')), 'gecersiz_bilgi'));
o.sonuc('aynı plaka başarısız denemede müşteri artığı bırakmaz',
  (await o.q(`select count(*)::int as n from musteriler where telefon = '905550000121'`))[0].n === 0);
o.sonuc('aynı telefon ikinci müşteri → telefon_kayitli',
  hata(await cagir(U.sahipA, 'arac_olustur', '$1::uuid, $2::jsonb', D.A, yeniArac.replace('42KLM777', '42KLM778')), 'telefon_kayitli'));
const mevcut = await cagir(U.sahipA, 'arac_olustur', '$1::uuid, $2::jsonb', D.A,
  JSON.stringify({ plate: '42NNN100', brand: 'Kia', model: 'Rio', owner: { existingId: M.m1A } }));
o.sonuc('mevcut müşteriyle araç açılır', mevcut.rows?.[0]?.s?.currentOwnerId === M.m1A, JSON.stringify(mevcut));
o.sonuc('başka dükkânın müşterisi sahip seçilemez → musteri_bulunamadi',
  hata(await cagir(U.sahipA, 'arac_olustur', '$1::uuid, $2::jsonb', D.A,
    JSON.stringify({ plate: '42NNN101', brand: 'Kia', model: 'Rio', owner: { existingId: MB } })), 'musteri_bulunamadi'));

// ---------- Okuma ----------
await o.q(`insert into cari_hareketler (dukkan_id, musteri_id, tur, tutar) values ($1, $2, 'borc', 500000), ($1, $2, 'odeme', 150000)`, [D.A, M.m1A]);
const liste = (await cagir(U.calisanA, 'araclari_listele', '$1::uuid', D.A)).rows?.[0]?.s ?? [];
const e1 = liste.find((x) => x.vehicle.id === A.arac1);
o.sonuc('araclari_listele: bakiye = borç - ödeme', e1?.balance === 350000, JSON.stringify(e1));
o.sonuc('araclari_listele: yalnız kendi dükkânı', liste.every((x) => x.vehicle.shopId === D.A) && !liste.some((x) => x.vehicle.id === AB));
o.sonuc('araclari_listele: açık iş yoksa openWorkOrder null', e1?.openWorkOrder === null);
const ara = async (q, plaka) => (await cagir(U.sahipA, 'araclari_listele', '$1::uuid, $2, $3', D.A, q, plaka)).rows?.[0]?.s ?? [];
o.sonuc('araclari_listele: plaka araması', (await ara('42abc', '42ABC')).length === 1);
o.sonuc('araclari_listele: ad araması (Türkçe)', (await ara('yılmaz', null)).length === 2 && (await ara('ahmet', null)).length === 2);
o.sonuc('araclari_listele: eşleşme yoksa boş', (await ara('zzz', 'ZZZ')).length === 0);

const plakayla = (await cagir(U.sahipA, 'arac_plakayla', '$1::uuid, $2', D.A, '42ABC123')).rows?.[0]?.s;
o.sonuc('arac_plakayla bulur', plakayla?.id === A.arac1);
o.sonuc('arac_plakayla yoksa null', (await cagir(U.sahipA, 'arac_plakayla', '$1::uuid, $2', D.A, '99ZZZ999')).rows?.[0]?.s === null);

const detay = (await cagir(U.sahipA, 'arac_detay', '$1::uuid', A.arac1)).rows?.[0]?.s;
o.sonuc('arac_detay: owner, ownerHistory, ownerBalance', detay?.owner?.id === M.m1A && detay.ownerHistory.length === 1
  && detay.ownerHistory[0].customer.id === M.m1A && detay.ownerBalance === 350000 && Array.isArray(detay.workOrders), JSON.stringify(detay));
o.sonuc('arac_detay yoksa null', (await cagir(U.sahipA, 'arac_detay', '$1::uuid', '00000000-0000-0000-0000-00000000ffff')).rows?.[0]?.s === null);

// ---------- Sahip değişimi ----------
const sd = await cagir(U.sahipA, 'sahip_degistir', `$1::uuid, jsonb_build_object('existingId', $2::text)`, A.arac1, M.m2A);
o.sonuc('sahip_degistir çalışır', !sd.hata, JSON.stringify(sd));
const detay2 = (await cagir(U.sahipA, 'arac_detay', '$1::uuid', A.arac1)).rows?.[0]?.s;
o.sonuc('sahip değişince dönem kapanır, yenisi açılır', detay2?.ownerHistory.length === 2
  && detay2.ownerHistory[0].to !== null && detay2.ownerHistory[1].to === null && detay2.owner.id === M.m2A);
o.sonuc('eski sahibin borcu yeni sahibe geçmez', detay2?.ownerBalance === 0);
o.sonuc('aynı sahibe devir → ayni_sahip',
  hata(await cagir(U.sahipA, 'sahip_degistir', `$1::uuid, jsonb_build_object('existingId', $2::text)`, A.arac1, M.m2A), 'ayni_sahip'));

// ---------- Güncelleme ----------
await cagir(U.calisanA, 'arac_guncelle', `$1::uuid, '{"km":90000,"year":null,"vin":"abc"}'::jsonb`, A.arac2);
const g = (await o.q(`select km, yil, sasi_no, marka from araclar where id = $1`, [A.arac2]))[0];
o.sonuc('arac_guncelle yalnız verilen alanları değiştirir', g.km === 90000 && g.yil === null && g.sasi_no === 'abc' && g.marka === 'Renault');
await cagir(U.calisanA, 'musteri_guncelle', `$1::uuid, '{"name":"Mehmet K.","whatsappConsent":false}'::jsonb`, M.m2A);
const mg = (await o.q(`select ad, telefon, telefon_whatsapp from musteriler where id = $1`, [M.m2A]))[0];
o.sonuc('musteri_guncelle yalnız verilen alanları değiştirir', mg.ad === 'Mehmet K.' && mg.telefon === '905550000002' && mg.telefon_whatsapp === false);
o.sonuc('musteri_guncelle: telefon başka müşteride → telefon_kayitli',
  hata(await cagir(U.calisanA, 'musteri_guncelle', `$1::uuid, '{"phone":"905550000001"}'::jsonb`, M.m2A), 'telefon_kayitli'));
o.sonuc('musteri_guncelle: hatalı telefon → gecersiz_bilgi',
  hata(await cagir(U.calisanA, 'musteri_guncelle', `$1::uuid, '{"phone":"123"}'::jsonb`, M.m2A), 'gecersiz_bilgi'));
const ml = (await cagir(U.calisanA, 'musterileri_listele', '$1::uuid', D.A)).rows?.[0]?.s ?? [];
o.sonuc('musterileri_listele: yalnız kendi dükkânı', ml.length >= 3 && ml.every((x) => x.shopId === D.A) && ml[0].whatsappConsent !== undefined);

// ---------- Dükkân ----------
const dk = (await cagir(U.calisanA, 'dukkan_getir', '$1::uuid', D.A)).rows?.[0]?.s;
o.sonuc('dukkan_getir: sayaç 0 → nextWorkOrderNo 1, boş alanlar metin', dk?.nextWorkOrderNo === 1 && dk.name === 'Ömer Usta' && dk.address === '' && dk.taxNo === '', JSON.stringify(dk));
await o.q(`update dukkanlar set is_emri_sayaci = 7, is_emri_yili = extract(year from (now() at time zone 'Europe/Istanbul'))::int where id = $1`, [D.A]);
o.sonuc('dukkan_getir: nextWorkOrderNo = sayaç + 1', (await cagir(U.calisanA, 'dukkan_getir', '$1::uuid', D.A)).rows?.[0]?.s?.nextWorkOrderNo === 8);
await o.q(`update dukkanlar set is_emri_yili = is_emri_yili - 1 where id = $1`, [D.A]);
o.sonuc('dukkan_getir: yıl değiştiyse 1', (await cagir(U.calisanA, 'dukkan_getir', '$1::uuid', D.A)).rows?.[0]?.s?.nextWorkOrderNo === 1);
o.sonuc('çalışan dukkan_guncelle yapamaz', hata(await cagir(U.calisanA, 'dukkan_guncelle', `$1::uuid, '{"name":"X"}'::jsonb`, D.A), 'yetki_yok'));
await cagir(U.sahipA, 'dukkan_guncelle', `$1::uuid, '{"name":"Ömer Oto","taxOffice":"Selçuk","taxNo":"123"}'::jsonb`, D.A);
const dk2 = (await cagir(U.sahipA, 'dukkan_getir', '$1::uuid', D.A)).rows?.[0]?.s;
o.sonuc('dukkan_guncelle: Shop alanları eşlenir', dk2?.name === 'Ömer Oto' && dk2.taxOffice === 'Selçuk' && dk2.taxNo === '123' && dk2.phone === '');

// ---------- Pasif abonelik ----------
await o.q(`update dukkanlar set abonelik_durumu = 'pasif' where id = $1`, [D.B]);
o.sonuc('pasif dükkânda araç oluşturma → abonelik_pasif',
  hata(await cagir(U.sahipB, 'arac_olustur', '$1::uuid, $2::jsonb', D.B,
    JSON.stringify({ plate: '34ZZ900', brand: 'X', model: 'Y', owner: { create: { name: 'Q', phone: '905550000130', whatsappConsent: true } } })), 'abonelik_pasif'));
o.sonuc('pasif dükkânda okuma çalışır', !(await cagir(U.sahipB, 'araclari_listele', '$1::uuid', D.B)).hata);

o.bitir();
