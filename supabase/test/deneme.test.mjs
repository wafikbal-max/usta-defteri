// Ücretsiz deneme: süre dolunca salt okunur; süreyi yalnız yönetici/sunucu değiştirir.
import { readFileSync } from 'node:fs';
import { kur, engellendi, SQL_DOSYALARI } from './ortam.mjs';
import { U, D, A, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);

const aktif = async () => (await o.q('select dukkan_aktif_mi($1) as v', [D.A]))[0].v;
const bitisYaz = (ifade) => o.q(`update dukkanlar set deneme_bitis = ${ifade} where id = $1`, [D.A]);

o.sonuc('deneme_bitis boş: süresiz', (await aktif()) === true);
await bitisYaz(`now() + interval '1 minute'`);
o.sonuc('süre dolmadı: aktif', (await aktif()) === true);
await bitisYaz('now()');
o.sonuc('tam dolduğu an: pasif', (await aktif()) === false);
await bitisYaz(`now() - interval '1 day'`);
o.sonuc('süre geçti: pasif', (await aktif()) === false);

const musteriSayisi = async () => (await o.q('select count(*)::int as n from musteriler where dukkan_id = $1', [D.A]))[0].n;
const once = await musteriSayisi();
const yaz = await o.olarak(U.sahipA, `insert into musteriler (dukkan_id, ad, telefon) values ($1, 'Yeni', '905550000009')`, [D.A]);
o.sonuc('süresi biten dükkânda sahip yazamaz', /abonelik_pasif/.test(yaz.hata ?? ''), yaz.hata);
const oku = await o.olarak(U.sahipA, 'select id from musteriler where dukkan_id = $1', [D.A]);
o.sonuc('sahip kayıtlarını okur, veri durur', oku.rows?.length === once && (await musteriSayisi()) === once);
const talep = await o.olarak(U.m1, `select talep_olustur($1, null, 'genel_soru', 'Açık mısınız?') as id`, [D.A]);
o.sonuc('müşteri talep açar (bugünkü gibi)', !!talep.rows?.[0]?.id, talep.hata);
const acil = await o.olarak(U.m1, 'select acil_cagri_olustur($1, $2, null, null, null) as id', [D.A, A.arac1]);
o.sonuc('müşteri acil çağrı açar (bugünkü gibi)', !!acil.rows?.[0]?.id, acil.hata);

const uzat = await o.olarak(U.sahipA, 'update dukkanlar set deneme_bitis = null where id = $1', [D.A]);
o.sonuc('sahip süresini uzatamaz', /korunan_alan/.test(uzat.hata ?? '') || engellendi(uzat), uzat.hata);
o.sonuc('süre değişmedi', (await aktif()) === false);
const yeniDukkan = await o.olarak(U.yabanci, `insert into dukkanlar (ad, kod) values ('Kaçak', 'KACAK1')`);
o.sonuc('istemci kendine dükkân yazamaz', !!yeniDukkan.hata);

const uyelik = async () => (await o.olarak(U.sahipA, 'select uyeliklerim() as v')).rows?.[0]?.v?.[0];
o.sonuc('uyeliklerim denemeBitis döner', typeof (await uyelik())?.denemeBitis === 'string');

await o.olarak(U.platform, 'update dukkanlar set deneme_bitis = null where id = $1', [D.A]);
await bitisYaz('null');
o.sonuc('süresizde denemeBitis null', (await uyelik())?.denemeBitis === null);

// --- Süre bitince kalan yazma yolları (inceleme bulguları) ---
const DAVET = 'select musteri_daveti_olustur($1) as v';
const musteriId = (await o.q('select id from musteriler where dukkan_id = $1 order by id limit 1', [D.A]))[0].id;
await bitisYaz(`now() + interval '1 day'`);
await o.kullaniciEkle('00000000-0000-0000-0002-000000000001', 'yeni.calisan@ornek.com');
const calisanKod = (await o.olarak(U.sahipA, `select calisan_davet_et($1, 'Yeni', 'yeni.calisan@ornek.com', false) as v`, [D.A])).rows?.[0]?.v?.kod;
// Deneme dükkânında müşteri daveti günde en çok 10 (başkasının numarasını toplu sahiplenmeye karşı)
for (let i = 0; i < 10; i++) await o.olarak(U.sahipA, DAVET, [musteriId]);
const onbirinci = await o.olarak(U.sahipA, DAVET, [musteriId]);
o.sonuc('denemede 11. davet reddedilir', /davet_siniri/.test(onbirinci.hata ?? ''), onbirinci.hata);
await bitisYaz('null');
o.sonuc('süresiz dükkânda davet sınırı yok', !(await o.olarak(U.sahipA, DAVET, [musteriId])).hata);

const talepId = talep.rows[0].id;
await o.q(`insert into storage.objects (bucket_id, name, owner) values ('talep-medya', $1, $2)`, [`${D.A}/${talepId}/a.jpg`, U.m1]);
await bitisYaz(`now() - interval '1 day'`);

const adDegis = await o.olarak(U.sahipA, `update dukkanlar set ad = 'Bedava' where id = $1 returning id`, [D.A]);
o.sonuc('süre bitince dükkân bilgisi değişmez', /abonelik_pasif/.test(adDegis.hata ?? ''), JSON.stringify(adDegis));
const katil = await o.servis('select calisan_davet_kullan($1, $2, $3)', ['yeni.calisan@ornek.com', calisanKod, '00000000-0000-0000-0002-000000000001']);
o.sonuc('süre bitince eski çalışan daveti kullanılamaz', !!calisanKod && /abonelik_pasif/.test(katil.hata ?? ''), JSON.stringify(katil));
o.sonuc('reddedilen davet tüketilmez', (await o.q(`select count(*)::int as n from calisan_davetleri where eposta = 'yeni.calisan@ornek.com' and kullanildi is null`))[0].n === 1);
const SIL = `delete from storage.objects where bucket_id = 'talep-medya' returning id`;
o.sonuc('süre bitince usta müşteri dosyasını silemez', engellendi(await o.olarak(U.sahipA, SIL)));
o.sonuc('müşteri kendi dosyasını silebilir', (await o.olarak(U.m1, SIL)).rows?.length === 1);

// --- Dükkân açma (deneme.sql) ---
const AC = 'select deneme_dukkani_ac($1, $2) as v';
const SAY = 'select deneme_istek_say($1) as v';
const veri = (ek = {}) => JSON.stringify({ dukkanAdi: 'Deneme Oto', adSoyad: 'Deneme Usta', telefon: '905550000001', il: 'Konya', ...ek });
const uid = (n) => `00000000-0000-0000-0001-${String(n).padStart(12, '0')}`;
const ac = async (n, ek) => { await o.kullaniciEkle(uid(n)); return o.servis(AC, [uid(n), veri(ek)]); };

await o.kullaniciEkle(uid(1));
for (const [ad, r] of [['anon', await o.anon(AC, [uid(1), veri()])], ['kullanıcı', await o.olarak(uid(1), AC, [uid(1), veri()])]])
  o.sonuc(`${ad} dükkân açamaz`, !!r.hata, JSON.stringify(r));
o.sonuc('anon sayaç çağıramaz', !!(await o.anon(SAY, ['ip'])).hata);
for (const t of ['deneme_kayitlari', 'deneme_istek_sayaci']) {
  o.sonuc(`anon ${t} okuyamaz`, engellendi(await o.anon(`select * from ${t}`)));
  o.sonuc(`sahip ${t} okuyamaz`, engellendi(await o.olarak(U.sahipA, `select * from ${t}`)));
}

const ilk = await o.servis(AC, [uid(1), veri()]);
o.sonuc('servis dükkân açar', !!ilk.rows?.[0]?.v, ilk.hata);
const [d] = await o.q(`select d.kod, d.il, d.telefon, u.rol, u.kasa_gorur, u.ad,
    abs(extract(epoch from d.deneme_bitis - (now() + interval '14 days'))) < 60 as on_dort_gun
  from dukkanlar d join dukkan_uyeleri u on u.dukkan_id = d.id where d.id = $1`, [ilk.rows?.[0]?.v]);
o.sonuc('14 gün, 6 haneli kod, sahip üyeliği', d?.on_dort_gun && /^[A-Z0-9]{6}$/.test(d.kod) && d.rol === 'sahip' && d.kasa_gorur && d.ad === 'Deneme Usta' && d.il === 'Konya' && d.telefon === '905550000001', JSON.stringify(d));
const yine = await o.servis(AC, [uid(1), veri()]);
o.sonuc('aynı hesapla yeniden çağrı aynı dükkânı döner', yine.rows?.[0]?.v === ilk.rows?.[0]?.v, JSON.stringify(yine));
o.sonuc('aynı telefon ikinci kez', /telefon_kullanildi/.test((await ac(2)).hata ?? ''));

for (let i = 3; i <= 21; i++) await ac(i, { telefon: `9055500001${String(i).padStart(2, '0')}` });
o.sonuc('günde en çok 20', /gunluk_sinir/.test((await ac(22, { telefon: '905550000222' })).hata ?? ''));
o.sonuc('20 kayıt var', (await o.q('select count(*)::int as n from deneme_kayitlari'))[0].n === 20);
await o.q(`update deneme_kayitlari set olusturma = olusturma - interval '25 hours'`);
o.sonuc('ertesi gün yeniden açılır', !!(await ac(23, { telefon: '905550000333' })).rows?.[0]?.v);

const say = [];
for (let i = 0; i < 4; i++) say.push((await o.servis(SAY, ['ip1'])).rows?.[0]?.v);
o.sonuc('saatte 3, dördüncü false', say.join() === 'true,true,true,false', say.join());
o.sonuc('başka adres etkilenmez', (await o.servis(SAY, ['ip2'])).rows?.[0]?.v === true);

const kayitOnce = (await o.q('select count(*)::int as n from deneme_kayitlari'))[0].n;
for (const f of SQL_DOSYALARI) await o.db.exec(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
await bitisYaz('null');
o.sonuc('SQL yeniden çalışınca veri durur', (await o.q('select count(*)::int as n from deneme_kayitlari'))[0].n === kayitOnce
  && (await o.q('select count(*)::int as n from dukkanlar where deneme_bitis is not null'))[0].n === kayitOnce);

o.bitir();
