// Plan 4 Task 1–2 (talep-panel): talepler (panel okuma, usta adına talep, talepten iş emri, okunmamış) ve randevular (liste, usta adına, ayarlar)
import { kur } from './ortam.mjs';
import { U, D, M, A, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);
const hata = (r, kod) => new RegExp(kod).test(r.hata ?? '');
const tek = (r) => r.rows?.[0] ? Object.values(r.rows[0])[0] : undefined;

// B dükkânında bir müşteri ve aracı; A'da m1'in devredilmiş eski aracı
const MB = '00000000-0000-0000-0000-0000000b0c01';
const AB = '00000000-0000-0000-0000-0000000b0a01';
const ESKI = '00000000-0000-0000-0000-0000000a0009';
await o.q(`insert into musteriler (id, dukkan_id, ad, telefon) values ($1, $2, 'Başka Müşteri', '905550000099')`, [MB, D.B]);
await o.q(`insert into araclar (id, dukkan_id, plaka, marka, model, guncel_sahip_id) values ($1, $2, '06BBB111', 'Ford', 'Focus', $3)`, [AB, D.B, MB]);
await o.q(`insert into arac_sahiplikleri (dukkan_id, arac_id, musteri_id, baslangic) values ($1, $2, $3, now() - interval '1 year')`, [D.B, AB, MB]);
await o.q(`insert into araclar (id, dukkan_id, plaka, marka, model, guncel_sahip_id) values ($1, $2, '42ESK001', 'Opel', 'Astra', $3)`, [ESKI, D.A, M.m2A]);
await o.q(`insert into arac_sahiplikleri (dukkan_id, arac_id, musteri_id, baslangic, bitis) values
  ($1, $2, $3, now() - interval '2 year', now() - interval '1 year'), ($1, $2, $4, now() - interval '1 year', null)`, [D.A, ESKI, M.m1A, M.m2A]);

const ac = (u, musteri, arac, tur, aciklama) =>
  o.olarak(u, 'select talep_ac_dukkan($1, $2, $3, $4, $5) as id', [D.A, musteri, arac, tur, aciklama]);

// ---------- usta adına talep ----------
const T1 = tek(await ac(U.calisanA, M.m1A, A.arac1, 'ariza', 'Frenden ses geliyor, İSTANBUL yolunda başladı'));
o.sonuc('çalışan müşteri adına talep açar', !!T1);
o.sonuc('kaynak dukkan', (await o.q('select kaynak from talepler where id = $1', [T1]))[0]?.kaynak === 'dukkan');
o.sonuc('devredilmiş araçla → arac_size_ait_degil', hata(await ac(U.calisanA, M.m1A, ESKI, 'ariza', 'X'), 'arac_size_ait_degil'));
o.sonuc('B dükkânının müşterisiyle → yetki_yok', hata(await ac(U.calisanA, MB, AB, 'ariza', 'X'), 'yetki_yok'));
o.sonuc('B üyesi A adına açamaz', hata(await o.olarak(U.sahipB, 'select talep_ac_dukkan($1, $2, $3, $4, $5)', [D.A, M.m1A, A.arac1, 'ariza', 'X']), 'yetki_yok'));
const TG = tek(await ac(U.calisanA, M.m2A, null, 'genel_soru', 'Cumartesi açık mısınız?'));
o.sonuc('genel soru araçsız açılır', !!TG);
o.sonuc('2001 karakter → gecersiz_bilgi', hata(await ac(U.calisanA, M.m1A, A.arac1, 'ariza', 'x'.repeat(2001)), 'gecersiz_bilgi'));
o.sonuc('müşteri talep_olustur 2001 karakter → gecersiz_bilgi',
  hata(await o.olarak(U.m1, `select talep_olustur($1, $2, 'ariza', $3)`, [D.A, A.arac1, 'x'.repeat(2001)]), 'gecersiz_bilgi'));

// ---------- liste, arama, sayfalama ----------
const T3 = tek(await o.olarak(U.m1, `select talep_olustur($1, $2, 'ariza', 'Klima soğutmuyor') as id`, [D.A, A.arac1]));
await o.q(`update talepler set guncelleme = '2026-01-01T10:00:00Z' where id = any($1::uuid[])`, [[T1, TG, T3]]);
const liste = (u, sorgu) => o.olarak(u, 'select talepleri_listele($1, $2::jsonb) as l', [D.A, JSON.stringify(sorgu)]);
const s1 = tek(await liste(U.calisanA, { limit: 2, offset: 0 })) ?? [];
const s2 = tek(await liste(U.calisanA, { limit: 2, offset: 2 })) ?? [];
const ids = [...s1, ...s2].map((r) => r.talep.id);
o.sonuc('aynı zamanlı 3 talepte sayfalar kesişmez', ids.length === 3 && new Set(ids).size === 3, JSON.stringify(ids));
const ara = tek(await liste(U.calisanA, { limit: 50, offset: 0, arama: 'istanbul' })) ?? [];
o.sonuc('"istanbul" araması İSTANBUL geçen talebi bulur', ara.length === 1 && ara[0].talep.id === T1);
const plaka = tek(await liste(U.calisanA, { limit: 50, offset: 0, arama: '42 abc' })) ?? [];
o.sonuc('plakayla arama', plaka.length === 2);
const satir = s1.concat(s2).find((r) => r.talep.id === T1);
o.sonuc('satırda müşteri, araç, okunmamış, medya sayısı', satir?.musteri?.ad === 'Ahmet Yılmaz' && satir?.arac?.plaka === '42ABC123'
  && typeof satir?.okunmamis === 'boolean' && satir?.medyaSayisi === 0, JSON.stringify(satir));
o.sonuc('B üyesi listeleyemez', hata(await liste(U.sahipB, { limit: 50, offset: 0 }), 'yetki_yok'));
o.sonuc('müşteri hesabı listeleyemez', hata(await liste(U.m1, { limit: 50, offset: 0 }), 'yetki_yok'));
o.sonuc('limit 500 → gecersiz_bilgi', hata(await liste(U.calisanA, { limit: 500, offset: 0 }), 'gecersiz_bilgi'));
const acik = tek(await liste(U.calisanA, { limit: 50, offset: 0, durum: 'acik' })) ?? [];
o.sonuc('açık süzgeci', acik.length === 3);

// ---------- detay ve okunmamış ----------
const sayi = async () => tek(await o.olarak(U.calisanA, 'select talep_sayilari($1) as s', [D.A]));
await o.olarak(U.calisanA, 'select talep_okundu($1)', [T3]);
await o.olarak(U.m1, `select talep_mesaj_yaz($1, 'Ne zaman bakabilirsiniz?')`, [T3]);
o.sonuc('müşteri mesajı okunmamış sayar', (await sayi())?.okunmamis >= 1, JSON.stringify(await sayi()));
const once = (await sayi()).okunmamis;
await o.olarak(U.calisanA, 'select talep_okundu($1)', [T3]);
o.sonuc('üye okuyunca okunmamış azalır', (await sayi()).okunmamis === once - 1);
o.sonuc('yeni sayısı', (await sayi()).yeni === 3);
{
  const sy = await sayi();
  await o.olarak(U.m1, `select talep_olustur($1, null, 'genel_soru', 'Rozet denemesi')`, [D.A]);
  const sy2 = await sayi();
  o.sonuc('rozet: yeni ve okunmamış talep bir kez sayılır', sy2.yeni === sy.yeni + 1 && sy2.okunmamis === sy.okunmamis + 1 && sy2.rozet === sy.rozet + 1, JSON.stringify([sy, sy2]));
  await o.q(`update talepler set durum = 'iptal' where aciklama = 'Rozet denemesi'`);
}
o.sonuc('mesaj 2001 karakter → gecersiz_bilgi', hata(await o.olarak(U.m1, 'select talep_mesaj_yaz($1, $2)', [T3, 'x'.repeat(2001)]), 'gecersiz_bilgi'));
const det = tek(await o.olarak(U.calisanA, 'select talep_detay($1) as d', [T3]));
o.sonuc('detay: talep, müşteri, araç, mesajlar', det?.talep?.id === T3 && det?.musteri?.id === M.m1A && det?.arac?.id === A.arac1
  && det?.mesajlar?.length === 1 && Array.isArray(det?.cevaplar) && Array.isArray(det?.medya) && Array.isArray(det?.randevular), JSON.stringify(det));
o.sonuc('B üyesi detayı göremez', hata(await o.olarak(U.sahipB, 'select talep_detay($1)', [T3]), 'yetki_yok'));
o.sonuc('müşteri kendi talebinin okundusunu işaretler', !(await o.olarak(U.m1, 'select talep_okundu($1)', [T3])).hata);
o.sonuc('başka müşteri okundu işaretleyemez', hata(await o.olarak(U.m2, 'select talep_okundu($1)', [T3]), 'yetki_yok'));

// ---------- geçerli cevap en son cevap ----------
const cevapla = (t, tutar) => o.olarak(U.calisanA, `select talep_cevapla($1, 'net', $2, null, null, null, null, null) as id`, [t, tutar]);
const C1 = tek(await cevapla(T3, 100000));
const C2 = tek(await cevapla(T3, 120000));
o.sonuc('eski cevap kabul edilemez → cevap_eskidi', hata(await o.olarak(U.m1, 'select talep_cevabini_kabul_et($1)', [C1]), 'cevap_eskidi'));
o.sonuc('son cevap kabul edilir', !(await o.olarak(U.m1, 'select talep_cevabini_kabul_et($1)', [C2])).hata);

// ---------- talepten iş emri ----------
const R = tek(await o.olarak(U.m1, `select randevu_iste($1, $2, (current_date + 7)::date, 'ogle', $3) as id`, [D.A, A.arac1, T3]));
const ayarYok = (await o.q('select 1 from dukkan_ayarlari where dukkan_id = $1', [D.A])).length === 0;
if (ayarYok) await o.q('insert into dukkan_ayarlari (dukkan_id) values ($1)', [D.A]);
await o.q(`update randevular set gun = (select d::date from generate_series(current_date + 1, current_date + 14, '1 day') d where extract(dow from d) between 1 and 6 limit 1) where id = $1`, [R]);
await o.olarak(U.calisanA, 'select randevu_onayla($1)', [R]);
const IE = tek(await o.olarak(U.calisanA, 'select talepten_is_emri_ac($1, 150000) as id', [T3]));
o.sonuc('talepten iş emri açılır', !!IE);
const kalemler = await o.q('select tur, birim_fiyat, onayli from is_emri_kalemleri where is_emri_id = $1', [IE]);
o.sonuc('kabul edilen net fiyat KDV hariç işçilik kalemi olur', kalemler.length === 1 && Number(kalemler[0].birim_fiyat) === 100000
  && kalemler[0].tur === 'iscilik' && kalemler[0].onayli === true, JSON.stringify(kalemler));
o.sonuc('talep is_emrine_dondu', (await o.q('select durum, is_emri_id from talepler where id = $1', [T3]))[0]?.durum === 'is_emrine_dondu');
o.sonuc('bağlı randevu geldi', (await o.q('select durum, is_emri_id from randevular where id = $1', [R]))[0]?.durum === 'geldi');
o.sonuc('ikinci çağrı → talep_durumu_uygun_degil', hata(await o.olarak(U.calisanA, 'select talepten_is_emri_ac($1)', [T3]), 'talep_durumu_uygun_degil'));
o.sonuc('randevudan ikinci iş emri açılamaz', hata(await o.olarak(U.calisanA, 'select randevudan_is_emri_ac($1)', [R]), 'randevu_durumu_uygun_degil'));
o.sonuc('iş emrinde km ve durum geçmişi', (await o.q(`select km from is_emirleri where id = $1`, [IE]))[0]?.km === 150000
  && (await o.q(`select count(*)::int as n from is_emri_durum_gecmisi where is_emri_id = $1 and durum = 'kabul'`, [IE]))[0].n === 1);
o.sonuc('genel soru iş emrine dönmez', hata(await o.olarak(U.calisanA, 'select talepten_is_emri_ac($1)', [TG]), 'talep_durumu_uygun_degil'));
o.sonuc('B üyesi çeviremez', hata(await o.olarak(U.sahipB, 'select talepten_is_emri_ac($1)', [T1]), 'yetki_yok'));
// araç devredildiyse
const TD = tek(await ac(U.calisanA, M.m1A, A.arac1, 'ariza', 'Devir öncesi talep'));
await o.q(`update arac_sahiplikleri set bitis = now() where arac_id = $1 and bitis is null`, [A.arac1]);
await o.q(`insert into arac_sahiplikleri (dukkan_id, arac_id, musteri_id, baslangic) values ($1, $2, $3, now())`, [D.A, A.arac1, M.m2A]);
await o.q(`update araclar set guncel_sahip_id = $2 where id = $1`, [A.arac1, M.m2A]);
o.sonuc('araç devredildiyse → arac_sahibi_degisti', hata(await o.olarak(U.calisanA, 'select talepten_is_emri_ac($1)', [TD]), 'arac_sahibi_degisti'));

// ---------- kapatma ----------
const TK = tek(await ac(U.calisanA, M.m2A, A.arac2, 'ariza', 'Kapatılacak'));
o.sonuc('yeni talep kapatılamaz', hata(await o.olarak(U.calisanA, 'select talep_kapat($1)', [TK]), 'talep_durumu_uygun_degil'));
await cevapla(TK, 50000);
o.sonuc('cevaplanan talep kapatılır', !(await o.olarak(U.calisanA, 'select talep_kapat($1)', [TK])).hata
  && (await o.q('select durum from talepler where id = $1', [TK]))[0]?.durum === 'kapandi');

// ---------- iç yardımcı istemciye kapalı ----------
o.sonuc('talep_fiyatini_kaleme_tasi istemciye kapalı', !!(await o.olarak(U.sahipA, 'select talep_fiyatini_kaleme_tasi($1, $2)', [T1, IE])).hata);

// ---------- pasif abonelik ----------
const TP = tek(await ac(U.calisanA, M.m2A, A.arac2, 'ariza', 'Pasif öncesi'));
await o.q(`update dukkanlar set abonelik_durumu = 'pasif' where id = $1`, [D.A]);
o.sonuc('pasifte talep_ac_dukkan → abonelik_pasif', hata(await ac(U.calisanA, M.m2A, A.arac2, 'ariza', 'X'), 'abonelik_pasif'));
o.sonuc('pasifte talepten_is_emri_ac → abonelik_pasif', hata(await o.olarak(U.calisanA, 'select talepten_is_emri_ac($1)', [TP]), 'abonelik_pasif'));
o.sonuc('pasifte müşteri mesaj yazar', !(await o.olarak(U.m2, `select talep_mesaj_yaz($1, 'Merhaba')`, [TP])).hata);
await o.q(`update dukkanlar set abonelik_durumu = 'aktif' where id = $1`, [D.A]);

// =====================================================================
// Task 2: randevular — liste, usta adına randevu, ayarlar
// =====================================================================
const gun = async (sql) => (await o.q(sql))[0].d.toISOString().slice(0, 10);
const G = await gun(`select d::date as d from generate_series(current_date + 1, current_date + 20, '1 day') d where extract(dow from d) between 1 and 6 limit 1`);
const G2 = await gun(`select d::date as d from generate_series(current_date + 1, current_date + 20, '1 day') d where extract(dow from d) between 1 and 6 offset 1 limit 1`);
const PZ = await gun(`select d::date as d from generate_series(current_date + 1, current_date + 20, '1 day') d where extract(dow from d) = 0 limit 1`);
const IL = await gun(`select (current_date + 70)::date as d`);
await o.q(`update dukkan_ayarlari set randevu_sabah_kapasite = 2, randevu_ogle_kapasite = 2 where dukkan_id = $1`, [D.A]);
// (yukarıda arac1 m2'ye devredildi; m2'nin araçları: arac1, arac2, ESKI)
const olustur = (u, musteri, arac, g, aralik, talep = null) =>
  o.olarak(u, 'select randevu_olustur_dukkan($1, $2, $3, $4::date, $5, $6) as id', [D.A, musteri, arac, g, aralik, talep]);
const RD1 = tek(await olustur(U.calisanA, M.m2A, A.arac2, G, 'sabah'));
const RD2 = tek(await olustur(U.calisanA, M.m2A, ESKI, G, 'sabah'));
o.sonuc('usta adına randevu doğrudan onaylı', !!RD1 && !!RD2 && (await o.q('select durum from randevular where id = $1', [RD1]))[0]?.durum === 'onaylandi');
o.sonuc('kapasite dolunca → aralik_dolu', hata(await olustur(U.calisanA, M.m2A, A.arac1, G, 'sabah'), 'aralik_dolu'));
o.sonuc('Pazar → aralik_dolu', hata(await olustur(U.calisanA, M.m2A, A.arac2, PZ, 'ogle'), 'aralik_dolu'));
o.sonuc('devredilmiş araçla → arac_size_ait_degil', hata(await olustur(U.calisanA, M.m1A, A.arac1, G, 'ogle'), 'arac_size_ait_degil'));
o.sonuc('B üyesi A adına randevu açamaz', hata(await olustur(U.sahipB, M.m2A, A.arac2, G, 'ogle'), 'yetki_yok'));
const TR = tek(await ac(U.calisanA, M.m2A, A.arac2, 'ariza', 'Randevu bağlanacak'));
const RD3 = tek(await olustur(U.calisanA, M.m2A, A.arac2, G2, 'sabah', TR));
o.sonuc('talebe bağlı randevu talebi randevu_alindi yapar', !!RD3 && (await o.q('select durum from talepler where id = $1', [TR]))[0]?.durum === 'randevu_alindi');
o.sonuc('başka müşterinin talebiyle → yetki_yok', hata(await olustur(U.calisanA, M.m2A, A.arac2, G2, 'ogle', T1), 'yetki_yok'));

const rListe = (u, b, s) => o.olarak(u, 'select randevulari_listele($1, $2::date, $3::date) as l', [D.A, b, s]);
o.sonuc('62 günden uzun aralık → gecersiz_bilgi', hata(await rListe(U.calisanA, G, IL), 'gecersiz_bilgi'));
o.sonuc('B üyesi listeleyemez', hata(await rListe(U.sahipB, G, G2), 'yetki_yok'));
const rl = tek(await rListe(U.calisanA, G, G2)) ?? [];
const r1s = rl.find((r) => r.randevu.id === RD1);
o.sonuc('satırda müşteri, araç, işaretler', r1s?.musteri?.ad === 'Mehmet Kaya' && r1s?.arac?.plaka === '42XYZ987'
  && r1s?.gunKapali === false && r1s?.kapasiteAsildi === false, JSON.stringify(r1s));
o.sonuc('sıra: gün, sabah önce', rl.length >= 3 && rl[0].randevu.gun <= rl[rl.length - 1].randevu.gun);
o.sonuc('talep bağlantısı satırda', rl.find((r) => r.randevu.id === RD3)?.talep?.id === TR);

// Ayarlar
const ayar = (u) => o.olarak(u, 'select randevu_ayarlari($1) as a', [D.A]);
const ayarYaz = (u, b) => o.olarak(u, 'select randevu_ayarlarini_guncelle($1, $2::jsonb)', [D.A, JSON.stringify(b)]);
o.sonuc('çalışan ayarları okur', tek(await ayar(U.calisanA))?.sabahKapasite === 2);
o.sonuc('çalışan ayar değiştiremez', hata(await ayarYaz(U.calisanA, { sabahKapasite: 1, ogleKapasite: 2, kapaliGunler: [0], kapaliTarihler: [] }), 'yetki_yok'));
o.sonuc('kapasite 51 → gecersiz_bilgi', hata(await ayarYaz(U.sahipA, { sabahKapasite: 51, ogleKapasite: 2, kapaliGunler: [0], kapaliTarihler: [] }), 'gecersiz_bilgi'));
o.sonuc('hafta günü 7 → gecersiz_bilgi', hata(await ayarYaz(U.sahipA, { sabahKapasite: 1, ogleKapasite: 2, kapaliGunler: [7], kapaliTarihler: [] }), 'gecersiz_bilgi'));
const dun = (await o.q(`select (current_date - 1)::text as d`))[0].d;
o.sonuc('sahip ayar değiştirir', !(await ayarYaz(U.sahipA, { sabahKapasite: 1, ogleKapasite: 2, kapaliGunler: [0], kapaliTarihler: [G2, dun] })).hata);
const a2 = tek(await ayar(U.sahipA));
o.sonuc('geçmiş kapalı tarih atılır', JSON.stringify(a2?.kapaliTarihler) === JSON.stringify([G2]), JSON.stringify(a2));
o.sonuc('kapasite düşünce onaylılar iptal olmaz', (await o.q(`select count(*)::int as n from randevular where id = any($1::uuid[]) and durum = 'onaylandi'`, [[RD1, RD2]]))[0].n === 2);
const rl2 = tek(await rListe(U.calisanA, G, G2)) ?? [];
o.sonuc('kapasite aşıldı işareti', rl2.find((r) => r.randevu.id === RD1)?.kapasiteAsildi === true);
o.sonuc('kapalı gün işareti', rl2.find((r) => r.randevu.id === RD3)?.gunKapali === true);

// Sayaçlar
const rSay = async () => tek(await o.olarak(U.calisanA, 'select randevu_sayilari($1) as s', [D.A]));
const istekOnce = (await rSay())?.bekleyenIstek;
const RI = tek(await o.olarak(U.m2, `select randevu_iste($1, $2, $3::date, 'ogle') as id`, [D.A, A.arac2, G]));
o.sonuc('müşteri isteği bekleyen sayısını artırır', (await rSay())?.bekleyenIstek === istekOnce + 1);
await o.olarak(U.calisanA, 'select randevu_onayla($1)', [RI]);
o.sonuc('onay sonrası azalır', (await rSay())?.bekleyenIstek === istekOnce && typeof (await rSay())?.bugun === 'number');
o.sonuc('B üyesi sayacı göremez', hata(await o.olarak(U.sahipB, 'select randevu_sayilari($1)', [D.A]), 'yetki_yok'));

// Pasif abonelik
await o.q(`update dukkanlar set abonelik_durumu = 'pasif' where id = $1`, [D.A]);
o.sonuc('pasifte randevu_olustur_dukkan → abonelik_pasif', hata(await olustur(U.calisanA, M.m2A, A.arac2, G2, 'ogle'), 'abonelik_pasif'));
o.sonuc('pasifte ayar değişmez', hata(await ayarYaz(U.sahipA, { sabahKapasite: 3, ogleKapasite: 2, kapaliGunler: [0], kapaliTarihler: [] }), 'abonelik_pasif'));
await o.q(`update dukkanlar set abonelik_durumu = 'aktif' where id = $1`, [D.A]);

// ---------- Codex incelemesi ----------
// KDV: kalem brütü kabul edilen tutarı aşmaz; mümkünse tam tutar
const brut = async (ie) => Number((await o.q('select kalem_brut(adet, birim_fiyat, kdv_orani) as b from is_emri_kalemleri where is_emri_id = $1', [ie]))[0]?.b);
for (const [tutar, beklenen] of [[12003, 12002], [12001, 12001]]) {
  const t = tek(await ac(U.calisanA, M.m2A, A.arac2, 'ariza', `KDV ${tutar}`));
  const c = tek(await o.olarak(U.calisanA, `select talep_cevapla($1, 'net', $2, null, null, null, null, null) as id`, [t, tutar]));
  await o.olarak(U.m2, 'select talep_cevabini_kabul_et($1)', [c]);
  const ie = tek(await o.olarak(U.calisanA, 'select talepten_is_emri_ac($1) as id', [t]));
  const b = await brut(ie);
  o.sonuc(`kabul ${tutar} kuruş → kalem brütü ${beklenen}`, b === beklenen, String(b));
}

// Talebe bağlı birden fazla randevu: tek iş emri, diğerleri iptal
const ekRandevu = async (t, gunEk, durum) => (await o.q(
  `insert into randevular (dukkan_id, musteri_id, arac_id, talep_id, gun, aralik, durum) values ($1, $2, $3, $4, current_date + $5::int, 'ogle', $6) returning id`,
  [D.A, M.m2A, A.arac2, t, gunEk, durum]))[0].id;
const TX = tek(await ac(U.calisanA, M.m2A, A.arac2, 'ariza', 'İki randevulu talep'));
const RX1 = await ekRandevu(TX, 30, 'onaylandi');
const RX2 = await ekRandevu(TX, 31, 'onaylandi');
const IEX = tek(await o.olarak(U.calisanA, 'select randevudan_is_emri_ac($1) as id', [RX1]));
o.sonuc('randevudan iş emri: diğer bağlı randevu iptal olur', !!IEX && (await o.q('select durum from randevular where id = $1', [RX2]))[0]?.durum === 'iptal');
const RX3 = await ekRandevu(TX, 32, 'onaylandi');
o.sonuc('iş emrine dönmüş talebin randevusundan ikinci iş emri açılmaz', hata(await o.olarak(U.calisanA, 'select randevudan_is_emri_ac($1)', [RX3]), 'talep_durumu_uygun_degil'));
o.sonuc('talebin iş emri bağlantısı değişmez', (await o.q('select is_emri_id from talepler where id = $1', [TX]))[0]?.is_emri_id === IEX);
const TY = tek(await ac(U.calisanA, M.m2A, A.arac2, 'ariza', 'İki randevu, randevusuz geldi'));
const RY1 = await ekRandevu(TY, 33, 'onaylandi');
const RY2 = await ekRandevu(TY, 34, 'istendi');
const IEY = tek(await o.olarak(U.calisanA, 'select talepten_is_emri_ac($1) as id', [TY]));
const ry = await o.q('select id, durum, is_emri_id from randevular where id = any($1::uuid[])', [[RY1, RY2]]);
o.sonuc('talepten iş emri: ilk onaylı geldi, diğer açık randevu iptal', ry.find((r) => r.id === RY1)?.durum === 'geldi'
  && ry.find((r) => r.id === RY1)?.is_emri_id === IEY && ry.find((r) => r.id === RY2)?.durum === 'iptal', JSON.stringify(ry));
o.sonuc('talep_randevularini_kapat istemciye kapalı', !!(await o.olarak(U.sahipA, 'select talep_randevularini_kapat($1, null, null)', [TY])).hata);

// Bekleyen istekler: geçmiş gün sayılmaz; liste sunucuda süzülür
const sayOnce = (await rSay())?.bekleyenIstek;
const RP = await ekRandevu(null, -3, 'istendi');
o.sonuc('geçmiş günün isteği bekleyen sayılmaz', (await rSay())?.bekleyenIstek === sayOnce);
const RF = await ekRandevu(null, 20, 'istendi');
const bek = tek(await o.olarak(U.calisanA, 'select bekleyen_randevu_istekleri($1) as l', [D.A])) ?? [];
o.sonuc('bekleyen istek listesi yalnız gelecek istekler', bek.some((r) => r.randevu.id === RF) && !bek.some((r) => r.randevu.id === RP)
  && bek.every((r) => r.randevu.durum === 'istendi') && bek.length === (await rSay())?.bekleyenIstek, JSON.stringify(bek.map((r) => r.randevu.id)));
o.sonuc('B üyesi bekleyen istekleri göremez', hata(await o.olarak(U.sahipB, 'select bekleyen_randevu_istekleri($1)', [D.A]), 'yetki_yok'));

o.bitir();
