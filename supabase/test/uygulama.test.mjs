// Task 2–5: uygulama (Repo sözleşmesi) fonksiyonları — dükkân, araç, müşteri, iş emri, kalem, teklif, takip. RLS ve yetki denetimleri.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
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

// =====================================================================
// Task 3: iş emri ve atomik teslim
// =====================================================================
const yilNo = new Date().getFullYear(); // dükkân sayacı yukarıda geçen yıla çekildi: 1'den başlar
const ieAc = (k, arac, sikayet, km = null) => cagir(k, 'is_emri_ac', '$1::uuid, $2, $3::int', arac, sikayet, km);
const ac1 = await ieAc(U.sahipA, A.arac2, 'Fren sesi', 95000);
const wo1 = ac1.rows?.[0]?.s;
o.sonuc('is_emri_ac WorkOrder döner (numara sunucuda)', wo1?.no === `${yilNo}-0001` && wo1.status === 'kabul'
  && wo1.complaint === 'Fren sesi' && wo1.km === 95000 && wo1.readyAt === null && wo1.deliveredAt === null, JSON.stringify(ac1));
o.sonuc('is_emri_ac: müşteri = aracın açık dönem sahibi', wo1?.customerId === M.m2A);
o.sonuc('is_emri_ac: kabul durum geçmişi yazılır',
  (await o.q(`select durum from is_emri_durum_gecmisi where is_emri_id = $1`, [wo1?.id])).map((r) => r.durum).join() === 'kabul');
o.sonuc('is_emri_ac: km aracın km\'sini büyütür', (await o.q(`select km from araclar where id = $1`, [A.arac2]))[0].km === 95000);
const wo2 = (await ieAc(U.calisanA, A.arac2, 'Yağ', 1000)).rows?.[0]?.s;
o.sonuc('iki ardışık is_emri_ac farklı numara verir', wo2?.no === `${yilNo}-0002` && wo2.no !== wo1?.no, JSON.stringify(wo2));
o.sonuc('is_emri_ac: küçük km aracın km\'sini düşürmez', (await o.q(`select km from araclar where id = $1`, [A.arac2]))[0].km === 95000);
o.sonuc('B üyesi A aracına iş emri açamaz → yetki_yok', hata(await ieAc(U.sahipB, A.arac2, 'X'), 'yetki_yok'));
const dogrudan = await o.olarak(U.sahipA, `insert into is_emirleri (dukkan_id, no, arac_id, musteri_id) values ($1, 'X-9', $2, $3) returning id`, [D.A, A.arac2, M.m2A]);
o.sonuc('üye is_emirleri\'ne doğrudan insert yapamaz → dogrudan_is_emri_yok', hata(dogrudan, 'dogrudan_is_emri_yok'), JSON.stringify(dogrudan));

// Kalemler (Task 4 öncesi yönetici ekler): 0,25 × 10 kuruş → net 3, KDV 1, brüt 4 (src/domain/money.ts ile aynı)
const K = { k1: '00000000-0000-0000-0000-00000000f401', k2: '00000000-0000-0000-0000-00000000f402', k3: '00000000-0000-0000-0000-00000000f403' };
await o.q(`insert into is_emri_kalemleri (id, dukkan_id, is_emri_id, tur, aciklama, adet, birim_fiyat, kdv_orani, onayli, kaynak, olusturma) values
  ($1, $4, $5, 'parca', 'Conta', 0.25, 10, 20, true, 'disaridan', now() - interval '3 min'),
  ($2, $4, $5, 'parca', 'Balata', 1, 100000, 20, true, 'disaridan', now() - interval '2 min'),
  ($3, $4, $5, 'iscilik', 'Ek iş', 1, 50000, 20, false, null, now() - interval '1 min')`, [K.k1, K.k2, K.k3, D.A, wo1.id]);
await o.q(`insert into kalem_maliyetleri (kalem_id, dukkan_id, alis_fiyati) values ($1, $2, 60000)`, [K.k2, D.A]);
o.sonuc('kalem_brut küsuratlı adette uygulamayla aynı (0,25 × 10 → 4)',
  Number((await o.q(`select kalem_brut(0.25, 10, 20) as b`))[0].b) === 4);

const detayAl = async (k, ie) => cagir(k, 'is_emri_detay', '$1::uuid', ie);
const dCalisan = await detayAl(U.calisanA, wo1.id);
const dc = dCalisan.rows?.[0]?.s;
o.sonuc('kasa yetkisiz çalışan is_emri_detay açar, alış fiyatı yok', !dCalisan.hata && dc?.items.length === 3
  && dc.items.every((i) => i.purchasePrice === undefined && i.supplierId === undefined) && dc.movements.length === 0
  && dc.costVisible === false, JSON.stringify(dCalisan).slice(0, 400));
const ds = (await detayAl(U.sahipA, wo1.id)).rows?.[0]?.s;
o.sonuc('sahip is_emri_detay: alış fiyatı ve tam görünüm', ds?.items.find((i) => i.id === K.k2)?.purchasePrice === 60000
  && ds.costVisible === true && ds.shop.id === D.A && ds.vehicle.id === A.arac2 && ds.customer.id === M.m2A
  && ds.workOrder.id === wo1.id && Array.isArray(ds.quotes) && Array.isArray(ds.ledger) && Array.isArray(ds.approvals)
  && ds.trackingToken === null && typeof ds.customerBalance === 'number' && ds.items[0].id === K.k1 && ds.items[0].qty === 0.25,
  JSON.stringify(ds).slice(0, 400));
o.sonuc('B üyesi A\'nın is_emri_detay\'ını açamaz', hata(await detayAl(U.sahipB, wo1.id), 'yetki_yok'));
o.sonuc('müşteri hesabı is_emri_detay çağıramaz', hata(await detayAl(U.m2, wo1.id), 'yetki_yok'));
o.sonuc('is_emri_detay yoksa null', (await detayAl(U.sahipA, '00000000-0000-0000-0000-00000000ffff')).rows?.[0]?.s === null);
o.sonuc('anon is_emri_detay / is_emri_ac çağıramaz',
  !!(await o.anon(`select is_emri_detay($1::uuid)`, [wo1.id])).hata && !!(await o.anon(`select is_emri_ac($1::uuid, 'x', null)`, [A.arac2])).hata);

const acik = (await cagir(U.calisanA, 'acik_is_emirleri', '$1::uuid', D.A)).rows?.[0]?.s ?? [];
const a1 = acik.find((x) => x.workOrder.id === wo1.id);
o.sonuc('acik_is_emirleri: iş emri, araç, müşteri, kalemler', acik.length === 2 && a1?.vehicle.id === A.arac2
  && a1.customer.id === M.m2A && a1.items.length === 3 && a1.hasPendingQuote === false, JSON.stringify(acik).slice(0, 300));
o.sonuc('acik_is_emirleri(A) B üyesine kapalı', hata(await cagir(U.sahipB, 'acik_is_emirleri', '$1::uuid', D.A), 'yetki_yok'));

// Durum ve şikâyet
const durum = (k, ie, d) => cagir(k, 'is_emri_durum', '$1::uuid, $2', ie, d);
o.sonuc('is_emri_durum teslim kabul etmez → teslim_icin_teslim_et', hata(await durum(U.sahipA, wo1.id, 'teslim'), 'teslim_icin_teslim_et'));
o.sonuc('is_emri_durum onay_bekliyor\'a elle geçmez → durum_gecilemez', hata(await durum(U.sahipA, wo1.id, 'onay_bekliyor'), 'durum_gecilemez'));
o.sonuc('is_emri_durum aynı duruma → durum_gecilemez', hata(await durum(U.sahipA, wo1.id, 'kabul'), 'durum_gecilemez'));
o.sonuc('B üyesi is_emri_durum yapamaz', hata(await durum(U.sahipB, wo1.id, 'hazir'), 'yetki_yok'));
const dh = await durum(U.calisanA, wo1.id, 'hazir');
const h1 = (await o.q(`select durum, hazir_tarihi from is_emirleri where id = $1`, [wo1.id]))[0];
o.sonuc('is_emri_durum hazir: hazır tarihi + geçmiş', !dh.hata && h1.durum === 'hazir' && h1.hazir_tarihi !== null
  && (await o.q(`select count(*)::int as n from is_emri_durum_gecmisi where is_emri_id = $1 and durum = 'hazir'`, [wo1.id]))[0].n === 1, JSON.stringify(dh));
await cagir(U.calisanA, 'sikayet_guncelle', '$1::uuid, $2', wo2.id, '  Yağ değişimi ');
o.sonuc('sikayet_guncelle kırpıp yazar', (await o.q(`select sikayet from is_emirleri where id = $1`, [wo2.id]))[0].sikayet === 'Yağ değişimi');
o.sonuc('B üyesi sikayet_guncelle yapamaz', hata(await cagir(U.sahipB, 'sikayet_guncelle', '$1::uuid, $2', wo2.id, 'X'), 'yetki_yok'));

// Teslim: önce reddedilen denemeler hiçbir kayıt yazmaz
const teslim = (k, ie, tutar = null, yontem = null) => cagir(k, 'is_emri_teslim_et', '$1::uuid, $2::bigint, $3', ie, tutar, yontem);
const sayim = async (ie) => (await o.q(`select
  (select count(*)::int from cari_hareketler where is_emri_id = $1) as cari,
  (select count(*)::int from kasa_hareketleri where is_emri_id = $1) as kasa,
  (select durum from is_emirleri where id = $1) as durum,
  (select count(*)::int from is_emri_durum_gecmisi where is_emri_id = $1) as gecmis`, [ie]))[0];
const once = await sayim(wo1.id);
o.sonuc('B üyesi A\'nın iş emrini teslim edemez', hata(await teslim(U.sahipB, wo1.id), 'yetki_yok'));
const TK = '00000000-0000-0000-0000-00000000f4a1';
await o.q(`insert into teklifler (id, dukkan_id, is_emri_id, kalem_idler) values ($1, $2, $3, $4)`, [TK, D.A, wo1.id, [K.k3]]);
o.sonuc('bekleyen teklif varken teslim → bekleyen_teklif_var', hata(await teslim(U.sahipA, wo1.id, 50000, 'nakit'), 'bekleyen_teklif_var'));
o.sonuc('bekleyen teklif varken durum değişmez → bekleyen_teklif_var', hata(await durum(U.sahipA, wo1.id, 'serviste'), 'bekleyen_teklif_var'));
o.sonuc('acik_is_emirleri hasPendingQuote', (await cagir(U.sahipA, 'acik_is_emirleri', '$1::uuid', D.A)).rows?.[0]?.s
  .find((x) => x.workOrder.id === wo1.id)?.hasPendingQuote === true);
await o.q(`update teklifler set durum = 'reddedildi', karar_tarihi = now(), karar_yolu = 'usta' where id = $1`, [TK]);
o.sonuc('teslimde tutar 0 → tutar_gecersiz', hata(await teslim(U.sahipA, wo1.id, 0, 'nakit'), 'tutar_gecersiz'));
o.sonuc('teslimde eksi tutar → tutar_gecersiz', hata(await teslim(U.sahipA, wo1.id, -5, 'nakit'), 'tutar_gecersiz'));
o.sonuc('teslimde hatalı yöntem → odeme_yontemi_hatali', hata(await teslim(U.sahipA, wo1.id, 100, 'cek'), 'odeme_yontemi_hatali'));
o.sonuc('reddedilen teslimler hiçbir kayıt yazmadı', JSON.stringify(await sayim(wo1.id)) === JSON.stringify(once), JSON.stringify(await sayim(wo1.id)));

const TOKEN = 'T'.repeat(44);
await o.q(`insert into takip_linkleri (dukkan_id, token, is_emri_id) values ($1, $2, $3)`, [D.A, TOKEN, wo1.id]);
const tsl = await teslim(U.sahipA, wo1.id, 50000, 'nakit');
o.sonuc('is_emri_teslim_et çalışır', !tsl.hata, JSON.stringify(tsl));
const cari = await o.q(`select tur, tutar, yontem, musteri_id from cari_hareketler where is_emri_id = $1 order by tur`, [wo1.id]);
o.sonuc('teslim: borç = onaylı kalem brüt toplamı (4 + 120000), ödeme 50000', cari.length === 2
  && cari[0].tur === 'borc' && Number(cari[0].tutar) === 120004 && cari[0].musteri_id === M.m2A
  && cari[1].tur === 'odeme' && Number(cari[1].tutar) === 50000 && cari[1].yontem === 'nakit', JSON.stringify(cari));
const kasa = await o.q(`select k.yon, k.tutar, k.yontem, k.kategori, c.tur from kasa_hareketleri k join cari_hareketler c on c.id = k.cari_hareket_id where k.is_emri_id = $1`, [wo1.id]);
o.sonuc('teslim: tahsilat kasaya girer (giris/tahsilat, cariye bağlı)', kasa.length === 1 && kasa[0].yon === 'giris'
  && Number(kasa[0].tutar) === 50000 && kasa[0].yontem === 'nakit' && kasa[0].kategori === 'tahsilat' && kasa[0].tur === 'odeme', JSON.stringify(kasa));
const t1 = (await o.q(`select durum, teslim_tarihi, hazir_tarihi from is_emirleri where id = $1`, [wo1.id]))[0];
o.sonuc('teslim: durum + teslim tarihi + geçmiş', t1.durum === 'teslim' && t1.teslim_tarihi !== null
  && (await o.q(`select count(*)::int as n from is_emri_durum_gecmisi where is_emri_id = $1 and durum = 'teslim'`, [wo1.id]))[0].n === 1);
const link = (await o.q(`select (son_kullanma = teslim_tarihi + interval '30 days') as ok from takip_linkleri l join is_emirleri w on w.id = l.is_emri_id where l.token = $1`, [TOKEN]))[0];
o.sonuc('teslim: takip linki teslim + 30 gün geçerli', link?.ok === true);
o.sonuc('ikinci teslim → is_emri_kilitli', hata(await teslim(U.sahipA, wo1.id), 'is_emri_kilitli'));
o.sonuc('teslimden sonra sikayet_guncelle → is_emri_kilitli', hata(await cagir(U.sahipA, 'sikayet_guncelle', '$1::uuid, $2', wo1.id, 'X'), 'is_emri_kilitli'));
o.sonuc('teslimden sonra is_emri_durum → is_emri_kilitli', hata(await durum(U.sahipA, wo1.id, 'hazir'), 'is_emri_kilitli'));
o.sonuc('teslim edilen iş emri açık listede yok', !((await cagir(U.sahipA, 'acik_is_emirleri', '$1::uuid', D.A)).rows?.[0]?.s ?? [])
  .some((x) => x.workOrder.id === wo1.id));
const dt = (await detayAl(U.sahipA, wo1.id)).rows?.[0]?.s;
o.sonuc('is_emri_detay teslimden sonra: ledger (tarih sırası), bakiye, takip', dt?.ledger.length === 2 && dt.ledger[0].kind === 'borc'
  && dt.ledger[1].method === 'nakit' && dt.customerBalance === 70004 && dt.trackingToken === TOKEN
  && dt.quotes.length === 1 && dt.quotes[0].status === 'reddedildi' && dt.quotes[0].itemIds[0] === K.k3, JSON.stringify(dt?.ledger));
const t2 = await teslim(U.calisanA, wo2.id);
o.sonuc('toplam 0 ise teslimde borç yazılmaz', !t2.hata && (await sayim(wo2.id)).cari === 0 && (await sayim(wo2.id)).durum === 'teslim', JSON.stringify(t2));

// =====================================================================
// Task 4: kalemler, teklif ve takip bağlantısı
// =====================================================================
const woK = (await ieAc(U.sahipA, A.arac1, 'Debriyaj')).rows?.[0]?.s;
const woL = (await ieAc(U.sahipA, A.arac1, 'Başka iş')).rows?.[0]?.s;
const STOK = '00000000-0000-0000-0000-00000000f501';
const PARCACI = '00000000-0000-0000-0000-00000000f502';
await o.q(`insert into stok_kartlari (id, dukkan_id, ad, satis_fiyati) values ($1, $2, 'Yağ filtresi', 25000)`, [STOK, D.A]);
await o.q(`insert into stok_maliyetleri (stok_karti_id, dukkan_id, alis_fiyati) values ($1, $2, 15000)`, [STOK, D.A]);
await o.q(`insert into stok_hareketleri (dukkan_id, stok_karti_id, degisim, neden, birim_maliyet) values ($1, $2, 10, 'alis', 15000)`, [D.A, STOK]);
await o.q(`insert into parcacilar (id, dukkan_id, ad) values ($1, $2, 'Test Parçacı')`, [PARCACI, D.A]);

const kalemEkle = (k, bilgi) => cagir(k, 'kalem_ekle', '$1::jsonb', JSON.stringify(bilgi));
const stokMiktari = async () => Number((await o.q(`select coalesce(sum(degisim), 0) as m from stok_hareketleri where stok_karti_id = $1`, [STOK]))[0].m);

// Stoktan kalem: stok düşer, maliyet kartın alış fiyatı; silince geri gelir
const ks = await kalemEkle(U.sahipA, { workOrderId: woK.id, type: 'parca', source: 'stok', stockItemId: STOK, description: ' Yağ filtresi ', qty: 2, unitPrice: 25000 });
const kStok = ks.rows?.[0]?.s;
o.sonuc('kalem_ekle stoktan: WorkOrderItem döner', kStok?.workOrderId === woK.id && kStok.source === 'stok' && kStok.stockItemId === STOK
  && kStok.description === 'Yağ filtresi' && kStok.qty === 2 && kStok.vatRate === 20 && kStok.approved === true, JSON.stringify(ks));
o.sonuc('stoktan kalem: stok miktarı düşer (10 → 8)', await stokMiktari() === 8);
const hk = await o.q(`select degisim, neden, birim_maliyet, is_emri_id from stok_hareketleri where kalem_id = $1`, [kStok?.id]);
o.sonuc('stoktan kalem: is_emri hareketi, −adet, birim maliyet = kartın alış fiyatı', hk.length === 1 && Number(hk[0].degisim) === -2
  && hk[0].neden === 'is_emri' && Number(hk[0].birim_maliyet) === 15000 && hk[0].is_emri_id === woK.id, JSON.stringify(hk));
o.sonuc('stok_miktarlari da düşmüş görür',
  Number((await o.olarak(U.calisanA, `select miktar from stok_miktarlari($1) where stok_karti_id = $2`, [D.A, STOK])).rows?.[0]?.miktar) === 8);
await cagir(U.sahipA, 'kalem_guncelle', '$1::uuid, $2::jsonb', kStok.id, JSON.stringify({ qty: 3 }));
o.sonuc('kalem_guncelle adet 2 → 3: fark kadar çıkış (8 → 7)', await stokMiktari() === 7);
const silS = await cagir(U.sahipA, 'kalem_sil', '$1::uuid', kStok.id);
o.sonuc('kalem_sil: stok geri gelir (iade hareketiyle)', !silS.hata && await stokMiktari() === 10
  && (await o.q(`select count(*)::int as n from stok_hareketleri where stok_karti_id = $1 and neden = 'iade' and birim_maliyet = 15000`, [STOK]))[0].n === 1
  && (await o.q(`select count(*)::int as n from is_emri_kalemleri where id = $1`, [kStok.id]))[0].n === 0, JSON.stringify(silS));

// Dışarıdan + kasa: kasa çıkışı (parca_alis), maliyet kaydı
const kk = await kalemEkle(U.sahipA, { workOrderId: woK.id, type: 'parca', source: 'disaridan', description: 'Debriyaj seti', qty: 1.5, unitPrice: 650000,
  purchasePrice: 480001, purchasePayment: { mode: 'kasa', method: 'nakit' } });
const kKasa = kk.rows?.[0]?.s;
o.sonuc('kalem_ekle dışarıdan + kasa çalışır, alış fiyatı sahibe görünür', kKasa?.purchasePrice === 480001 && kKasa.source === 'disaridan', JSON.stringify(kk));
const kc = await o.q(`select yon, tutar, yontem, kategori, is_emri_id, aciklama from kasa_hareketleri where kalem_id = $1`, [kKasa?.id]);
o.sonuc('dışarıdan + kasa: kasa çıkışı = round(adet × alış), parca_alis', kc.length === 1 && kc[0].yon === 'cikis'
  && Number(kc[0].tutar) === 720002 && kc[0].yontem === 'nakit' && kc[0].kategori === 'parca_alis' && kc[0].is_emri_id === woK.id
  && kc[0].aciklama === `Debriyaj seti (${woK.no})`, JSON.stringify(kc));
o.sonuc('dışarıdan + kasa: kalem_maliyetleri yazılır',
  Number((await o.q(`select alis_fiyati from kalem_maliyetleri where kalem_id = $1`, [kKasa?.id]))[0]?.alis_fiyati) === 480001);
await cagir(U.sahipA, 'kalem_guncelle', '$1::uuid, $2::jsonb', kKasa.id, JSON.stringify({ qty: 2 }));
o.sonuc('kalem_guncelle: bağlı kasa çıkışı yeni tutara gelir',
  Number((await o.q(`select tutar from kasa_hareketleri where kalem_id = $1`, [kKasa.id]))[0].tutar) === 960002);

// Dışarıdan + borç: parçacı borcu
const kb = await kalemEkle(U.kasaciA, { workOrderId: woK.id, type: 'parca', description: 'Disk', qty: 2, unitPrice: 90000,
  purchasePrice: 60000, supplierId: PARCACI, purchasePayment: { mode: 'borc' } });
const kBorc = kb.rows?.[0]?.s;
const pb = await o.q(`select tur, tutar, parcaci_id from parcaci_hareketleri where kalem_id = $1`, [kBorc?.id]);
o.sonuc('dışarıdan + borç: parçacı borcu yazılır, kasa çıkışı yok', pb.length === 1 && pb[0].tur === 'borc' && Number(pb[0].tutar) === 120000
  && pb[0].parcaci_id === PARCACI && (await o.q(`select count(*)::int as n from kasa_hareketleri where kalem_id = $1`, [kBorc?.id]))[0].n === 0, JSON.stringify(kb));
o.sonuc('borçla alışta parçacı yoksa → parcaci_gerekli', hata(await kalemEkle(U.sahipA, { workOrderId: woK.id, type: 'parca', description: 'X', qty: 1,
  unitPrice: 1, purchasePrice: 1, purchasePayment: { mode: 'borc' } }), 'parcaci_gerekli'));
o.sonuc('ödemeli alışta alış fiyatı yoksa → alis_fiyati_gerekli', hata(await kalemEkle(U.sahipA, { workOrderId: woK.id, type: 'parca', description: 'X', qty: 1,
  unitPrice: 1, purchasePayment: { mode: 'kasa', method: 'nakit' } }), 'alis_fiyati_gerekli'));
o.sonuc('başka dükkânın parçacısı → parcaci_bulunamadi', hata(await kalemEkle(U.sahipA, { workOrderId: woK.id, type: 'parca', description: 'X', qty: 1,
  unitPrice: 1, supplierId: '00000000-0000-0000-0000-00000000ffff' }), 'parcaci_bulunamadi'));
o.sonuc('boş açıklama / sıfır adet / kesirli fiyat → anahtarlı hata',
  hata(await kalemEkle(U.sahipA, { workOrderId: woK.id, type: 'iscilik', description: ' ', qty: 1, unitPrice: 1 }), 'aciklama_gerekli')
  && hata(await kalemEkle(U.sahipA, { workOrderId: woK.id, type: 'iscilik', description: 'X', qty: 0, unitPrice: 1 }), 'adet_gecersiz')
  && hata(await kalemEkle(U.sahipA, { workOrderId: woK.id, type: 'iscilik', description: 'X', qty: 1, unitPrice: 1.5 }), 'fiyat_gecersiz')
  && hata(await kalemEkle(U.sahipA, { workOrderId: woK.id, type: 'parca', source: 'stok', description: 'X', qty: 1, unitPrice: 1 }), 'stok_secilmeli'));

// Kasa yetkisiz çalışan
const sayKalem = async () => (await o.q(`select count(*)::int as n from is_emri_kalemleri where is_emri_id = $1`, [woK.id]))[0].n;
const kalemSayisi = await sayKalem();
o.sonuc('kasa yetkisiz çalışan dışarıdan alış fiyatlı kalem ekleyemez → kasa_yetkisi_yok', hata(await kalemEkle(U.calisanA, { workOrderId: woK.id,
  type: 'parca', description: 'Y', qty: 1, unitPrice: 100, purchasePrice: 50, purchasePayment: { mode: 'kasa', method: 'nakit' } }), 'kasa_yetkisi_yok'));
o.sonuc('kasa yetkisiz çalışan parçacı seçemez → kasa_yetkisi_yok', hata(await kalemEkle(U.calisanA, { workOrderId: woK.id,
  type: 'parca', description: 'Y', qty: 1, unitPrice: 100, supplierId: PARCACI }), 'kasa_yetkisi_yok'));
o.sonuc('reddedilen çalışan denemeleri kalem yazmadı', await sayKalem() === kalemSayisi);
const kcs = await kalemEkle(U.calisanA, { workOrderId: woK.id, type: 'iscilik', description: 'İşçilik', qty: 1, unitPrice: 300000 });
o.sonuc('kasa yetkisiz çalışan işçilik ekler', kcs.rows?.[0]?.s?.type === 'iscilik' && kcs.rows[0].s.source === undefined, JSON.stringify(kcs));
const kcst = await kalemEkle(U.calisanA, { workOrderId: woK.id, type: 'parca', source: 'stok', stockItemId: STOK, description: 'Filtre', qty: 1, unitPrice: 25000 });
o.sonuc('kasa yetkisiz çalışan stoktan parça kullanır (maliyet kartın fiyatı)', !kcst.hata && await stokMiktari() === 9, JSON.stringify(kcst));
const gc = await cagir(U.calisanA, 'kalem_guncelle', '$1::uuid, $2::jsonb', kKasa.id,
  JSON.stringify({ description: 'Debriyaj seti', qty: 2, unitPrice: 700000, purchasePrice: null, supplierId: null }));
o.sonuc('kasa yetkisiz çalışan kalemi düzenler; görmediği alış fiyatı silinmez', !gc.hata
  && Number((await o.q(`select alis_fiyati from kalem_maliyetleri where kalem_id = $1`, [kKasa.id]))[0]?.alis_fiyati) === 480001
  && Number((await o.q(`select birim_fiyat from is_emri_kalemleri where id = $1`, [kKasa.id]))[0].birim_fiyat) === 700000, JSON.stringify(gc));
o.sonuc('kasa yetkisiz çalışan alış fiyatı yazamaz → kasa_yetkisi_yok',
  hata(await cagir(U.calisanA, 'kalem_guncelle', '$1::uuid, $2::jsonb', kKasa.id, JSON.stringify({ purchasePrice: 1 })), 'kasa_yetkisi_yok'));
const maliyetDurumu = async () => JSON.stringify(await o.q(`select
  (select alis_fiyati::text from kalem_maliyetleri where kalem_id = $1) as kasa_maliyet,
  (select tutar::text from kasa_hareketleri where kalem_id = $1) as kasa_tutar,
  (select alis_fiyati::text || '/' || parcaci_id from kalem_maliyetleri where kalem_id = $2) as borc_maliyet,
  (select tutar::text from parcaci_hareketleri where kalem_id = $2) as borc_tutar,
  (select string_agg(tur || ':' || coalesce(kaynak, '-'), ',' order by id) from is_emri_kalemleri where id in ($1, $2)) as turler`, [kKasa.id, kBorc.id]));
const maliyetOnce = await maliyetDurumu();
o.sonuc('kasa yetkisiz çalışan maliyetli kalemi stoğa çeviremez → kasa_yetkisi_yok',
  hata(await cagir(U.calisanA, 'kalem_guncelle', '$1::uuid, $2::jsonb', kKasa.id, JSON.stringify({ source: 'stok', stockItemId: STOK })), 'kasa_yetkisi_yok'));
o.sonuc('kasa yetkisiz çalışan maliyetli kalemi işçiliğe çeviremez → kasa_yetkisi_yok',
  hata(await cagir(U.calisanA, 'kalem_guncelle', '$1::uuid, $2::jsonb', kKasa.id, JSON.stringify({ type: 'iscilik', source: null })), 'kasa_yetkisi_yok')
  && hata(await cagir(U.calisanA, 'kalem_guncelle', '$1::uuid, $2::jsonb', kBorc.id, JSON.stringify({ type: 'iscilik' })), 'kasa_yetkisi_yok'));
o.sonuc('reddedilen tür/kaynak değişikliği maliyet, kasa ve parçacı kaydına dokunmadı', await maliyetDurumu() === maliyetOnce
  && maliyetOnce.includes('"kasa_maliyet":"480001"') && maliyetOnce.includes('"borc_tutar":"120000"'), maliyetOnce);

// Yetki ve kilit
o.sonuc('teslim edilmiş iş emrine kalem eklenemez → is_emri_kilitli',
  hata(await kalemEkle(U.sahipA, { workOrderId: wo1.id, type: 'iscilik', description: 'X', qty: 1, unitPrice: 1 }), 'is_emri_kilitli'));
o.sonuc('teslim edilmiş iş emrinin kalemi silinemez / düzenlenemez → is_emri_kilitli',
  hata(await cagir(U.sahipA, 'kalem_sil', '$1::uuid', K.k2), 'is_emri_kilitli')
  && hata(await cagir(U.sahipA, 'kalem_guncelle', '$1::uuid, $2::jsonb', K.k2, '{"qty":5}'), 'is_emri_kilitli'));
o.sonuc('B üyesi A iş emrine kalem ekleyemez / silemez → yetki_yok',
  hata(await kalemEkle(U.sahipB, { workOrderId: woK.id, type: 'iscilik', description: 'X', qty: 1, unitPrice: 1 }), 'yetki_yok')
  && hata(await cagir(U.sahipB, 'kalem_sil', '$1::uuid', kKasa.id), 'yetki_yok'));
o.sonuc('A iş emrine B dükkânının stok kartı yazılamaz', !!(await kalemEkle(U.sahipA, { workOrderId: woK.id, type: 'parca', source: 'stok',
  stockItemId: '00000000-0000-0000-0000-00000000ffff', description: 'X', qty: 1, unitPrice: 1 })).hata);
o.sonuc('kalem yoksa → kalem_bulunamadi', hata(await cagir(U.sahipA, 'kalem_sil', '$1::uuid', '00000000-0000-0000-0000-00000000ffff'), 'kalem_bulunamadi'));

// Teklif
const tKalemler = [kKasa.id, kBorc.id];
o.sonuc('boş teklif → teklif_bos', hata(await cagir(U.sahipA, 'teklif_olustur', '$1::uuid, $2::uuid[]', woK.id, []), 'teklif_bos'));
o.sonuc('başka iş emrinin kalemiyle teklif → kalem_bulunamadi',
  hata(await cagir(U.sahipA, 'teklif_olustur', '$1::uuid, $2::uuid[]', woL.id, tKalemler), 'kalem_bulunamadi'));
const to = await cagir(U.calisanA, 'teklif_olustur', '$1::uuid, $2::uuid[]', woK.id, tKalemler);
const teklif = to.rows?.[0]?.s;
o.sonuc('teklif_olustur Quote döner', teklif?.status === 'bekliyor' && teklif.workOrderId === woK.id && teklif.itemIds.join() === tKalemler.join()
  && teklif.decidedAt === null && teklif.decidedVia === null, JSON.stringify(to));
const tw = (await o.q(`select durum, hazir_tarihi from is_emirleri where id = $1`, [woK.id]))[0];
o.sonuc('teklif: kalemler onaysız, iş emri onay_bekliyor + geçmiş', tw.durum === 'onay_bekliyor'
  && (await o.q(`select count(*)::int as n from is_emri_kalemleri where id = any($1) and not onayli`, [tKalemler]))[0].n === 2
  && (await o.q(`select count(*)::int as n from is_emri_durum_gecmisi where is_emri_id = $1 and durum = 'onay_bekliyor'`, [woK.id]))[0].n === 1);
o.sonuc('ikinci bekleyen teklif → teklif_var', hata(await cagir(U.sahipA, 'teklif_olustur', '$1::uuid, $2::uuid[]', woK.id, [kKasa.id]), 'teklif_var'));
o.sonuc('bekleyen teklifteki kalem silinemez → kalem_teklifte', hata(await cagir(U.sahipA, 'kalem_sil', '$1::uuid', kKasa.id), 'kalem_teklifte'));

// Takip bağlantısı
const tl1 = (await cagir(U.calisanA, 'takip_linki_olustur', '$1::uuid', woK.id)).rows?.[0]?.s;
const tl2 = (await cagir(U.sahipA, 'takip_linki_olustur', '$1::uuid', woK.id)).rows?.[0]?.s;
o.sonuc('takip_linki_olustur: geçerli bağlantı varsa aynısını döner', typeof tl1 === 'string' && tl1.length >= 40 && tl1 === tl2);
const tlL = (await cagir(U.sahipA, 'takip_linki_olustur', '$1::uuid', woL.id)).rows?.[0]?.s;
const gor = (await o.anon(`select takip_goruntule($1) as v`, [tl1])).rows?.[0]?.v;
const gorMetin = JSON.stringify(gor ?? {});
o.sonuc('takip_goruntule görünüm alanlarını döner', gor?.workOrder?.no === woK.no && gor.shop?.name === 'Ömer Oto' && gor.vehicle?.plate === '42ABC123'
  && gor.items?.length === 4 && gor.quotes?.length === 1 && Array.isArray(gor.logs) && Array.isArray(gor.ledger) && gor.customer?.name === 'Mehmet K.', gorMetin.slice(0, 500));
o.sonuc('takip_goruntule: maliyet, parçacı, müşteri telefonu, iç kimlikler yok',
  !/purchase|alis|supplier|parcaci|cost|maliyet|customerId|shopId|vehicleId/i.test(gorMetin) && !gorMetin.includes('905550000002')
  && !gorMetin.includes(D.A) && !gorMetin.includes(M.m2A), gorMetin.slice(0, 500));

const karar = (tok, tk, k = 'onaylandi', ua = 'TestTarayıcı/1.0') =>
  o.anon(`select takip_teklif_karari($1, $2::uuid, $3, $4) as s`, [tok, tk, k, ua]);
o.sonuc('anon takip_teklif_karari yanlış token → takip_gecersiz', hata(await karar('Y'.repeat(44), teklif.id), 'takip_gecersiz'));
o.sonuc('başka iş emrinin token\'ıyla teklif onaylanamaz → teklif_bulunamadi', hata(await karar(tlL, teklif.id), 'teklif_bulunamadi'));
o.sonuc('geçersiz karar → gecersiz_bilgi', hata(await karar(tl1, teklif.id, 'belki'), 'gecersiz_bilgi'));
o.sonuc('reddedilen denemeler teklife dokunmadı', (await o.q(`select durum from teklifler where id = $1`, [teklif.id]))[0].durum === 'bekliyor');
const kr = await karar(tl1, teklif.id);
const onay = kr.rows?.[0]?.s;
o.sonuc('anon doğru token → onay kaydı (müşteri bağlantısı)', onay?.decidedVia === 'musteri_link' && onay.decision === 'onaylandi'
  && onay.userAgent === 'TestTarayıcı/1.0' && onay.quoteId === teklif.id && onay.workOrderId === woK.id
  && onay.consentText.startsWith(`İş emri ${woK.no}, plaka 42ABC123\n- Debriyaj seti (2 adet): `), JSON.stringify(kr));
o.sonuc('onay: kalemler onaylı, teklif kapalı, iş emri serviste', (await o.q(`select count(*)::int as n from is_emri_kalemleri where id = any($1) and onayli`, [tKalemler]))[0].n === 2
  && (await o.q(`select durum, karar_yolu from teklifler where id = $1`, [teklif.id]))[0].karar_yolu === 'musteri_link'
  && (await o.q(`select durum from is_emirleri where id = $1`, [woK.id]))[0].durum === 'serviste');
o.sonuc('ikinci karar → teklif_kapali', hata(await karar(tl1, teklif.id, 'reddedildi'), 'teklif_kapali'));

// Usta kararı: reddedilen stok kalemi stoğa iade
const kst2 = (await kalemEkle(U.sahipA, { workOrderId: woK.id, type: 'parca', source: 'stok', stockItemId: STOK, description: 'Filtre 2', qty: 2, unitPrice: 25000 })).rows?.[0]?.s;
const t2q = (await cagir(U.sahipA, 'teklif_olustur', '$1::uuid, $2::uuid[]', woK.id, [kst2.id, kst2.id])).rows?.[0]?.s;
o.sonuc('teklif_olustur aynı kalemi bir kez yazar', t2q?.itemIds.length === 1 && t2q.itemIds[0] === kst2.id, JSON.stringify(t2q));
o.sonuc('teklifteki stok kalemi stoğu tutmaya devam eder (9 → 7)', await stokMiktari() === 7);
o.sonuc('B üyesi teklif_karari_usta yapamaz → yetki_yok', hata(await cagir(U.sahipB, 'teklif_karari_usta', `$1::uuid, 'reddedildi', ''`, t2q.id), 'yetki_yok'));
const ku = await cagir(U.calisanA, 'teklif_karari_usta', `$1::uuid, 'reddedildi', 'UstaTel'`, t2q.id);
o.sonuc('usta reddi: stok iade (7 → 9), onay kaydı usta', !ku.hata && await stokMiktari() === 9
  && (await o.q(`select karar_yolu, karar, kullanici_bilgisi from onay_kayitlari where teklif_id = $1`, [t2q.id]))
    .map((r) => [r.karar_yolu, r.karar, r.kullanici_bilgisi].join()).join() === 'usta,reddedildi,UstaTel', JSON.stringify(ku));
o.sonuc('kararlı teklif yeniden karara bağlanamaz → teklif_sonuclanmis',
  hata(await cagir(U.sahipA, 'teklif_karari_usta', `$1::uuid, 'onaylandi', ''`, t2q.id), 'teklif_sonuclanmis'));
await cagir(U.sahipA, 'kalem_guncelle', '$1::uuid, $2::jsonb', kst2.id, JSON.stringify({ qty: 5 }));
o.sonuc('reddedilmiş stok kalemi düzenlenince stok tutmaz', await stokMiktari() === 9);

// Süresi dolan ve iptal edilen bağlantı
const t3q = (await cagir(U.sahipA, 'teklif_olustur', '$1::uuid, $2::uuid[]', woK.id, [kcs.rows[0].s.id])).rows?.[0]?.s;
await o.q(`update takip_linkleri set son_kullanma = now() - interval '1 minute' where token = $1`, [tl1]);
o.sonuc('süresi dolan bağlantı: takip_goruntule null', (await o.anon(`select takip_goruntule($1) as v`, [tl1])).rows?.[0]?.v === null);
o.sonuc('süresi dolan bağlantıyla karar → takip_gecersiz', hata(await karar(tl1, t3q.id), 'takip_gecersiz'));
await o.q(`update takip_linkleri set son_kullanma = null where token = $1`, [tl1]);
o.sonuc('B üyesi takip_linki_iptal yapamaz', hata(await cagir(U.sahipB, 'takip_linki_iptal', '$1::uuid', woK.id), 'yetki_yok'));
await cagir(U.calisanA, 'takip_linki_iptal', '$1::uuid', woK.id);
o.sonuc('iptal edilen bağlantı: görünüm null, karar → takip_gecersiz', (await o.anon(`select takip_goruntule($1) as v`, [tl1])).rows?.[0]?.v === null
  && hata(await karar(tl1, t3q.id), 'takip_gecersiz'));
const tl3 = (await cagir(U.sahipA, 'takip_linki_olustur', '$1::uuid', woK.id)).rows?.[0]?.s;
o.sonuc('iptalden sonra yeni token üretilir', typeof tl3 === 'string' && tl3 !== tl1);
const tlTeslim = (await cagir(U.sahipA, 'takip_linki_olustur', '$1::uuid', wo2.id)).rows?.[0]?.s;
o.sonuc('teslim edilmiş iş emrinde yeni bağlantı teslim + 30 gün geçerli',
  (await o.q(`select (l.son_kullanma = w.teslim_tarihi + interval '30 days') as ok from takip_linkleri l join is_emirleri w on w.id = l.is_emri_id where l.token = $1`, [tlTeslim]))[0]?.ok === true);

// anon yalnız takip_goruntule ve takip_teklif_karari çağırır
for (const [ad, sql, p] of [
  ['kalem_ekle', `select kalem_ekle($1::jsonb)`, [JSON.stringify({ workOrderId: woK.id, type: 'iscilik', description: 'X', qty: 1, unitPrice: 1 })]],
  ['kalem_guncelle', `select kalem_guncelle($1::uuid, '{}'::jsonb)`, [kKasa.id]],
  ['kalem_sil', `select kalem_sil($1::uuid)`, [kKasa.id]],
  ['teklif_olustur', `select teklif_olustur($1::uuid, '{}'::uuid[])`, [woK.id]],
  ['teklif_karari_usta', `select teklif_karari_usta($1::uuid, 'onaylandi', '')`, [t3q.id]],
  ['takip_linki_olustur', `select takip_linki_olustur($1::uuid)`, [woK.id]],
  ['takip_linki_iptal', `select takip_linki_iptal($1::uuid)`, [woK.id]],
]) o.sonuc(`anon ${ad} çağıramaz`, !!(await o.anon(sql, p)).hata);
o.sonuc('iç yardımcılar istemciden çağrılamaz (kalem_stok_esitle, teklif_onay_metni, onay_tl)',
  !!(await o.olarak(U.sahipA, `select onay_tl(100)`)).hata &&
  !!(await o.olarak(U.sahipA, `select kalem_stok_esitle($1, $2, $3, null, 0)`, [kKasa.id, D.A, woK.id])).hata
  && !!(await o.olarak(U.sahipA, `select teklif_onay_metni($1)`, [t3q.id])).hata);

// ---------- Task 5: cari, borçlular, mesaj şablonları ----------
const ts = readFileSync(fileURLToPath(new URL('../../src/data/defaultTemplates.ts', import.meta.url)), 'utf8');
const tsAnahtarlar = [...ts.matchAll(/key: '([a-z_]+)'/g)].map((m) => m[1]);
const sablonlar = (await cagir(U.sahipA, 'sablonlari_listele', '$1::uuid', D.A)).rows?.[0]?.s ?? [];
o.sonuc('yeni dükkânda 6 şablon, anahtarlar defaultTemplates.ts ile aynı ve aynı sırada',
  tsAnahtarlar.length === 6 && JSON.stringify(sablonlar.map((s) => s.key)) === JSON.stringify(tsAnahtarlar), JSON.stringify(sablonlar.map((s) => s.key)));
o.sonuc('şablon başlığı ve gövdesi dolu', sablonlar.length === 6 && sablonlar.every((s) => s.title && s.body && s.shopId === D.A && s.createdAt && s.updatedAt));
o.sonuc('A üyesi sablonlari_listele(B) → yetki_yok', hata(await cagir(U.sahipA, 'sablonlari_listele', '$1::uuid', D.B), 'yetki_yok'));
const sg = await cagir(U.calisanA, 'sablon_guncelle', `$1::uuid, 'borc_hatirlatma', '{"body":"Yeni {musteri}"}'::jsonb`, D.A);
o.sonuc('çalışan şablon günceller (başlık dokunulmaz)', !sg.hata && (await o.q(`select baslik, govde from mesaj_sablonlari where dukkan_id = $1 and anahtar = 'borc_hatirlatma'`, [D.A]))[0].govde === 'Yeni {musteri}', JSON.stringify(sg));
o.sonuc('boş gövde → mesaj_bos', hata(await cagir(U.sahipA, 'sablon_guncelle', `$1::uuid, 'borc_hatirlatma', '{"body":"  "}'::jsonb`, D.A), 'mesaj_bos'));
o.sonuc('olmayan şablon → sablon_bulunamadi', hata(await cagir(U.sahipA, 'sablon_guncelle', `$1::uuid, 'yok', '{"body":"x"}'::jsonb`, D.A), 'sablon_bulunamadi'));
o.sonuc('B üyesi A şablonunu güncelleyemez', hata(await cagir(U.sahipB, 'sablon_guncelle', `$1::uuid, 'arac_hazir', '{"body":"x"}'::jsonb`, D.A), 'yetki_yok'));
o.sonuc('dükkân başına şablonlar ayrı (B şablonu değişmedi)',
  (await o.q(`select govde from mesaj_sablonlari where dukkan_id = $1 and anahtar = 'borc_hatirlatma'`, [D.B]))[0].govde !== 'Yeni {musteri}');

const mk = await cagir(U.calisanA, 'mesaj_kaydet', `$1::jsonb`, JSON.stringify({ customerId: M.m1A, templateKey: 'arac_hazir', text: 'Merhaba' }));
const mj = mk.rows?.[0]?.s;
o.sonuc('mesaj_kaydet MessageLog döner', mj?.customerId === M.m1A && mj.templateKey === 'arac_hazir' && mj.text === 'Merhaba' && mj.shopId === D.A && mj.workOrderId === undefined, JSON.stringify(mk));
o.sonuc('B üyesi A müşterisine mesaj kaydedemez', hata(await cagir(U.sahipB, 'mesaj_kaydet', `$1::jsonb`, JSON.stringify({ customerId: M.m1A, templateKey: 'arac_hazir', text: 'x' })), 'yetki_yok'));

// Ödeme: kasa açıklaması müşteri adı (Dexie ile aynı); kasa yetkisiz çalışan tahsilat alabilir ama silemez
const odeme = (k, m, tutar, yontem = 'nakit', ie = null, tarih = null) =>
  cagir(k, 'odeme_ekle', '$1::uuid, $2::bigint, $3, $4::uuid, $5::timestamptz', m, tutar, yontem, ie, tarih);
const od1 = await odeme(U.calisanA, M.m1A, 70000, 'kart');
const odj = od1.rows?.[0]?.s;
o.sonuc('kasa yetkisiz çalışan odeme_ekle yapabilir: LedgerEntry döner', !od1.hata && odj?.kind === 'odeme' && odj.amount === 70000 && odj.method === 'kart'
  && odj.customerId === M.m1A && odj.note === undefined, JSON.stringify(od1));
const ka1 = (await o.q(`select aciklama, kategori, yon, tutar from kasa_hareketleri where cari_hareket_id = $1`, [odj?.id]))[0];
o.sonuc('odeme_ekle: kasa girişi müşteri adıyla', ka1?.aciklama === 'Ahmet Yılmaz' && ka1.kategori === 'tahsilat' && ka1.yon === 'giris' && Number(ka1.tutar) === 70000, JSON.stringify(ka1));
o.sonuc('odeme_ekle: tutar 0 → tutar_gecersiz', hata(await odeme(U.sahipA, M.m1A, 0), 'tutar_gecersiz'));
o.sonuc('odeme_ekle: hatalı yöntem → odeme_yontemi_hatali', hata(await odeme(U.sahipA, M.m1A, 100, 'cek'), 'odeme_yontemi_hatali'));
o.sonuc('B üyesi A müşterisine odeme_ekle yapamaz', hata(await odeme(U.sahipB, M.m1A, 100), 'yetki_yok'));
o.sonuc('olmayan müşteri → musteri_bulunamadi', hata(await odeme(U.sahipA, '00000000-0000-0000-0000-00000000ffff', 100), 'musteri_bulunamadi'));
const odT = (await odeme(U.sahipA, M.m1A, 1000, 'nakit', null, '2020-03-01T10:00:00.000Z')).rows?.[0]?.s;
o.sonuc('odeme_ekle: verilen tarih cariye ve kasaya yazılır', odT?.date === '2020-03-01T10:00:00.000Z'
  && (await o.q(`select iso(tarih) as t from kasa_hareketleri where cari_hareket_id = $1`, [odT?.id]))[0].t === '2020-03-01T10:00:00.000Z', JSON.stringify(odT));

// Teslimde tahsilat: kasa yetkisiz çalışan alabilir; açıklama müşteri adı
const woC = (await ieAc(U.calisanA, A.arac1, 'Fren')).rows?.[0]?.s;
await o.q(`insert into is_emri_kalemleri (dukkan_id, is_emri_id, tur, aciklama, adet, birim_fiyat, kdv_orani, onayli) values ($1, $2, 'iscilik', 'İşçilik', 1, 10000, 20, true)`, [D.A, woC.id]);
const tC = await teslim(U.calisanA, woC.id, 5000, 'havale');
const kaC = (await o.q(`select aciklama from kasa_hareketleri where is_emri_id = $1`, [woC.id]))[0];
o.sonuc('kasa yetkisiz çalışan tahsilatlı teslim yapabilir; kasa açıklaması müşteri adı', !tC.hata && kaC?.aciklama === (await o.q(`select ad from musteriler where id = $1`, [woC.customerId]))[0].ad, JSON.stringify(tC));
o.sonuc('wo1 teslim tahsilatı da müşteri adıyla', (await o.q(`select k.aciklama = m.ad as ok from kasa_hareketleri k join is_emirleri w on w.id = k.is_emri_id join musteriler m on m.id = w.musteri_id where w.id = $1`, [wo1.id]))[0].ok === true);

// musteri_cari ve borclular
const mc = (await cagir(U.calisanA, 'musteri_cari', '$1::uuid', M.m1A)).rows?.[0]?.s ?? [];
o.sonuc('musteri_cari: tarih sırasıyla LedgerEntry listesi', mc.length >= 4 && mc.every((l) => l.customerId === M.m1A && l.kind && l.amount > 0)
  && mc.map((l) => l.date).join() === [...mc.map((l) => l.date)].sort().join(), JSON.stringify(mc).slice(0, 300));
o.sonuc('B üyesi musteri_cari(A müşterisi) → yetki_yok', hata(await cagir(U.sahipB, 'musteri_cari', '$1::uuid', M.m1A), 'yetki_yok'));
await o.q(`insert into cari_hareketler (dukkan_id, musteri_id, tur, tutar) values ($1, $2, 'borc', 99900)`, [D.B, MB]);
const bl = await cagir(U.calisanA, 'borclular', '$1::uuid', D.A);
const bls = bl.rows?.[0]?.s ?? [];
o.sonuc('borclular: yalnız bakiyesi > 0 olanlar, bakiyeye göre azalan', !bl.hata && bls.length >= 2
  && bls.every((b) => b.balance > 0) && bls.map((b) => b.balance).join() === [...bls.map((b) => b.balance)].sort((a, b) => b - a).join(), JSON.stringify(bl).slice(0, 300));
const blM1 = bls.find((b) => b.customer.id === M.m1A);
o.sonuc('borclular: müşteri, araçlar ve yalnız bu müşterinin cari kayıtları', blM1?.vehicles.some((v) => v.id === A.arac1)
  && blM1.ledger.length >= 4 && blM1.ledger.every((l) => l.customerId === M.m1A), JSON.stringify(blM1).slice(0, 300));
o.sonuc('borclular(A) B dükkânının müşterisini döndürmez', !bls.some((b) => b.customer.id === MB) && !JSON.stringify(bls).includes('B Müşteri'));
o.sonuc('A üyesi borclular(B) → yetki_yok', hata(await cagir(U.sahipA, 'borclular', '$1::uuid', D.B), 'yetki_yok'));
o.sonuc('B üyesi kendi borçlusunu görür', (await cagir(U.sahipB, 'borclular', '$1::uuid', D.B)).rows?.[0]?.s?.[0]?.customer.id === MB);

// odeme_sil: yalnız kasa yetkisi olan siler; kasa girişi de gider
const odSil = (k, id) => cagir(k, 'odeme_sil', '$1::uuid', id);
o.sonuc('kasa yetkisiz çalışan odeme_sil yapamaz → kasa_yetkisi_yok', hata(await odSil(U.calisanA, odj.id), 'kasa_yetkisi_yok'));
o.sonuc('reddedilen silme hiçbir şeyi silmedi', (await o.q(`select count(*)::int as n from cari_hareketler where id = $1`, [odj.id]))[0].n === 1
  && (await o.q(`select count(*)::int as n from kasa_hareketleri where cari_hareket_id = $1`, [odj.id]))[0].n === 1);
o.sonuc('B üyesi odeme_sil yapamaz → yetki_yok', hata(await odSil(U.sahipB, odj.id), 'yetki_yok'));
const borcId = (await o.q(`select id from cari_hareketler where is_emri_id = $1 and tur = 'borc'`, [wo1.id]))[0].id;
o.sonuc('borç kaydı silinemez → sadece_odeme_silinir', hata(await odSil(U.sahipA, borcId), 'sadece_odeme_silinir'));
o.sonuc('olmayan ödeme → odeme_bulunamadi', hata(await odSil(U.sahipA, '00000000-0000-0000-0000-00000000ffff'), 'odeme_bulunamadi'));
const sil = await odSil(U.kasaciA, odj.id);
o.sonuc('kasa yetkili çalışan ödemeyi siler, bağlı kasa girişi de silinir', !sil.hata
  && (await o.q(`select count(*)::int as n from cari_hareketler where id = $1`, [odj.id]))[0].n === 0
  && (await o.q(`select count(*)::int as n from kasa_hareketleri where cari_hareket_id = $1`, [odj.id]))[0].n === 0, JSON.stringify(sil));
const odS = (await odeme(U.sahipA, M.m1A, 500)).rows?.[0]?.s;
o.sonuc('sahip ödemeyi siler', !(await odSil(U.sahipA, odS.id)).hata);

// Düzeltme turu: iş emri sahiplik denetimi (odeme_ekle, mesaj_kaydet) ve boş mesaj
const sayimCari = async () => (await o.q(`select (select count(*)::int from cari_hareketler) as c, (select count(*)::int from kasa_hareketleri) as k, (select count(*)::int from mesaj_kayitlari) as m`))[0];
const once5 = await sayimCari();
o.sonuc('B üyesi A müşterisine A\'nın iş emriyle ödeme bağlayamaz (yetki_yok), kayıt yok', hata(await odeme(U.sahipB, M.m1A, 100, 'nakit', woC.id), 'yetki_yok'));
o.sonuc('B üyesi kendi müşterisine A\'nın iş emrini bağlayamaz → is_emri_bulunamadi, kayıt yok', hata(await odeme(U.sahipB, MB, 100, 'nakit', woC.id), 'is_emri_bulunamadi'));
o.sonuc('A üyesi başka müşterinin (m2A) iş emrine m1A ödemesi bağlayamaz → is_emri_bulunamadi', hata(await odeme(U.sahipA, M.m1A, 100, 'nakit', wo1.id), 'is_emri_bulunamadi'));
o.sonuc('A üyesi B\'nin iş emrini bağlayamaz', hata(await odeme(U.sahipA, M.m1A, 100, 'nakit', '00000000-0000-0000-0000-00000000ffff'), 'is_emri_bulunamadi'));
o.sonuc('mesaj_kaydet: başka müşterinin iş emri → is_emri_bulunamadi', hata(await cagir(U.sahipA, 'mesaj_kaydet', `$1::jsonb`, JSON.stringify({ customerId: M.m1A, workOrderId: wo1.id, templateKey: 'arac_hazir', text: 'x' })), 'is_emri_bulunamadi'));
o.sonuc('mesaj_kaydet: boş metin → mesaj_bos', hata(await cagir(U.sahipA, 'mesaj_kaydet', `$1::jsonb`, JSON.stringify({ customerId: M.m1A, templateKey: 'arac_hazir', text: '  ' })), 'mesaj_bos')
  && hata(await cagir(U.sahipA, 'mesaj_kaydet', `$1::jsonb`, JSON.stringify({ customerId: M.m1A, templateKey: 'arac_hazir' })), 'mesaj_bos'));
o.sonuc('reddedilen denemeler hiçbir kayıt yazmadı', JSON.stringify(await sayimCari()) === JSON.stringify(once5), JSON.stringify([once5, await sayimCari()]));
o.sonuc('kendi müşterisinin iş emrine ödeme bağlanır', !(await odeme(U.sahipA, woC.customerId, 100, 'nakit', woC.id)).hata);
o.sonuc('mesaj_kaydet kendi iş emriyle çalışır', !(await cagir(U.sahipA, 'mesaj_kaydet', `$1::jsonb`, JSON.stringify({ customerId: woC.customerId, workOrderId: woC.id, templateKey: 'arac_hazir', text: 'x' }))).hata);


// iç yardımcı ve anon
o.sonuc('tahsilat_yaz istemciden çağrılamaz', !!(await o.olarak(U.sahipA, `select tahsilat_yaz($1, 100, 'nakit', null, null)`, [M.m1A])).hata);
for (const [ad, sql, p] of [
  ['odeme_ekle', `select odeme_ekle($1::uuid, 100, 'nakit', null, null)`, [M.m1A]],
  ['odeme_sil', `select odeme_sil($1::uuid)`, [odj.id]],
  ['musteri_cari', `select musteri_cari($1::uuid)`, [M.m1A]],
  ['borclular', `select borclular($1::uuid)`, [D.A]],
  ['sablonlari_listele', `select sablonlari_listele($1::uuid)`, [D.A]],
  ['sablon_guncelle', `select sablon_guncelle($1::uuid, 'arac_hazir', '{}'::jsonb)`, [D.A]],
  ['mesaj_kaydet', `select mesaj_kaydet('{}'::jsonb)`, []],
]) o.sonuc(`anon ${ad} çağıramaz`, !!(await o.anon(sql, p)).hata);
o.sonuc('müşteri hesabı borclular / odeme_ekle çağıramaz', hata(await cagir(U.m1, 'borclular', '$1::uuid', D.A), 'yetki_yok')
  && hata(await odeme(U.m1, M.m1A, 100), 'yetki_yok'));

// ---------- Stok, parçacı ve kasa (Task 6) ----------
const sj = (r) => r.rows?.[0]?.s;
const kasaGiris = (dukkan, yon, tutar, yontem, an, kategori = 'diger') =>
  o.q(`insert into kasa_hareketleri (dukkan_id, yon, tutar, yontem, kategori, tarih) values ($1, $2, $3, $4, $5, $6::timestamptz) returning id`,
    [dukkan, yon, tutar, yontem, kategori, an]).then((r) => r[0].id);

// İstanbul gün sınırı: 23:30 (UTC 20:30) önceki günde, 00:30 (UTC 21:30) ertesi günde
const k2330 = await kasaGiris(D.A, 'giris', 1111, 'nakit', '2026-11-26T20:30:00Z');
const k0030 = await kasaGiris(D.A, 'giris', 2222, 'nakit', '2026-11-26T21:30:00Z');
const g26 = sj(await cagir(U.sahipA, 'kasa_gunu', '$1::uuid, $2::date', D.A, '2026-11-26'));
const g27 = sj(await cagir(U.sahipA, 'kasa_gunu', '$1::uuid, $2::date', D.A, '2026-11-27'));
const idler = (g) => (g?.entries ?? []).map((e) => e.entry.id);
o.sonuc('İstanbul 23:30 tahsilatı 26\'sında, 00:30 olanı 27\'sinde', idler(g26).includes(k2330) && !idler(g26).includes(k0030)
  && idler(g27).includes(k0030) && !idler(g27).includes(k2330), JSON.stringify([idler(g26), idler(g27)]));

// Kasa yetkisiz çalışan para fonksiyonlarını çağıramaz; stok listesini görür (alış fiyatı 0)
const stokA = (await o.q(`insert into stok_kartlari (dukkan_id, ad, marka, birim, satis_fiyati, min_miktar) values ($1, 'Yağ filtresi', 'Mann', 'adet', 35000, 2) returning id`, [D.A]))[0].id;
await o.q(`insert into stok_maliyetleri (stok_karti_id, dukkan_id, alis_fiyati) values ($1, $2, 18000)`, [stokA, D.A]);
const parA = (await o.q(`insert into parcacilar (dukkan_id, ad) values ($1, 'Başkent Oto') returning id`, [D.A]))[0].id;
const alisBilgi = (stok, adet, maliyet, odeme, ek = {}) => JSON.stringify({ stockItemId: stok, qty: adet, unitCost: maliyet, payment: odeme, ...ek });
const yetkisizDenemeler = [
  ['kasa_gunu', 'kasa_gunu', '$1::uuid, $2::date', D.A, '2026-11-26'],
  ['stok_alisi', 'stok_alisi', '$1::jsonb', alisBilgi(stokA, 1, 100, { mode: 'kasa', method: 'nakit' })],
  ['parcaci_odeme', 'parcaci_odeme', '$1::uuid, 100::bigint, $2, null::timestamptz', parA, 'nakit'],
  ['parcaci_detay', 'parcaci_detay', '$1::uuid', parA],
  ['gider_ekle', 'gider_ekle', '$1::uuid, $2::jsonb', D.A, JSON.stringify({ amount: 100, method: 'nakit', category: 'kira', description: '' })],
  ['kasa_kaydi_sil', 'kasa_kaydi_sil', '$1::uuid', k2330],
  ['gun_sonu_kapat', 'gun_sonu_kapat', `$1::uuid, $2::date, 100::bigint, ''`, D.A, '2019-01-01'],
];
// gun_kapali_mi yalnız üyelik ister (evet/hayır para göstermez): çalışan tahsilat alırken kapalı gün uyarısını görür
o.sonuc('kasa yetkisiz çalışan gun_kapali_mi çağırabilir', (await cagir(U.calisanA, 'gun_kapali_mi', '$1::uuid, $2::date', D.A, '2019-01-01')).rows?.[0]?.s === false);
for (const [ad, fn, imza, ...p] of yetkisizDenemeler)
  o.sonuc(`kasa yetkisiz çalışan ${ad} çağıramaz → kasa_yetkisi_yok`, hata(await cagir(U.calisanA, fn, imza, ...p), 'kasa_yetkisi_yok'));
o.sonuc('reddedilen denemeler kayıt yazmadı', (await o.q(`select count(*)::int as n from gun_sonlari where dukkan_id = $1`, [D.A]))[0].n === 0
  && (await o.q(`select count(*)::int as n from stok_hareketleri where stok_karti_id = $1`, [stokA]))[0].n === 0
  && (await o.q(`select count(*)::int as n from kasa_hareketleri where id = $1`, [k2330]))[0].n === 1);
const lsY = (sj(await cagir(U.calisanA, 'stok_listele', `$1::uuid, ''`, D.A)) ?? []).find((x) => x.item.id === stokA);
o.sonuc('kasa yetkisiz çalışan stok listesini görür, alış fiyatı 0', lsY?.item.purchasePrice === 0 && lsY.item.salePrice === 35000 && lsY.qty === 0, JSON.stringify(lsY));
const lsK = (sj(await cagir(U.kasaciA, 'stok_listele', `$1::uuid, ''`, D.A)) ?? []).find((x) => x.item.id === stokA);
o.sonuc('kasa yetkili çalışan alış fiyatını görür', lsK?.item.purchasePrice === 18000, JSON.stringify(lsK));
const spY = (sj(await cagir(U.calisanA, 'parcacilari_listele', '$1::uuid', D.A)) ?? []).find((x) => x.supplier.id === parA);
o.sonuc('kasa yetkisiz çalışan parçacı kartlarını görür, bakiye null (gizli)', spY?.balance === null && spY.supplier.name === 'Başkent Oto', JSON.stringify(spY));

// Stok alışı: borç ve kasa dalları, kart fiyatı, parçacı bakiyesi
const al1 = await cagir(U.kasaciA, 'stok_alisi', '$1::jsonb', alisBilgi(stokA, 5, 18000, { mode: 'borc' }, { supplierId: parA }));
const al1j = sj(al1);
o.sonuc('stok_alisi (borç): StockMovement döner, parçacıya 90000 borç, kasa kaydı yok', !al1.hata && al1j?.reason === 'alis' && al1j.delta === 5 && al1j.unitCost === 18000 && al1j.supplierId === parA
  && Number((await o.q(`select coalesce(sum(tutar), 0) as t from parcaci_hareketleri where parcaci_id = $1 and tur = 'borc'`, [parA]))[0].t) === 90000
  && (await o.q(`select count(*)::int as n from kasa_hareketleri where stok_hareketi_id = $1`, [al1j?.id]))[0].n === 0, JSON.stringify(al1));
const al2j = sj(await cagir(U.sahipA, 'stok_alisi', '$1::jsonb', alisBilgi(stokA, 2.5, 20000, { mode: 'kasa', method: 'kart' })));
const alK = (await o.q(`select yon, tutar::int as tutar, yontem, kategori, aciklama from kasa_hareketleri where stok_hareketi_id = $1`, [al2j?.id]))[0];
o.sonuc('stok_alisi (kasa): kasadan çıkış, açıklama Dexie ile aynı, kartın alış fiyatı güncellenir', alK?.yon === 'cikis' && alK.tutar === 50000 && alK.yontem === 'kart' && alK.kategori === 'parca_alis'
  && alK.aciklama === 'Stok alışı: Yağ filtresi × 2,5'
  && Number((await o.q(`select alis_fiyati from stok_maliyetleri where stok_karti_id = $1`, [stokA]))[0].alis_fiyati) === 20000, JSON.stringify(alK));
o.sonuc('stok_alisi hatalı girdi: adet 0, borç parçacısız, ödeme şekli yok', hata(await cagir(U.sahipA, 'stok_alisi', '$1::jsonb', alisBilgi(stokA, 0, 100, { mode: 'kasa', method: 'nakit' })), 'adet_gecersiz')
  && hata(await cagir(U.sahipA, 'stok_alisi', '$1::jsonb', alisBilgi(stokA, 1, 100, { mode: 'borc' })), 'parcaci_gerekli')
  && hata(await cagir(U.sahipA, 'stok_alisi', '$1::jsonb', alisBilgi(stokA, 1, 100, { mode: 'kasa', method: 'cek' })), 'odeme_yontemi_hatali')
  && hata(await cagir(U.sahipA, 'stok_alisi', '$1::jsonb', alisBilgi(stokA, 1, 1.5, { mode: 'kasa', method: 'nakit' })), 'maliyet_gecersiz'));
o.sonuc('stok_alisi: tutar 0 ise ödeme şekli gerekmez, para hareketi yazılmaz', !(await cagir(U.sahipA, 'stok_alisi', '$1::jsonb', alisBilgi(stokA, 1, 0, null))).hata);
const pd = sj(await cagir(U.kasaciA, 'parcaci_detay', '$1::uuid', parA));
o.sonuc('parcaci_detay: bakiye ve hareketler', pd?.balance === 90000 && pd.entries.length === 1 && pd.entries[0].kind === 'borc' && pd.entries[0].amount === 90000, JSON.stringify(pd));
const stokDetayY = sj(await cagir(U.calisanA, 'stok_detay', '$1::uuid', stokA));
o.sonuc('stok_detay: kasa yetkisiz çalışan miktarı görür, hareketler ve maliyet gizli', stokDetayY?.qty === 8.5 && stokDetayY.item.purchasePrice === 0 && stokDetayY.movements.length === 0, JSON.stringify(stokDetayY));
const stokDetayK = sj(await cagir(U.kasaciA, 'stok_detay', '$1::uuid', stokA));
o.sonuc('stok_detay: kasa yetkili hareketleri yeniden eskiye görür', stokDetayK?.item.purchasePrice === 0 && /* son alış maliyeti 0 */ stokDetayK.movements.length === 3
  && stokDetayK.movements[0].movement.date >= stokDetayK.movements[2].movement.date, JSON.stringify(stokDetayK).slice(0, 300));

// Parçacıya ödeme ve gün içi kasa
const po = await cagir(U.kasaciA, 'parcaci_odeme', '$1::uuid, 40000::bigint, $2, null::timestamptz', parA, 'nakit');
const poK = (await o.q(`select k.yon, k.tutar::int as tutar, k.kategori, k.aciklama from kasa_hareketleri k join parcaci_hareketleri h on h.id = k.parcaci_hareketi_id where h.parcaci_id = $1 and h.tur = 'odeme'`, [parA]))[0];
o.sonuc('parcaci_odeme: ödeme + kasa çıkışı (açıklama parçacı adı), bakiye 50000', !po.hata && poK?.yon === 'cikis' && poK.tutar === 40000 && poK.kategori === 'parcaci_odeme' && poK.aciklama === 'Başkent Oto'
  && sj(await cagir(U.kasaciA, 'parcaci_detay', '$1::uuid', parA))?.balance === 50000, JSON.stringify([po, poK]));
o.sonuc('parcaci_odeme hatalı girdi', hata(await cagir(U.kasaciA, 'parcaci_odeme', '$1::uuid, 0::bigint, $2, null::timestamptz', parA, 'nakit'), 'tutar_gecersiz')
  && hata(await cagir(U.kasaciA, 'parcaci_odeme', '$1::uuid, 10::bigint, $2, null::timestamptz', parA, 'cek'), 'odeme_yontemi_hatali'));

// Sayım
const sy = await cagir(U.calisanA, 'stok_sayim', `$1::uuid, 3::numeric, ' Sayım '`, stokA);
o.sonuc('stok_sayim: kasa yetkisiz çalışan sayabilir; miktar verilen değere gelir, not kırpılır', !sy.hata
  && sj(await cagir(U.calisanA, 'stok_detay', '$1::uuid', stokA))?.qty === 3
  && (await o.q(`select degisim::float as d, neden, not_metni from stok_hareketleri where stok_karti_id = $1 and neden = 'duzeltme'`, [stokA]))[0]?.not_metni === 'Sayım', JSON.stringify(sy));
await cagir(U.sahipA, 'stok_sayim', `$1::uuid, 3::numeric, ''`, stokA);
o.sonuc('stok_sayim: fark 0 ise hareket yazılmaz', (await o.q(`select count(*)::int as n from stok_hareketleri where stok_karti_id = $1 and neden = 'duzeltme'`, [stokA]))[0].n === 1);
o.sonuc('stok_sayim: sayı yok → miktar_hatali', hata(await cagir(U.sahipA, 'stok_sayim', `$1::uuid, null::numeric, ''`, stokA), 'miktar_hatali'));

// Stok kartı kaydet
const sk = (k, dukkan, bilgi, id = null) => cagir(k, 'stok_karti_kaydet', '$1::uuid, $2::jsonb, $3::uuid', dukkan, JSON.stringify(bilgi), id);
const kart = { name: ' Balata ', brand: ' Bosch ', unit: 'takim', purchasePrice: 25000, salePrice: 40000, minQty: 1, partCode: ' B-1 ' };
const sk1 = sj(await sk(U.sahipA, D.A, kart));
o.sonuc('stok_karti_kaydet: kart oluşur (kırpılır), alış fiyatı maliyet tablosunda', sk1?.name === 'Balata' && sk1.brand === 'Bosch' && sk1.partCode === 'B-1' && sk1.purchasePrice === 25000 && sk1.active === true
  && Number((await o.q(`select alis_fiyati from stok_maliyetleri where stok_karti_id = $1`, [sk1?.id]))[0].alis_fiyati) === 25000, JSON.stringify(sk1));
const sk2 = sj(await sk(U.sahipA, D.A, { ...kart, purchasePrice: 26000, active: false, partCode: undefined }, sk1.id));
o.sonuc('stok_karti_kaydet: düzeltme; parça kodu verilmezse silinir', sk2?.id === sk1.id && sk2.purchasePrice === 26000 && sk2.active === false && sk2.partCode === undefined, JSON.stringify(sk2));
const skY = sj(await sk(U.calisanA, D.A, { ...kart, name: 'Yeni', purchasePrice: 0 }));
o.sonuc('kasa yetkisiz çalışan kart açabilir (alış fiyatı 0); düzeltince maliyet değişmez', skY?.purchasePrice === 0
  && !(await sk(U.calisanA, D.A, { ...kart, purchasePrice: 0, salePrice: 41000 }, sk1.id)).hata
  && Number((await o.q(`select alis_fiyati from stok_maliyetleri where stok_karti_id = $1`, [sk1.id]))[0].alis_fiyati) === 26000);
o.sonuc('kasa yetkisiz çalışan alış fiyatı yazamaz → kasa_yetkisi_yok', hata(await sk(U.calisanA, D.A, kart), 'kasa_yetkisi_yok'));
o.sonuc('stok_karti_kaydet doğrulama', hata(await sk(U.sahipA, D.A, { ...kart, name: ' ' }), 'parca_adi_gerekli')
  && hata(await sk(U.sahipA, D.A, { ...kart, purchasePrice: -1 }), 'alis_fiyati_gecersiz')
  && hata(await sk(U.sahipA, D.A, { ...kart, salePrice: 1.5 }), 'satis_fiyati_gecersiz')
  && hata(await sk(U.sahipA, D.A, { ...kart, minQty: -1 }), 'min_miktar_gecersiz')
  && hata(await sk(U.sahipA, D.A, { ...kart, unit: 'kutu' }), 'birim_gecersiz'));
const stokAramasi = async (q) => (sj(await cagir(U.sahipA, 'stok_listele', '$1::uuid, $2', D.A, q)) ?? []).map((x) => x.item.id);
o.sonuc('stok_listele arama: ad, marka, parça kodu (Türkçe büyük/küçük harf)', (await stokAramasi('YAĞ')).includes(stokA) && !(await stokAramasi('YAĞ')).includes(sk1.id)
  && (await stokAramasi(' bosch ')).includes(sk1.id) && !(await stokAramasi(' bosch ')).includes(stokA) && (await stokAramasi('b-1')).includes(sk1.id) && !(await stokAramasi('b-1')).includes(stokA)
  && (await stokAramasi('xyz-yok')).length === 0);

// Parçacı kaydet
const pk = (k, dukkan, bilgi, id = null) => cagir(k, 'parcaci_kaydet', '$1::uuid, $2::jsonb, $3::uuid', dukkan, JSON.stringify(bilgi), id);
const pk1 = sj(await pk(U.calisanA, D.A, { name: ' Yeni Parçacı ', phone: '905550000140', note: ' not ' }));
o.sonuc('parcaci_kaydet: kırpılır; kasa yetkisiz çalışan da ekleyebilir', pk1?.name === 'Yeni Parçacı' && pk1.phone === '905550000140' && pk1.note === 'not', JSON.stringify(pk1));
o.sonuc('parcaci_kaydet doğrulama', hata(await pk(U.sahipA, D.A, { name: ' ', phone: '', note: '' }), 'parcaci_adi_gerekli')
  && hata(await pk(U.sahipA, D.A, { name: 'X', phone: '123', note: '' }), 'telefon_gecersiz'));

// Başka dükkân
const stokB = (await o.q(`insert into stok_kartlari (dukkan_id, ad, birim) values ($1, 'B parçası', 'adet') returning id`, [D.B]))[0].id;
await o.q(`insert into stok_maliyetleri (stok_karti_id, dukkan_id, alis_fiyati) values ($1, $2, 500)`, [stokB, D.B]);
const parB = (await o.q(`insert into parcacilar (dukkan_id, ad) values ($1, 'B parçacı') returning id`, [D.B]))[0].id;
const kB = await kasaGiris(D.B, 'cikis', 700, 'nakit', '2020-01-01T10:00:00Z');
const onceB = async () => (await o.q(`select (select count(*)::int from stok_hareketleri where dukkan_id = $1) as s, (select count(*)::int from kasa_hareketleri where dukkan_id = $1) as k,
  (select count(*)::int from parcaci_hareketleri where dukkan_id = $1) as p, (select count(*)::int from stok_kartlari where dukkan_id = $1) as c, (select count(*)::int from parcacilar where dukkan_id = $1) as q,
  (select count(*)::int from gun_sonlari where dukkan_id = $1) as g`, [D.B]))[0];
const bOnce = await onceB();
const yetkiYok = async (ad, ...r) => o.sonuc(`A üyesi B dükkânına dokunamaz: ${ad}`, hata(r[0], 'yetki_yok'));
await yetkiYok('stok_alisi(B kartı)', await cagir(U.sahipA, 'stok_alisi', '$1::jsonb', alisBilgi(stokB, 1, 100, { mode: 'kasa', method: 'nakit' })));
await yetkiYok('stok_sayim(B kartı)', await cagir(U.sahipA, 'stok_sayim', `$1::uuid, 9::numeric, ''`, stokB));
await yetkiYok('stok_detay(B kartı)', await cagir(U.sahipA, 'stok_detay', '$1::uuid', stokB));
await yetkiYok('stok_listele(B)', await cagir(U.sahipA, 'stok_listele', `$1::uuid, ''`, D.B));
await yetkiYok('stok_karti_kaydet(B)', await sk(U.sahipA, D.B, kart));
await yetkiYok('parcaci_odeme(B parçacısı)', await cagir(U.sahipA, 'parcaci_odeme', '$1::uuid, 100::bigint, $2, null::timestamptz', parB, 'nakit'));
await yetkiYok('parcaci_detay(B parçacısı)', await cagir(U.sahipA, 'parcaci_detay', '$1::uuid', parB));
await yetkiYok('parcacilari_listele(B)', await cagir(U.sahipA, 'parcacilari_listele', '$1::uuid', D.B));
await yetkiYok('parcaci_kaydet(B)', await pk(U.sahipA, D.B, { name: 'X', phone: '', note: '' }));
await yetkiYok('kasa_gunu(B)', await cagir(U.sahipA, 'kasa_gunu', '$1::uuid, $2::date', D.B, '2020-01-01'));
await yetkiYok('gider_ekle(B)', await cagir(U.sahipA, 'gider_ekle', '$1::uuid, $2::jsonb', D.B, JSON.stringify({ amount: 100, method: 'nakit', category: 'kira', description: '' })));
await yetkiYok('kasa_kaydi_sil(B kaydı)', await cagir(U.sahipA, 'kasa_kaydi_sil', '$1::uuid', kB));
await yetkiYok('gun_sonu_kapat(B)', await cagir(U.sahipA, 'gun_sonu_kapat', `$1::uuid, $2::date, 100::bigint, ''`, D.B, '2020-01-01'));
await yetkiYok('gun_kapali_mi(B)', await cagir(U.sahipA, 'gun_kapali_mi', '$1::uuid, $2::date', D.B, '2020-01-01'));
o.sonuc('A üyesi kendi dükkânında B\'nin kartını/parçacısını kullanamaz', hata(await sk(U.sahipA, D.A, kart, stokB), 'stok_karti_bulunamadi')
  && hata(await pk(U.sahipA, D.A, { name: 'X', phone: '', note: '' }, parB), 'parcaci_bulunamadi')
  && hata(await cagir(U.sahipA, 'stok_alisi', '$1::jsonb', alisBilgi(stokA, 1, 100, { mode: 'borc' }, { supplierId: parB })), 'parcaci_bulunamadi'));
o.sonuc('reddedilen denemeler B\'ye hiçbir kayıt yazmadı', JSON.stringify(await onceB()) === JSON.stringify(bOnce));

// Gider ve silme
const gd = (k, dukkan, bilgi) => cagir(k, 'gider_ekle', '$1::uuid, $2::jsonb', dukkan, JSON.stringify(bilgi));
const gdj = sj(await gd(U.kasaciA, D.A, { amount: 20000, method: 'nakit', category: 'kira', description: 'Kira', date: '2019-03-01T09:00:00.000Z' }));
o.sonuc('gider_ekle: CashEntry (çıkış, verilen tarih)', gdj?.direction === 'cikis' && gdj.amount === 20000 && gdj.category === 'kira' && gdj.date === '2019-03-01T09:00:00.000Z' && gdj.description === 'Kira', JSON.stringify(gdj));
o.sonuc('gider_ekle doğrulama', hata(await gd(U.kasaciA, D.A, { amount: 0, method: 'nakit', category: 'kira', description: '' }), 'tutar_gecersiz')
  && hata(await gd(U.kasaciA, D.A, { amount: 100, method: 'nakit', category: 'tahsilat', description: '' }), 'tahsilat_gider_degil')
  && hata(await gd(U.kasaciA, D.A, { amount: 100, method: 'cek', category: 'kira', description: '' }), 'odeme_yontemi_hatali')
  && hata(await gd(U.kasaciA, D.A, { amount: 100, method: 'nakit', category: 'uydurma', description: '' }), 'gecersiz_bilgi'));
const siliK = await cagir(U.kasaciA, 'kasa_kaydi_sil', '$1::uuid', gdj?.id);
o.sonuc('elle girilen gider silinir', !siliK.hata && (await o.q(`select count(*)::int as n from kasa_hareketleri where id = $1`, [gdj?.id]))[0].n === 0, JSON.stringify(siliK));
const bagliOdeme = (await o.q(`select id from kasa_hareketleri where cari_hareket_id is not null limit 1`))[0]?.id;
o.sonuc('müşteri ödemesine bağlı kasa kaydı silinmez → kasa_kaydi_bagli:odeme', hata(await cagir(U.sahipA, 'kasa_kaydi_sil', '$1::uuid', bagliOdeme), 'kasa_kaydi_bagli:odeme'));
const bagliStok = (await o.q(`select id from kasa_hareketleri where stok_hareketi_id = $1`, [al2j?.id]))[0]?.id;
const bagliParcaci = (await o.q(`select id from kasa_hareketleri where parcaci_hareketi_id is not null and dukkan_id = $1 limit 1`, [D.A]))[0]?.id;
o.sonuc('parça alımı ve parçacı ödemesine bağlı kasa kaydı silinmez → kasa_kaydi_bagli',
  hata(await cagir(U.sahipA, 'kasa_kaydi_sil', '$1::uuid', bagliStok), 'kasa_kaydi_bagli($|[^:])')
  && hata(await cagir(U.sahipA, 'kasa_kaydi_sil', '$1::uuid', bagliParcaci), 'kasa_kaydi_bagli'));
o.sonuc('olmayan kasa kaydı → kasa_kaydi_bulunamadi', hata(await cagir(U.sahipA, 'kasa_kaydi_sil', '$1::uuid', '00000000-0000-0000-0000-00000000ffff'), 'kasa_kaydi_bulunamadi'));
o.sonuc('kasa_gunu deletable: bağlı kaydı olmayan kayıt silinebilir, bağlı olan değil', g26?.entries?.find((x) => x.entry.id === k2330)?.deletable === true
  && sj(await cagir(U.sahipA, 'kasa_gunu', '$1::uuid, $2::date', D.A, (await o.q(`select istanbul_gunu(tarih)::text as g from kasa_hareketleri where id = $1`, [bagliStok]))[0].g))
       ?.entries?.find((x) => x.entry.id === bagliStok)?.deletable === false);

// Gün sonu: beklenen nakit SQL'de hesaplanır
const d1 = '2019-05-05', d2 = '2019-05-06', d3 = '2019-05-07', d4 = '2019-05-08';
await kasaGiris(D.A, 'giris', 10000, 'nakit', '2019-05-05T08:00:00Z');
await kasaGiris(D.A, 'cikis', 3000, 'nakit', '2019-05-05T09:00:00Z');
await kasaGiris(D.A, 'giris', 5000, 'kart', '2019-05-05T10:00:00Z');
const gunSonu = (k, dukkan, gun, sayilan, not = '', yeniden = true) =>
  cagir(k, 'gun_sonu_kapat', '$1::uuid, $2::date, $3::bigint, $4, $5::boolean', dukkan, gun, sayilan, not, yeniden);
const kd = (g) => sj(g);
o.sonuc('kasa_gunu beklenen nakit = nakit giriş − nakit çıkış (kart sayılmaz)', sj(await cagir(U.sahipA, 'kasa_gunu', '$1::uuid, $2::date', D.A, d1))?.expectedCash === 7000);
const c1 = await gunSonu(U.kasaciA, D.A, d1, 6500, ' kısa ');
const c1j = kd(c1);
o.sonuc('gun_sonu_kapat beklenen nakdi kendisi hesaplar (10000 − 3000 = 7000)', !c1.hata && c1j?.expectedCash === 7000 && c1j.countedCash === 6500 && c1j.difference === -500 && c1j.date === d1 && c1j.note === 'kısa', JSON.stringify(c1));
o.sonuc('gun_kapali_mi', (await cagir(U.sahipA, 'gun_kapali_mi', '$1::uuid, $2::date', D.A, d1)).rows[0].s === true
  && (await cagir(U.sahipA, 'gun_kapali_mi', '$1::uuid, $2::date', D.A, d2)).rows[0].s === false);
o.sonuc('kasa_gunu dayClose döner', sj(await cagir(U.sahipA, 'kasa_gunu', '$1::uuid, $2::date', D.A, d1))?.dayClose?.countedCash === 6500
  && sj(await cagir(U.sahipA, 'kasa_gunu', '$1::uuid, $2::date', D.A, d2))?.dayClose === null);
// Önceki kapanış devreder; kapatılmamış gün kaybolmaz
await kasaGiris(D.A, 'giris', 500, 'nakit', '2019-05-06T08:00:00Z');
o.sonuc('önceki gün kapalıysa sayılan nakit devreder (6500 + 500)', sj(await cagir(U.sahipA, 'kasa_gunu', '$1::uuid, $2::date', D.A, d2))?.expectedCash === 7000);
await gunSonu(U.sahipA, D.A, d2, 7000);
await kasaGiris(D.A, 'giris', 100, 'nakit', '2019-05-07T08:00:00Z'); // 7'si kapatılmadı
await kasaGiris(D.A, 'cikis', 50, 'nakit', '2019-05-08T08:00:00Z');
o.sonuc('kapatılmayan günün hareketleri kaybolmaz (7000 + 100 − 50)', sj(await cagir(U.sahipA, 'kasa_gunu', '$1::uuid, $2::date', D.A, d4))?.expectedCash === 7050);
o.sonuc('kapatılmamış gün için önceki kapanış (7000) + o günün hareketi', sj(await cagir(U.sahipA, 'kasa_gunu', '$1::uuid, $2::date', D.A, d3))?.expectedCash === 7100);
// Yeniden kapanış
const c1b = await gunSonu(U.sahipA, D.A, d1, 7000, 'tam');
o.sonuc('aynı gün yeniden kapatılırsa üzerine yazılır (tek kayıt)', !c1b.hata && kd(c1b).countedCash === 7000 && kd(c1b).difference === 0 && kd(c1b).id === c1j.id
  && (await o.q(`select count(*)::int as n from gun_sonlari where dukkan_id = $1 and gun = $2`, [D.A, d1]))[0].n === 1, JSON.stringify(c1b));
o.sonuc('p_yeniden false iken kapalı güne kapanış → gun_kapali', hata(await gunSonu(U.sahipA, D.A, d1, 1, '', false), 'gun_kapali'));
o.sonuc('gun_sonu_kapat doğrulama', hata(await gunSonu(U.sahipA, D.A, d3, -1), 'sayilan_gecersiz'));
const kg = sj(await cagir(U.sahipA, 'kasa_gunu', '$1::uuid, $2::date', D.A, d1));
const alacakBeklenen = Number((await o.q(`select coalesce(sum(b), 0) as t from (select sum(case when tur = 'borc' then tutar else -tutar end) as b from cari_hareketler where dukkan_id = $1 group by musteri_id) x where b > 0`, [D.A]))[0].t);
const borcBeklenen = Number((await o.q(`select coalesce(sum(b), 0) as t from (select sum(case when tur = 'borc' then tutar else -tutar end) as b from parcaci_hareketleri where dukkan_id = $1 group by parcaci_id) x where b > 0`, [D.A]))[0].t);
o.sonuc('kasa_gunu özet alanları', kg?.receivables === alacakBeklenen && kg.supplierDebt === borcBeklenen && borcBeklenen >= 50000 && typeof kg.criticalStock === 'number', JSON.stringify([kg?.receivables, alacakBeklenen, kg?.supplierDebt, kg?.criticalStock]));
// Yardımcılar ve anon
o.sonuc('beklenen_nakit istemciden çağrılamaz', !!(await o.olarak(U.sahipA, `select beklenen_nakit($1, '2019-05-05')`, [D.A])).hata);
for (const [ad, sql, p] of [
  ['stok_listele', `select stok_listele($1::uuid, '')`, [D.A]],
  ['stok_alisi', `select stok_alisi('{}'::jsonb)`, []],
  ['parcaci_odeme', `select parcaci_odeme($1::uuid, 100, 'nakit', null)`, [parA]],
  ['kasa_gunu', `select kasa_gunu($1::uuid, '2019-05-05')`, [D.A]],
  ['gun_sonu_kapat', `select gun_sonu_kapat($1::uuid, '2019-05-05', 1, '')`, [D.A]],
  ['kasa_kaydi_sil', `select kasa_kaydi_sil($1::uuid)`, [k2330]],
]) o.sonuc(`anon ${ad} çağıramaz`, !!(await o.anon(sql, p)).hata);
o.sonuc('müşteri hesabı stok_listele / kasa_gunu çağıramaz', hata(await cagir(U.m1, 'stok_listele', `$1::uuid, ''`, D.A), 'yetki_yok')
  && hata(await cagir(U.m1, 'kasa_gunu', '$1::uuid, $2::date', D.A, '2019-05-05'), 'yetki_yok'));

// ---------- Pasif abonelik ----------
await o.q(`update dukkanlar set abonelik_durumu = 'pasif' where id = $1`, [D.B]);
o.sonuc('pasif dükkânda araç oluşturma → abonelik_pasif',
  hata(await cagir(U.sahipB, 'arac_olustur', '$1::uuid, $2::jsonb', D.B,
    JSON.stringify({ plate: '34ZZ900', brand: 'X', model: 'Y', owner: { create: { name: 'Q', phone: '905550000130', whatsappConsent: true } } })), 'abonelik_pasif'));
o.sonuc('pasif dükkânda iş emri açılamaz → abonelik_pasif', hata(await ieAc(U.sahipB, AB, 'X'), 'abonelik_pasif'));
o.sonuc('pasif dükkânda stok kartı ve parçacı yazılamaz → abonelik_pasif', hata(await sk(U.sahipB, D.B, kart), 'abonelik_pasif')
  && hata(await pk(U.sahipB, D.B, { name: 'X', phone: '', note: '' }), 'abonelik_pasif')
  && hata(await cagir(U.sahipB, 'gider_ekle', '$1::uuid, $2::jsonb', D.B, JSON.stringify({ amount: 100, method: 'nakit', category: 'kira', description: '' })), 'abonelik_pasif'));
o.sonuc('pasif dükkânda okuma çalışır', !(await cagir(U.sahipB, 'araclari_listele', '$1::uuid', D.B)).hata);

o.bitir();
