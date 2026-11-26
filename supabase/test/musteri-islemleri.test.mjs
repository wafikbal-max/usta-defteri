// Task 8: teklif kararı (müşteri), acil çağrı, kampanya, bildirim, müşterinin kendi bilgilerini güncellemesi
import { kur, engellendi } from './ortam.mjs';
import { U, D, M, A, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);
const hata = (r, kod) => new RegExp(kod).test(r.hata ?? '');

// Teklif kararı
const IE = '00000000-0000-0000-0000-00000000e101', K1 = '00000000-0000-0000-0000-00000000f101', K2 = '00000000-0000-0000-0000-00000000f102', TK = '00000000-0000-0000-0000-00000000aa01';
await o.q(`insert into is_emirleri (id, dukkan_id, no, arac_id, musteri_id, durum) values ($1, $2, '2026-0009', $3, $4, 'onay_bekliyor')`, [IE, D.A, A.arac1, M.m1A]);
await o.q(`insert into is_emri_kalemleri (id, dukkan_id, is_emri_id, tur, aciklama, adet, birim_fiyat, kdv_orani, onayli) values
  ($1, $3, $4, 'parca', 'Ön balata', 1, 150000, 20, false), ($2, $3, $4, 'parca', 'Disk', 2, 100000, 20, false)`, [K1, K2, D.A, IE]);
await o.q(`insert into teklifler (id, dukkan_id, is_emri_id, kalem_idler) values ($1, $2, $3, $4)`, [TK, D.A, IE, [K1, K2]]);
o.sonuc('m2 başkasının teklifine karar veremez', !!(await o.olarak(U.m2, 'select teklif_karari_ver($1, $2)', [TK, [K1]])).hata);
const kr = await o.olarak(U.m1, 'select teklif_karari_ver($1, $2)', [TK, [K1]]);
o.sonuc('m1 kalem kalem karar verir', !kr.hata, JSON.stringify(kr));
const kal = await o.q('select id, onayli from is_emri_kalemleri where is_emri_id = $1 order by aciklama desc', [IE]);
o.sonuc('onaylanan kalem onaylı, diğeri onaysız ama kayıtta', kal.length === 2 && kal.find((k) => k.id === K1).onayli === true && kal.find((k) => k.id === K2).onayli === false, JSON.stringify(kal));
const tkS = (await o.q('select durum, karar_yolu from teklifler where id = $1', [TK]))[0];
o.sonuc('teklif onaylandi, yol musteri_uygulama', tkS.durum === 'onaylandi' && tkS.karar_yolu === 'musteri_uygulama', JSON.stringify(tkS));
const onay = (await o.q('select onay_metni, karar from onay_kayitlari where teklif_id = $1', [TK]))[0];
o.sonuc('onay metninde iş emri no, onaylanan toplam ve reddedilen kalem var', !!onay && onay.onay_metni.includes('2026-0009') && onay.onay_metni.includes('1.800 ₺ toplam tutarı onaylıyorum') && onay.onay_metni.includes('Reddedilen: Disk (2 adet).'), JSON.stringify(onay));
o.sonuc('ikinci karar → teklif_kapali', hata(await o.olarak(U.m1, 'select teklif_karari_ver($1, $2)', [TK, [K2]]), 'teklif_kapali'));
const TK2 = '00000000-0000-0000-0000-00000000aa02';
await o.q(`insert into teklifler (id, dukkan_id, is_emri_id, kalem_idler) values ($1, $2, $3, $4)`, [TK2, D.A, IE, [K2]]);
await o.olarak(U.m1, 'select teklif_karari_ver($1, $2)', [TK2, []]);
o.sonuc('hiç kalem onaylanmazsa teklif reddedildi', (await o.q('select durum from teklifler where id = $1', [TK2]))[0].durum === 'reddedildi');

// Acil çağrı
const ac1 = (await o.olarak(U.m1, `select acil_cagri_olustur($1, $2, 37.87, 32.48, 'Yolda kaldım') as id`, [D.A, A.arac1])).rows?.[0]?.id;
const ac2 = (await o.olarak(U.m1, `select acil_cagri_olustur($1, $2, 37.87, 32.48, 'Tekrar') as id`, [D.A, A.arac1])).rows?.[0]?.id;
o.sonuc('açık çağrı varken yenisi aynı çağrıyı döner', !!ac1 && ac1 === ac2);
o.sonuc('sahipB A\'nın acil çağrısını göremez', engellendi(await o.olarak(U.sahipB, 'select id from acil_cagrilar')));
o.sonuc('m2, m1\'in acil çağrısını göremez', engellendi(await o.olarak(U.m2, 'select id from acil_cagrilar')));
o.sonuc('müşteri çağrıyı "ilgileniyorum" yapamaz', !!(await o.olarak(U.m1, 'select acil_cagri_ilgilen($1)', [ac1])).hata);
await o.olarak(U.calisanA, 'select acil_cagri_ilgilen($1)', [ac1]);
const acS = (await o.olarak(U.m1, 'select durum, ilgilenen from acil_cagrilar where id = $1', [ac1])).rows?.[0];
o.sonuc('müşteri ilgilenildiğini görür', acS?.durum === 'ilgileniliyor' && acS.ilgilenen === U.calisanA, JSON.stringify(acS));
await o.olarak(U.calisanA, 'select acil_cagri_kapat($1)', [ac1]);
const ac3 = (await o.olarak(U.m1, `select acil_cagri_olustur($1, $2, null, null, null) as id`, [D.A, A.arac1])).rows?.[0]?.id;
o.sonuc('kapanınca yeni çağrı açılır (konumsuz da olur)', !!ac3 && ac3 !== ac1);
o.sonuc('başkasının aracıyla acil çağrı açılamaz', !!(await o.olarak(U.m1, `select acil_cagri_olustur($1, $2, null, null, null) as id`, [D.A, A.arac2])).hata);

// Kampanya
await o.q(`update musteriler set kampanya_izin_tarihi = now() where id = $1`, [M.m1A]);
await o.q(`insert into musteriler (dukkan_id, ad, telefon, kampanya_izin_tarihi) values ($1, 'Hesapsız İzinli', '905550000044', now())`, [D.A]);
o.sonuc('çalışan kampanya gönderemez', !!(await o.olarak(U.calisanA, `select kampanya_gonder('Kış bakımı', 'İşçilik %20 indirimli') as n`)).hata);
await o.q(`create or replace function kampanya_zamani() returns timestamptz language sql stable as $$ select '2026-11-30 23:30+03'::timestamptz $$`);
const kp = await o.olarak(U.sahipA, `select kampanya_gonder('Kış bakımı', 'İşçilik %20 indirimli') as n`);
o.sonuc('sahip gönderir; hedef yalnız izinli ve hesaplı müşteri', kp.rows?.[0]?.n === 1, JSON.stringify(kp));
o.sonuc('hedefe bildirim kaydı yazılır', (await o.olarak(U.m1, 'select id from bildirim_kayitlari')).rows?.length === 1);
o.sonuc('izinsiz m2 bildirim almaz', engellendi(await o.olarak(U.m2, 'select id from bildirim_kayitlari')));
o.sonuc('m1 dükkânın kampanyasını görür', (await o.olarak(U.m1, 'select id from kampanyalar')).rows?.length === 1);
o.sonuc('aynı ay ikinci kampanya → kampanya_siniri', hata(await o.olarak(U.kasaciA, `select kampanya_gonder('İkinci', 'X') as n`), 'kampanya_siniri'));
await o.q(`create or replace function kampanya_zamani() returns timestamptz language sql stable as $$ select '2026-12-01 00:30+03'::timestamptz $$`);
o.sonuc('İstanbul saatiyle yeni ayda gönderilebilir', (await o.olarak(U.kasaciA, `select kampanya_gonder('Aralık', 'Y') as n`)).rows?.[0]?.n === 1);
o.sonuc('sahipB A\'nın kampanyalarını göremez', engellendi(await o.olarak(U.sahipB, 'select id from kampanyalar')));

// Bildirim cihazı
await o.olarak(U.m1, `select bildirim_cihazi_kaydet('fcm-token-1', 'android')`);
await o.olarak(U.m2, `select bildirim_cihazi_kaydet('fcm-token-1', 'android')`);
o.sonuc('token başka kullanıcıya geçer', (await o.q(`select kullanici_id from bildirim_cihazlari where token = 'fcm-token-1'`))[0]?.kullanici_id === U.m2);
o.sonuc('m1 başkasının cihazını göremez', engellendi(await o.olarak(U.m1, 'select id from bildirim_cihazlari')));

// Müşterinin kendi bilgileri
await o.olarak(U.m1, `select bilgilerimi_guncelle($1, '{"adres":"Meram, Konya","ad":"Hacker","kampanya_izni":false}'::jsonb)`, [M.m1A]);
const mb = (await o.q('select ad, adres, kampanya_izin_tarihi from musteriler where id = $1', [M.m1A]))[0];
o.sonuc('izinli alan güncellenir, ad değişmez, kampanya izni kalkar', mb.adres === 'Meram, Konya' && mb.ad === 'Ahmet Yılmaz' && mb.kampanya_izin_tarihi === null, JSON.stringify(mb));
o.sonuc('m2, m1\'in bilgisini güncelleyemez', !!(await o.olarak(U.m2, `select bilgilerimi_guncelle($1, '{"adres":"X"}'::jsonb)`, [M.m1A])).hata);
await o.q(`update araclar set km = 100000 where id = $1`, [A.arac1]);
o.sonuc('km düşürülemez', hata(await o.olarak(U.m1, `select arac_bilgilerimi_guncelle($1, '{"km":90000}'::jsonb)`, [A.arac1]), 'km_azalamaz'));
const pl = await o.olarak(U.m1, `select arac_bilgilerimi_guncelle($1, '{"plaka":"34XYZ1","renk":"Beyaz"}'::jsonb) as t`, [A.arac1]);
const ar = (await o.q('select plaka, renk from araclar where id = $1', [A.arac1]))[0];
const tl = (await o.q('select tur, aciklama from talepler where id = $1', [pl.rows?.[0]?.t]))[0];
o.sonuc('plaka değişmez, renk değişir, genel_soru talebi açılır', ar.plaka === '42ABC123' && ar.renk === 'Beyaz' && tl?.tur === 'genel_soru' && tl.aciklama.includes('34XYZ1'), JSON.stringify({ ar, tl }));
o.sonuc('plaka yoksa null döner', (await o.olarak(U.m1, `select arac_bilgilerimi_guncelle($1, '{"km":101000}'::jsonb) as t`, [A.arac1])).rows?.[0]?.t === null);

o.bitir();
