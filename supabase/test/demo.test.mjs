// demo.sql: demo talebi yazma (service_role), saatlik sınır, liste ve durum yalnız platform yöneticisi, saklama süresi
import { kur, engellendi } from './ortam.mjs';
import { U, dukkanlariKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);

const veri = (ek = {}) => JSON.stringify({
  adSoyad: 'Deneme Usta', dukkanAdi: 'Deneme Oto', telefon: '905550000001', sehir: 'Konya', meslek: 'tamirci', calisanSayisi: null, not: null, ...ek,
});
const KAYDET = 'select demo_talebi_kaydet($1, $2) as v';

// Yazma yalnız Edge Function
for (const [ad, r] of [
  ['anon', await o.anon(KAYDET, ['ip1', veri()])],
  ['dükkân sahibi', await o.olarak(U.sahipA, KAYDET, ['ip1', veri()])],
  ['platform yöneticisi', await o.olarak(U.platform, KAYDET, ['ip1', veri()])],
]) o.sonuc(`${ad} doğrudan talep yazamaz`, !!r.hata);
o.sonuc('servis yazar', (await o.servis(KAYDET, ['ip1', veri()])).rows?.[0]?.v === true);
const ilk = (await o.q('select * from demo_talepleri'))[0];
o.sonuc('yeni durumda, onay zamanı kayıtlı', ilk?.durum === 'yeni' && !!ilk?.kvkk_onay_zamani, JSON.stringify(ilk));
o.sonuc('bozuk veri reddedilir', !!(await o.servis(KAYDET, ['ip9', veri({ meslek: 'berber' })])).hata);
o.sonuc('reddedilen veri sayaçta yer tutmaz', (await o.q(`select count(*)::int as n from demo_istek_sayaci where ip_ozeti = 'ip9'`))[0].n === 0);

// Saatte 5
for (let i = 0; i < 4; i++) await o.servis(KAYDET, ['ip1', veri()]);
o.sonuc('altıncı istek false', (await o.servis(KAYDET, ['ip1', veri()])).rows?.[0]?.v === false);
o.sonuc('sınır dolunca kayıt açılmaz', (await o.q('select count(*)::int as n from demo_talepleri'))[0].n === 5);
o.sonuc('başka adres etkilenmez', (await o.servis(KAYDET, ['ip2', veri({ dukkanAdi: 'Başka Oto' })])).rows?.[0]?.v === true);
await o.q(`update demo_istek_sayaci set saat = saat - interval '1 hour' where ip_ozeti = 'ip1'`);
o.sonuc('yeni saatte yeniden açılır', (await o.servis(KAYDET, ['ip1', veri()])).rows?.[0]?.v === true);

// Tablolara doğrudan erişim yok (platform yöneticisine de)
for (const t of ['demo_talepleri', 'demo_istek_sayaci']) {
  o.sonuc(`anon ${t} okuyamaz`, engellendi(await o.anon(`select * from ${t}`)));
  o.sonuc(`sahip ${t} okuyamaz`, engellendi(await o.olarak(U.sahipA, `select * from ${t}`)));
  o.sonuc(`platform yöneticisi ${t} doğrudan okuyamaz`, !!(await o.olarak(U.platform, `select * from ${t}`)).hata);
}

// Liste ve güncelleme
const LISTE = 'select demo_talepleri_listele($1, $2, $3) as l';
const GUNCELLE = 'select demo_talebi_guncelle($1, $2, $3)';
for (const [ad, id] of [['sahip', U.sahipA], ['çalışan', U.calisanA], ['müşteri', U.m1], ['yabancı', U.yabanci], ['oturumsuz', null]]) {
  o.sonuc(`${ad} listeleyemez`, /yetki_yok/.test((await o.olarak(id, LISTE, [null, 50, 0])).hata ?? ''));
  o.sonuc(`${ad} güncelleyemez`, /yetki_yok/.test((await o.olarak(id, GUNCELLE, [ilk.id, 'arandi', ''])).hata ?? ''));
}
o.sonuc('anon listeleyemez', !!(await o.anon(LISTE, [null, 50, 0])).hata);
o.sonuc('anon güncelleyemez', !!(await o.anon(GUNCELLE, [ilk.id, 'arandi', ''])).hata);
o.sonuc('kimse temizliği doğrudan çağıramaz', !!(await o.olarak(U.platform, 'select demo_eskileri_sil()')).hata);
const hepsi = (await o.olarak(U.platform, LISTE, [null, 50, 0])).rows?.[0]?.l;
o.sonuc('platform yöneticisi hepsini görür', hepsi?.length === 7 && hepsi[0].adSoyad === 'Deneme Usta', JSON.stringify(hepsi?.[0]));
const sayfa = (await o.olarak(U.platform, LISTE, [null, 3, 6])).rows?.[0]?.l;
o.sonuc('sayfalama', sayfa?.length === 1);
o.sonuc('durum ve not yazılır', !(await o.olarak(U.platform, GUNCELLE, [ilk.id, 'arandi', ' Salı gidilecek '])).hata);
const arandi = (await o.olarak(U.platform, LISTE, ['arandi', 50, 0])).rows?.[0]?.l;
o.sonuc('duruma göre süzülür', arandi?.length === 1 && arandi[0].yoneticiNotu === 'Salı gidilecek', JSON.stringify(arandi));
for (const d of ['silindi', null]) o.sonuc(`geçersiz durum (${d}) → gecersiz_bilgi`, /gecersiz_bilgi/.test((await o.olarak(U.platform, GUNCELLE, [ilk.id, d, ''])).hata ?? ''));
o.sonuc('olmayan talep', /demo_talebi_bulunamadi/.test((await o.olarak(U.platform, GUNCELLE, [U.m1, 'arandi', ''])).hata ?? ''));

// 12 ay
await o.q(`update demo_talepleri set olusturma = now() - interval '13 months' where id = $1`, [ilk.id]);
await o.olarak(U.platform, LISTE, [null, 50, 0]);
o.sonuc('12 aydan eski talep silinir, yenisi kalır', (await o.q('select count(*)::int as n from demo_talepleri'))[0].n === 6);

o.bitir();
