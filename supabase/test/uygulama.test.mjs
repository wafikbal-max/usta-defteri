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
o.sonuc('teslimde hatalı yöntem → gecersiz_bilgi', hata(await teslim(U.sahipA, wo1.id, 100, 'cek'), 'gecersiz_bilgi'));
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

// ---------- Pasif abonelik ----------
await o.q(`update dukkanlar set abonelik_durumu = 'pasif' where id = $1`, [D.B]);
o.sonuc('pasif dükkânda araç oluşturma → abonelik_pasif',
  hata(await cagir(U.sahipB, 'arac_olustur', '$1::uuid, $2::jsonb', D.B,
    JSON.stringify({ plate: '34ZZ900', brand: 'X', model: 'Y', owner: { create: { name: 'Q', phone: '905550000130', whatsappConsent: true } } })), 'abonelik_pasif'));
o.sonuc('pasif dükkânda iş emri açılamaz → abonelik_pasif', hata(await ieAc(U.sahipB, AB, 'X'), 'abonelik_pasif'));
o.sonuc('pasif dükkânda okuma çalışır', !(await cagir(U.sahipB, 'araclari_listele', '$1::uuid', D.B)).hata);

o.bitir();
