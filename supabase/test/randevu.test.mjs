// Task 7: randevular, kapasite, randevudan iş emri
import { kur, engellendi } from './ortam.mjs';
import { U, D, M, A, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);
const hata = (r, kod) => new RegExp(kod).test(r.hata ?? '');

// Gelecekteki ilk iş günü (Pazartesi–Cumartesi) ve ilk Pazar
const gunler = (await o.q(`select
  (select d::date from generate_series(current_date + 1, current_date + 14, '1 day') d where extract(dow from d) between 1 and 6 limit 1) as is_gunu,
  (select d::date from generate_series(current_date + 1, current_date + 14, '1 day') d where extract(dow from d) = 0 limit 1) as pazar`))[0];
const G = gunler.is_gunu.toISOString().slice(0, 10);
const PZ = gunler.pazar.toISOString().slice(0, 10);
await o.q(`update dukkan_ayarlari set randevu_sabah_kapasite = 2 where dukkan_id = $1`, [D.A]);

const iste = (u, arac, gun, aralik, talep = null) => o.olarak(u, 'select randevu_iste($1, $2, $3::date, $4, $5) as id', [D.A, arac, gun, aralik, talep]);
const r1 = (await iste(U.m1, A.arac1, G, 'sabah')).rows?.[0]?.id;
const r2 = (await iste(U.m2, A.arac2, G, 'sabah')).rows?.[0]?.id;
o.sonuc('müşteriler randevu ister', !!r1 && !!r2);
const r3b = await iste(U.m1, A.arac1, G, 'sabah');
o.sonuc('bekleyen istekler kapasiteyi doldurmaz', !!r3b.rows?.[0]?.id, JSON.stringify(r3b));
o.sonuc('başkasının aracıyla randevu istenemez', hata(await iste(U.m1, A.arac2, G, 'ogle'), 'arac_size_ait_degil'));

await o.olarak(U.calisanA, 'select randevu_onayla($1)', [r1]);
await o.olarak(U.calisanA, 'select randevu_onayla($1)', [r2]);
const dol = await o.olarak(U.m1, 'select dolu from randevu_doluluk($1, $2::date, $2::date) where aralik = $3', [D.A, G, 'sabah']);
o.sonuc('iki onaylı randevuyla sabah dolu', dol.rows?.[0]?.dolu === true, JSON.stringify(dol));
o.sonuc('dolu aralık istenemez', hata(await iste(U.m1, A.arac1, G, 'sabah'), 'aralik_uygun_degil'));
o.sonuc('dolu aralıkta onay → aralik_dolu', hata(await o.olarak(U.calisanA, 'select randevu_onayla($1)', [r3b.rows?.[0]?.id]), 'aralik_dolu'));
o.sonuc('Pazar istenemez', hata(await iste(U.m1, A.arac1, PZ, 'ogle'), 'aralik_uygun_degil'));
const dun = (await o.q(`select (current_date - 1)::text as d`))[0].d;
o.sonuc('geçmiş gün istenemez', hata(await iste(U.m1, A.arac1, dun, 'ogle'), 'aralik_uygun_degil'));
o.sonuc('Pazar doluluk listesinde dolu', (await o.olarak(U.m1, 'select dolu from randevu_doluluk($1, $2::date, $2::date)', [D.A, PZ])).rows?.every((r) => r.dolu) === true);

// Öneri akışı
const r4 = (await iste(U.m1, A.arac1, G, 'ogle')).rows?.[0]?.id;
await o.olarak(U.calisanA, `select randevu_baska_zaman_oner($1, $2::date, 'ogle')`, [r4, G]);
o.sonuc('öneri sonrası durum baska_zaman_onerildi', (await o.q('select durum from randevular where id = $1', [r4]))[0].durum === 'baska_zaman_onerildi');
o.sonuc('m2 başkasının önerisini kabul edemez', !!(await o.olarak(U.m2, 'select randevu_oneriyi_kabul_et($1)', [r4])).hata);
await o.olarak(U.m1, 'select randevu_oneriyi_kabul_et($1)', [r4]);
const r4s = (await o.q('select durum, aralik from randevular where id = $1', [r4]))[0];
o.sonuc('öneri kabul edilince onaylandi', r4s.durum === 'onaylandi' && r4s.aralik === 'ogle', JSON.stringify(r4s));

o.sonuc('sahipB onaylayamaz', !!(await o.olarak(U.sahipB, 'select randevu_onayla($1)', [r3b.rows?.[0]?.id])).hata);
o.sonuc('m2, m1\'in randevusunu iptal edemez', !!(await o.olarak(U.m2, 'select randevu_iptal($1)', [r1])).hata);
o.sonuc('m2, m1\'in randevusunu göremez', engellendi(await o.olarak(U.m2, 'select id from randevular where id = $1', [r1])));
o.sonuc('m1 kendi randevusunu iptal eder', !(await o.olarak(U.m1, 'select randevu_iptal($1)', [r3b.rows?.[0]?.id])).hata);
o.sonuc('m1 doğrudan randevu ekleyemez', engellendi(await o.olarak(U.m1, `insert into randevular (dukkan_id, musteri_id, arac_id, gun, aralik) values ($1, $2, $3, $4::date, 'ogle') returning id`, [D.A, M.m1A, A.arac1, G])));

// Talep → net cevap kabul → randevu → iş emri
const T = (await o.olarak(U.m1, `select talep_olustur($1, $2, 'ariza', 'Frenden ses geliyor') as id`, [D.A, A.arac1])).rows[0].id;
const C = (await o.olarak(U.calisanA, `select talep_cevapla($1, 'net', 240000, null, null, null, null, null) as id`, [T])).rows[0].id;
await o.olarak(U.m1, 'select talep_cevabini_kabul_et($1)', [C]);
await o.q(`update dukkan_ayarlari set randevu_ogle_kapasite = 5 where dukkan_id = $1`, [D.A]);
const r5 = (await iste(U.m1, A.arac1, G, 'ogle', T)).rows?.[0]?.id;
o.sonuc('talepli randevu talebi randevu_alindi yapar', (await o.q('select durum from talepler where id = $1', [T]))[0].durum === 'randevu_alindi');
await o.olarak(U.calisanA, 'select randevu_onayla($1)', [r5]);
const ie = await o.olarak(U.calisanA, 'select randevudan_is_emri_ac($1, 85000) as id', [r5]);
const IE = ie.rows?.[0]?.id;
const ieSat = (await o.q('select no, musteri_id, sikayet, km, durum from is_emirleri where id = $1', [IE]))[0];
const yil = new Date().getFullYear();
o.sonuc('randevudan iş emri açılır, no YYYY-0001', ieSat?.no === `${yil}-0001` && ieSat.musteri_id === M.m1A && ieSat.sikayet === 'Frenden ses geliyor' && ieSat.km === 85000 && ieSat.durum === 'kabul', JSON.stringify(ieSat ?? ie));
const kalem = (await o.q('select birim_fiyat, kdv_orani, onayli, tur from is_emri_kalemleri where is_emri_id = $1', [IE]))[0];
o.sonuc('kabul edilen net 2.400 ₺ → KDV hariç 2.000 ₺ onaylı işçilik kalemi', Number(kalem?.birim_fiyat) === 200000 && kalem.kdv_orani === 20 && kalem.onayli === true && kalem.tur === 'iscilik', JSON.stringify(kalem));
o.sonuc('randevu geldi, talep is_emrine_dondu', (await o.q('select durum from randevular where id = $1', [r5]))[0].durum === 'geldi'
  && (await o.q('select durum, is_emri_id from talepler where id = $1', [T]))[0].is_emri_id === IE);
const ie2 = (await o.olarak(U.calisanA, 'select randevudan_is_emri_ac($1) as id', [r4])).rows?.[0]?.id;
o.sonuc('ikinci iş emri YYYY-0002', (await o.q('select no from is_emirleri where id = $1', [ie2]))[0]?.no === `${yil}-0002`);
o.sonuc('aynı randevudan ikinci iş emri açılamaz', !!(await o.olarak(U.calisanA, 'select randevudan_is_emri_ac($1) as id', [r5])).hata);
o.sonuc('sahipB iş emri açamaz', !!(await o.olarak(U.sahipB, 'select randevudan_is_emri_ac($1) as id', [r2])).hata);

// Gelmedi
await o.olarak(U.calisanA, 'select randevu_gelmedi($1)', [r2]);
o.sonuc('gelmedi işaretlenir', (await o.q('select durum from randevular where id = $1', [r2]))[0].durum === 'gelmedi');

// Yıl dönümü sayacı
await o.q(`update is_emirleri set no = ($2 - 1) || substr(no, 5) where dukkan_id = $1`, [D.A, yil]); // önceki yılın kayıtları gibi
await o.q(`update dukkanlar set is_emri_yili = $2 - 1, is_emri_sayaci = 57 where id = $1`, [D.A, yil]);
const r6 = (await iste(U.m2, A.arac2, G, 'ogle')).rows[0].id;
await o.olarak(U.calisanA, 'select randevu_onayla($1)', [r6]);
const ie3 = (await o.olarak(U.calisanA, 'select randevudan_is_emri_ac($1) as id', [r6])).rows?.[0]?.id;
o.sonuc('yıl değişince sayaç 1\'den başlar', (await o.q('select no from is_emirleri where id = $1', [ie3]))[0]?.no === `${yil}-0001` || false);

o.bitir();
