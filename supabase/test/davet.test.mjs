// Task 4: davet kodu, hesap bağlama, kendi kendine kayıt
import { kur, engellendi } from './ortam.mjs';
import { U, D, M, A, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);

// Hesabı olmayan müşteri (A)
const YENI = '00000000-0000-0000-0000-0000000c9a01';
const H = { yeni: '00000000-0000-0000-0000-0000000000c9', baska: '00000000-0000-0000-0000-0000000000c8', kendi: '00000000-0000-0000-0000-0000000000c7' };
for (const id of Object.values(H)) await o.kullaniciEkle(id);
await o.q(`insert into musteriler (id, dukkan_id, ad, telefon) values ($1, $2, 'Hasan Demir', '905550000010')`, [YENI, D.A]);

const d1 = await o.olarak(U.calisanA, 'select davet_olustur($1) as kod', [YENI]);
const kod1 = d1.rows?.[0]?.kod;
o.sonuc('davet_olustur 6 haneli kod döner', /^[0-9]{6}$/.test(kod1 ?? ''), JSON.stringify(d1));
const ham = await o.q(`select count(*)::int as n from davetler where kod_ozeti = $1`, [kod1]);
o.sonuc('kodun kendisi saklanmaz', ham[0].n === 0);
o.sonuc('başka dükkânın sahibi davet oluşturamaz', !!(await o.olarak(U.sahipB, 'select davet_olustur($1) as kod', [YENI])).hata);

const yetkisiz = await o.olarak(H.yeni, 'select davet_kullan($1, $2, $3) as m', ['905550000010', kod1, H.yeni]);
o.sonuc('authenticated kullanıcı davet_kullan çağıramaz', !!yetkisiz.hata, JSON.stringify(yetkisiz));

for (const [ad, tel, k] of [['yanlış kod', '905550000010', kod1 === '000000' ? '111111' : '000000'], ['yanlış telefon', '905550000099', kod1]]) {
  const r = await o.servis('select davet_kullan($1, $2, $3) as m', [tel, k, H.yeni]);
  o.sonuc(`${ad} → davet_gecersiz`, /davet_gecersiz/.test(r.hata ?? ''), JSON.stringify(r));
}

// Yeni davet eskisini geçersiz kılar
const kod2 = (await o.olarak(U.calisanA, 'select davet_olustur($1) as kod', [YENI])).rows?.[0]?.kod;
const eski = await o.servis('select davet_kullan($1, $2, $3) as m', ['905550000010', kod1, H.yeni]);
o.sonuc('yeni davet eski kodu geçersiz kılar', kod1 === kod2 ? true : /davet_gecersiz/.test(eski.hata ?? ''), JSON.stringify(eski));

const ok = await o.servis('select davet_kullan($1, $2, $3) as m', ['905550000010', kod2, H.yeni]);
o.sonuc('doğru kod + telefon hesabı bağlar', ok.rows?.[0]?.m === YENI, JSON.stringify(ok));
o.sonuc('bağlanan hesap kendi kaydını görür', (await o.olarak(H.yeni, 'select id from musteriler')).rows?.length === 1);
const ikinci = await o.servis('select davet_kullan($1, $2, $3) as m', ['905550000010', kod2, H.baska]);
o.sonuc('kod ikinci kez kullanılamaz', /davet_gecersiz/.test(ikinci.hata ?? ''), JSON.stringify(ikinci));

// Süresi geçmiş
const kod3 = (await o.olarak(U.calisanA, 'select davet_olustur($1) as kod', [YENI])).rows?.[0]?.kod;
await o.q(`update davetler set son_kullanma = now() - interval '1 minute' where musteri_id = $1 and kullanildi is null`, [YENI]);
const sure = await o.servis('select davet_kullan($1, $2, $3) as m', ['905550000010', kod3, H.baska]);
o.sonuc('süresi geçmiş kod → davet_gecersiz', /davet_gecersiz/.test(sure.hata ?? ''), JSON.stringify(sure));

// Şifre unutma / numara değişimi: yeni davetle başka hesap bağlanır, eski hesap erişimi kaybeder
const kod4 = (await o.olarak(U.calisanA, 'select davet_olustur($1) as kod', [YENI])).rows?.[0]?.kod;
await o.servis('select davet_kullan($1, $2, $3) as m', ['905550000010', kod4, H.baska]);
o.sonuc('yeni davetle bağlanınca eski hesap kaydı göremez', engellendi(await o.olarak(H.yeni, 'select id from musteriler')));

o.sonuc('müşteri davetleri göremez', engellendi(await o.olarak(U.m1, 'select id from davetler')));
o.sonuc('çalışan davetleri görür', (await o.olarak(U.calisanA, 'select id from davetler')).rows?.length >= 1);

// Review Focus 2: aynı hesap iki dükkânda
const M1B = '00000000-0000-0000-0000-0000000c1b01';
await o.q(`insert into musteriler (id, dukkan_id, ad, telefon) values ($1, $2, 'Ahmet Yılmaz', '905550000001')`, [M1B, D.B]);
const kodB = (await o.olarak(U.sahipB, 'select davet_olustur($1) as kod', [M1B])).rows?.[0]?.kod;
await o.servis('select davet_kullan($1, $2, $3) as m', ['905550000001', kodB, U.m1]);
o.sonuc('m1 iki dükkânı da görür', (await o.olarak(U.m1, 'select id from dukkanlar')).rows?.length === 2);
const sAgorur = await o.olarak(U.sahipA, 'select id from musteriler where id = $1', [M1B]);
o.sonuc('sahipA, m1\'in B\'deki kaydını göremez', engellendi(sAgorur), JSON.stringify(sAgorur));

// Kendi kendine kayıt
await o.q(`update auth.users set email = 'm905550000001@musteri.usta-defteri.invalid' where id = $1`, [H.kendi]); // kayıttaki telefon hesaptan gelir
const kk = await o.olarak(H.kendi, `select kendi_kaydini_olustur('OMERUS', 'Ahmet Y.', '905550000001', '42ABC999', 'Opel', 'Astra') as id`);
const bekleyen = kk.rows?.[0]?.id;
o.sonuc('bilinen telefonla kendi kaydı yeni bekleyen kayıt açar', !!bekleyen, JSON.stringify(kk));
const durum = await o.q('select kayit_durumu from musteriler where id = $1', [bekleyen]);
o.sonuc('kayıt onay_bekliyor', durum[0]?.kayit_durumu === 'onay_bekliyor');
const gecmis = await o.olarak(H.kendi, 'select id from musteriler where id = $1', [M.m1A]);
o.sonuc('bekleyen hesap eski müşterinin kaydını göremez', engellendi(gecmis));
const bk = await o.olarak(H.kendi, 'select count(*)::int as n from bekleyen_kayitlarim()');
o.sonuc('bekleyen_kayitlarim() bekleyen kaydı döner', bk.rows?.[0]?.n === 1, JSON.stringify(bk));
const yanlisKod = await o.olarak(H.kendi, `select kendi_kaydini_olustur('YOKYOK', 'Xx', '905550000077', '42AB1', 'X', 'Y') as id`);
o.sonuc('yanlış dükkân kodu → dukkan_bulunamadi', /dukkan_bulunamadi/.test(yanlisKod.hata ?? ''), JSON.stringify(yanlisKod));

o.sonuc('müşteri kaydı onaylayamaz', !!(await o.olarak(U.m2, 'select kaydi_onayla($1, $2)', [bekleyen, M.m1A])).hata);
const birlestir = await o.olarak(U.calisanA, 'select kaydi_onayla($1, $2) as id', [bekleyen, M.m1A]);
o.sonuc('çalışan bekleyeni mevcut kayıtla birleştirir', birlestir.rows?.[0]?.id === M.m1A, JSON.stringify(birlestir));
o.sonuc('birleşince hesap mevcut kaydı görür', (await o.olarak(H.kendi, 'select id from musteriler where id = $1', [M.m1A])).rows?.length === 1);
o.sonuc('birleşince hesap eski aracı görür', (await o.olarak(H.kendi, 'select id from araclar where id = $1', [A.arac1])).rows?.length === 1);
o.sonuc('bekleyen kayıt silindi', (await o.q('select count(*)::int as n from musteriler where id = $1', [bekleyen]))[0].n === 0);
const yeniArac = await o.q(`select a.id from araclar a join arac_sahiplikleri s on s.arac_id = a.id where a.plaka = '42ABC999' and s.musteri_id = $1 and s.bitis is null`, [M.m1A]);
o.sonuc('bekleyenin yeni aracı mevcut kayda taşındı', yeniArac.length === 1);

// Birleştirmeden onay
const H2 = '00000000-0000-0000-0000-0000000000c6';
await o.kullaniciEkle(H2);
await o.q(`update auth.users set email = 'm905550000055@musteri.usta-defteri.invalid' where id = $1`, [H2]); // kayıttaki telefon hesaptan gelir
const kk2 = (await o.olarak(H2, `select kendi_kaydini_olustur('OMERUS', 'Zeynep', '905550000055', '42ZY55', 'Kia', 'Rio') as id`)).rows?.[0]?.id;
const onay = await o.olarak(U.sahipA, 'select kaydi_onayla($1) as id', [kk2]);
o.sonuc('birleştirmesiz onay kaydı aktifleştirir', onay.rows?.[0]?.id === kk2 && (await o.olarak(H2, 'select id from musteriler')).rows?.length === 1, JSON.stringify(onay));

o.bitir();
