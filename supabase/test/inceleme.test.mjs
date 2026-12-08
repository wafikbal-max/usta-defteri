// Codex incelemesinde (Plan 1 sonu) bulunan açıkların testleri
import { kur, engellendi } from './ortam.mjs';
import { U, D, M, A, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);
const hata = (r, kod) => new RegExp(kod).test(r.hata ?? '');
const yil = new Date().getFullYear();

// B dükkânında araç ve iş emri
const MB = '00000000-0000-0000-0000-0000000b0101', AB = '00000000-0000-0000-0000-0000000b0a01', IEB = '00000000-0000-0000-0000-0000000b0e01';
await o.q(`insert into musteriler (id, dukkan_id, ad, telefon) values ($1, $2, 'B Müşteri', '905550000101')`, [MB, D.B]);
await o.q(`insert into araclar (id, dukkan_id, plaka, guncel_sahip_id) values ($1, $2, '34BB101', $3)`, [AB, D.B, MB]);
await o.q(`insert into is_emirleri (id, dukkan_id, no, arac_id, musteri_id) values ($1, $2, '2026-0001', $3, $4)`, [IEB, D.B, AB, MB]);

// C1: dükkânlar arası ilişki
const s1 = await o.olarak(U.calisanA, `insert into arac_sahiplikleri (dukkan_id, arac_id, musteri_id, baslangic, bitis) values ($1, $2, $3, now() - interval '2 day', now() - interval '1 day') returning id`, [D.A, AB, M.m1A]);
o.sonuc('A üyesi B aracına sahiplik bağlayamaz', hata(s1, 'dukkan_uyusmazligi'), JSON.stringify(s1));
o.sonuc('A üyesi B iş emrine takip linki açamaz', !!(await o.olarak(U.calisanA, `select takip_linki_olustur($1) as t`, [IEB])).hata);
const ieX = await o.olarak(U.calisanA, `insert into is_emirleri (dukkan_id, no, arac_id, musteri_id) values ($1, 'X-1', $2, $3) returning id`, [D.A, AB, M.m1A]);
// Plan 2: üyeler is_emirleri'ne doğrudan hiç yazamaz (dogrudan_is_emri_yok); dükkân uyuşmazlığını yönetici yazmasında da sına
o.sonuc('A üyesi B aracıyla iş emri açamaz', hata(ieX, 'dukkan_uyusmazligi|dogrudan_is_emri_yok'), JSON.stringify(ieX));
let ieY = '';
try { await o.q(`insert into is_emirleri (dukkan_id, no, arac_id, musteri_id) values ($1, 'X-2', $2, $3)`, [D.A, AB, M.m1A]); } catch (e) { ieY = e.message; }
o.sonuc('yönetici yazmasında da B aracıyla A iş emri olmaz → dukkan_uyusmazligi', /dukkan_uyusmazligi/.test(ieY), ieY);

// C2: teklif kalemleri aynı iş emrinden olmalı
const IE = '00000000-0000-0000-0000-00000000e301', IE2 = '00000000-0000-0000-0000-00000000e302';
const K1 = '00000000-0000-0000-0000-00000000f301', K2 = '00000000-0000-0000-0000-00000000f302';
await o.q(`insert into is_emirleri (id, dukkan_id, no, arac_id, musteri_id, durum) values ($1, $3, '2026-0101', $4, $5, 'onay_bekliyor'), ($2, $3, '2026-0102', $6, $7, 'kabul')`, [IE, IE2, D.A, A.arac1, M.m1A, A.arac2, M.m2A]);
await o.q(`insert into is_emri_kalemleri (id, dukkan_id, is_emri_id, tur, aciklama, adet, birim_fiyat, kdv_orani, onayli) values
  ($1, $3, $4, 'parca', 'Küçük parça', 0.25, 10, 20, false), ($2, $3, $5, 'parca', 'Başka işin parçası', 1, 50000, 20, false)`, [K1, K2, D.A, IE, IE2]);
const tkKarisik = await o.olarak(U.calisanA, `insert into teklifler (dukkan_id, is_emri_id, kalem_idler) values ($1, $2, $3) returning id`, [D.A, IE, [K1, K2]]);
o.sonuc('başka iş emrinin kalemi teklife giremez', hata(tkKarisik, 'teklif_kalemi_uyusmuyor'), JSON.stringify(tkKarisik));

// I8: satır toplamı uygulamadaki kuralla (önce net yuvarla, sonra KDV)
const TK = (await o.olarak(U.calisanA, `insert into teklifler (dukkan_id, is_emri_id, kalem_idler) values ($1, $2, $3) returning id`, [D.A, IE, [K1]])).rows?.[0]?.id;
await o.olarak(U.m1, 'select teklif_karari_ver($1, $2)', [TK, [K1]]);
const metin = (await o.q('select onay_metni from onay_kayitlari where teklif_id = $1', [TK]))[0]?.onay_metni ?? '';
o.sonuc('0,25 x 0,10 ₺ %20 KDV → 0,04 ₺ (net 3 kr + KDV 1 kr)', metin.includes('0,04 ₺'), metin);

// I7: teslim kilidi, onay kanıtı, cari
await o.q(`update is_emirleri set durum = 'teslim' where id = $1`, [IE]);
o.sonuc('teslim edilmiş iş emri değiştirilemez', engellendi(await o.olarak(U.sahipA, `update is_emirleri set sikayet = 'X' where id = $1 returning id`, [IE])));
o.sonuc('teslim edilmiş iş emrinin kalemi değiştirilemez', engellendi(await o.olarak(U.sahipA, `update is_emri_kalemleri set birim_fiyat = 1 where id = $1 returning id`, [K1])));
o.sonuc('onay kanıtı değiştirilemez', engellendi(await o.olarak(U.sahipA, `update onay_kayitlari set onay_metni = 'X' where teklif_id = $1 returning id`, [TK])));
o.sonuc('onay kanıtı silinemez', engellendi(await o.olarak(U.sahipA, `delete from onay_kayitlari where teklif_id = $1 returning id`, [TK])));
o.sonuc('üye doğrudan ödeme yazamaz (tahsilat fonksiyonu şart)', engellendi(await o.olarak(U.calisanA, `insert into cari_hareketler (dukkan_id, musteri_id, tur, tutar) values ($1, $2, 'odeme', 1000) returning id`, [D.A, M.m1A])));
o.sonuc('üye borç yazabilir', (await o.olarak(U.calisanA, `insert into cari_hareketler (dukkan_id, musteri_id, tur, tutar) values ($1, $2, 'borc', 1000) returning id`, [D.A, M.m1A])).rows?.length === 1);

// I2 / I11: hesap bağlama ve abonelik alanları korunur
o.sonuc('çalışan hesap_id değiştiremez', engellendi(await o.olarak(U.calisanA, `update musteriler set hesap_id = $1 where id = $2 returning id`, [U.yabanci, M.m2A])));
o.sonuc('çalışan kayit_durumu değiştiremez', engellendi(await o.olarak(U.calisanA, `update musteriler set kayit_durumu = 'onay_bekliyor' where id = $1 returning id`, [M.m2A])));
o.sonuc('çalışan hesaplı müşteri ekleyemez', engellendi(await o.olarak(U.calisanA, `insert into musteriler (dukkan_id, ad, telefon, hesap_id) values ($1, 'X', '905550000102', $2) returning id`, [D.A, U.yabanci])));
o.sonuc('çalışan müşterinin adresini değiştirebilir', (await o.olarak(U.calisanA, `update musteriler set adres = 'Selçuklu' where id = $1 returning id`, [M.m2A])).rows?.length === 1);
o.sonuc('sahip aboneliği değiştiremez', engellendi(await o.olarak(U.sahipA, `update dukkanlar set abonelik_durumu = 'pasif' where id = $1 returning id`, [D.A])));
o.sonuc('sahip iş emri sayacını değiştiremez', engellendi(await o.olarak(U.sahipA, `update dukkanlar set is_emri_sayaci = 999 where id = $1 returning id`, [D.A])));
o.sonuc('platform yöneticisi aboneliği değiştirir', (await o.olarak(U.platform, `update dukkanlar set abonelik_durumu = 'aktif' where id = $1 returning id`, [D.A])).rows?.length === 1);

// I13: platform yöneticisi dükkân açar (ayar satırı da açılır)
const yeniD = await o.olarak(U.platform, `insert into dukkanlar (ad, kod) values ('Yeni Servis', 'YENISV') returning id`);
o.sonuc('platform yöneticisi dükkân açar', yeniD.rows?.length === 1 && (await o.q('select count(*)::int as n from dukkan_ayarlari where dukkan_id = $1', [yeniD.rows?.[0]?.id]))[0].n === 1, JSON.stringify(yeniD));

// I3: takip linki sunucuda üretilir
const tl = await o.olarak(U.calisanA, `select takip_linki_olustur($1) as t`, [IE2]);
o.sonuc('takip_linki_olustur uzun rastgele token döner', (tl.rows?.[0]?.t ?? '').length >= 40, JSON.stringify(tl));
o.sonuc('kısa token doğrudan yazılamaz', engellendi(await o.olarak(U.calisanA, `insert into takip_linkleri (dukkan_id, token, is_emri_id) values ($1, 'kisa', $2) returning id`, [D.A, IE2])));

// I5: iç yardımcı istemciye kapalı
o.sonuc('aralik_dolu_mu istemciye kapalı', !!(await o.olarak(U.m1, `select aralik_dolu_mu($1, current_date + 1, 'sabah')`, [D.A])).hata);

// I1: araç el değiştirince eski sahip güncel araç satırını göremez
await o.q(`update arac_sahiplikleri set bitis = now() where arac_id = $1 and bitis is null`, [A.arac2]);
await o.q(`insert into arac_sahiplikleri (dukkan_id, arac_id, musteri_id) values ($1, $2, $3)`, [D.A, A.arac2, M.m1A]);
await o.q(`update araclar set guncel_sahip_id = $1 where id = $2`, [M.m1A, A.arac2]);
o.sonuc('eski sahip (m2) güncel araç satırını göremez', engellendi(await o.olarak(U.m2, 'select id from araclar where id = $1', [A.arac2])));
const gecmis = await o.olarak(U.m2, 'select plaka from gecmis_araclarim()');
o.sonuc('eski sahip geçmiş aracının plakasını görür', gecmis.rows?.some((r) => r.plaka === '42XYZ987'), JSON.stringify(gecmis));
o.sonuc('yeni sahip (m1) aracı görür', (await o.olarak(U.m1, 'select id from araclar where id = $1', [A.arac2])).rows?.length === 1);

// I1b: randevu müşterisi ile güncel sahip ayrışırsa iş emri açılmaz
const G = (await o.q(`select min(d)::date::text as g from generate_series(current_date + 1, current_date + 7, '1 day') d where extract(dow from d) between 1 and 6`))[0].g;
const r1 = (await o.olarak(U.m1, `select randevu_iste($1, $2, $3::date, 'sabah') as id`, [D.A, A.arac1, G])).rows?.[0]?.id;
await o.olarak(U.calisanA, 'select randevu_onayla($1)', [r1]);
await o.q(`update arac_sahiplikleri set bitis = now() where arac_id = $1 and bitis is null`, [A.arac1]);
await o.q(`insert into arac_sahiplikleri (dukkan_id, arac_id, musteri_id) values ($1, $2, $3)`, [D.A, A.arac1, M.m2A]);
o.sonuc('sahip değiştiyse randevudan iş emri açılmaz', hata(await o.olarak(U.calisanA, 'select randevudan_is_emri_ac($1)', [r1]), 'arac_sahibi_degisti'));

// I9: ayar satırı yoksa onay yapılmaz
const r2 = (await o.olarak(U.m2, `select randevu_iste($1, $2, $3::date, 'ogle') as id`, [D.A, A.arac1, G])).rows?.[0]?.id;
await o.q('delete from dukkan_ayarlari where dukkan_id = $1', [D.A]);
o.sonuc('ayar satırı yoksa onay reddedilir', !!(await o.olarak(U.calisanA, 'select randevu_onayla($1)', [r2])).hata);
await o.q('insert into dukkan_ayarlari (dukkan_id) values ($1)', [D.A]);

// I10: sayaç 4 haneyi aşınca kesilmez
await o.q(`update dukkanlar set is_emri_yili = $2, is_emri_sayaci = 9999 where id = $1`, [D.A, yil]);
o.sonuc('10.000. iş emri numarası kesilmez', (await o.q('select sonraki_is_emri_no($1) as n', [D.A]))[0].n === `${yil}-10000`);

// I12: bekleyen kayıt randevu isteyemez
const HB = '00000000-0000-0000-0000-0000000000c4';
await o.kullaniciEkle(HB);
await o.q(`update auth.users set email = 'm905550000103@musteri.usta-defteri.invalid' where id = $1`, [HB]); // kayıttaki telefon hesaptan gelir
await o.olarak(HB, `select kendi_kaydini_olustur('OMERUS', 'Bekleyen', '905550000103', '42BK103', 'Fiat', 'Linea')`);
const bArac = (await o.q(`select id from araclar where plaka = '42BK103'`))[0].id;
o.sonuc('bekleyen kayıt randevu isteyemez', !!(await o.olarak(HB, `select randevu_iste($1, $2, $3::date, 'ogle') as id`, [D.A, bArac, G])).hata);

o.bitir();
