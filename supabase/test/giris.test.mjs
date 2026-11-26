// Task 8: uyeliklerim() ve musteri_kayitlarim()
import { kur } from './ortam.mjs';
import { U, D, M, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);

// Sahip kendi dükkânını görür
const s = await o.olarak(U.sahipA, 'select uyeliklerim() as u');
const liste = s.rows?.[0]?.u ?? [];
o.sonuc('sahip uyeliklerim() → yalnız kendi dükkânı', liste.length === 1 && liste[0].dukkanId === D.A, JSON.stringify(s));
o.sonuc('üyelik alanları: ad, rol, kasaGorur', liste[0]?.dukkanAdi === 'Ömer Usta' && liste[0]?.rol === 'sahip' && liste[0]?.kasaGorur === true, JSON.stringify(liste));

const c = await o.olarak(U.calisanA, 'select uyeliklerim() as u');
o.sonuc('çalışan kasaGorur=false döner', c.rows?.[0]?.u?.[0]?.rol === 'calisan' && c.rows?.[0]?.u?.[0]?.kasaGorur === false, JSON.stringify(c));

// Pasif üyelik dönmez
await o.q(`update dukkan_uyeleri set aktif = false where kullanici_id = $1`, [U.calisanA]);
o.sonuc('pasif üyelik dönmez', ((await o.olarak(U.calisanA, 'select uyeliklerim() as u')).rows?.[0]?.u ?? []).length === 0);

// İki dükkânlı kullanıcı ikisini de görür
await o.q(`insert into dukkan_uyeleri (dukkan_id, kullanici_id, rol, kasa_gorur) values ($1, $2, 'calisan', false)`, [D.B, U.sahipA]);
o.sonuc('iki dükkânda üye → iki satır', ((await o.olarak(U.sahipA, 'select uyeliklerim() as u')).rows?.[0]?.u ?? []).length === 2);

// Müşteri hesabı üyelik görmez
o.sonuc('müşteri uyeliklerim() boş', ((await o.olarak(U.m1, 'select uyeliklerim() as u')).rows?.[0]?.u ?? []).length === 0);

// musteri_kayitlarim
const m = await o.olarak(U.m1, 'select musteri_kayitlarim() as k');
const k = m.rows?.[0]?.k ?? [];
o.sonuc('müşteri kendi kaydını görür', k.length === 1 && k[0].musteriId === M.m1A && k[0].dukkanId === D.A && k[0].dukkanAdi === 'Ömer Usta' && k[0].kayitDurumu === 'aktif', JSON.stringify(m));
o.sonuc('başka müşterinin kaydı yok', !k.some((x) => x.musteriId === M.m2A));

// Onay bekleyen kayıt da gelir
const BEK = '00000000-0000-0000-0000-0000000c1b09';
await o.q(`insert into musteriler (id, dukkan_id, ad, telefon, hesap_id, kayit_durumu) values ($1, $2, 'Deneme Müşteri', '905550000011', $3, 'onay_bekliyor')`, [BEK, D.B, U.m1]);
const m2 = (await o.olarak(U.m1, 'select musteri_kayitlarim() as k')).rows?.[0]?.k ?? [];
o.sonuc('onay bekleyen kayıt kayitDurumu=onay_bekliyor', m2.length === 2 && m2.find((x) => x.musteriId === BEK)?.kayitDurumu === 'onay_bekliyor', JSON.stringify(m2));

// Usta hesabının müşteri kaydı yok
o.sonuc('usta musteri_kayitlarim() boş', ((await o.olarak(U.sahipB, 'select musteri_kayitlarim() as k')).rows?.[0]?.k ?? []).length === 0);

// anon çağıramaz
o.sonuc('anon uyeliklerim çağıramaz', !!(await o.anon('select uyeliklerim() as u')).hata);
o.sonuc('anon musteri_kayitlarim çağıramaz', !!(await o.anon('select musteri_kayitlarim() as k')).hata);

o.bitir();
