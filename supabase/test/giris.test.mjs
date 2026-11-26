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

// =====================================================================
// Task 9: davet deneme sınırı, davet_kontrol, oturum kapatma
// =====================================================================
const TEL = '905550000020';
let son = null;
for (let i = 1; i <= 6; i++) son = await o.servis('select davet_denemesi_kaydet($1) as n', [TEL]);
o.sonuc('davet_denemesi_kaydet aynı telefonla 6. çağrıda 6 döner', son.rows?.[0]?.n === 6, JSON.stringify(son));
const baska = await o.servis('select davet_denemesi_kaydet($1) as n', ['905550000021']);
o.sonuc('farklı telefon 1 döner', baska.rows?.[0]?.n === 1, JSON.stringify(baska));

// 15 dakikadan eski deneme sayılmaz, 24 saatten eskisi silinir
await o.q(`insert into davet_denemeleri (telefon, zaman) values ($1, now() - interval '20 minutes'), ($1, now() - interval '25 hours')`, ['905550000022']);
const eskiSay = await o.servis('select davet_denemesi_kaydet($1) as n', ['905550000022']);
o.sonuc('15 dakikadan eski deneme sayılmaz', eskiSay.rows?.[0]?.n === 1, JSON.stringify(eskiSay));
const kalanEski = await o.q(`select count(*)::int as n from davet_denemeleri where zaman < now() - interval '24 hours'`);
o.sonuc('24 saatten eski denemeler silinir', kalanEski[0].n === 0);

// davet_kontrol: kodu tüketmeden bakar
const DMUS = '00000000-0000-0000-0000-0000000c9a20';
const H9 = '00000000-0000-0000-0000-0000000000c9';
await o.kullaniciEkle(H9);
await o.q(`insert into musteriler (id, dukkan_id, ad, telefon) values ($1, $2, 'Deneme Kişi', $3)`, [DMUS, D.A, TEL]);
const dkod = (await o.olarak(U.sahipA, 'select davet_olustur($1) as kod', [DMUS])).rows?.[0]?.kod;
o.sonuc('davet_kontrol testi için kod üretildi', /^[0-9]{6}$/.test(dkod ?? ''));
const yanlisDkod = dkod === '000000' ? '111111' : '000000';
const dk = (tel, kod) => o.servis('select davet_kontrol($1, $2) as g', [tel, kod]);
const kDogru = await dk(TEL, dkod);
o.sonuc('davet_kontrol doğru kodda {gecerli, musteriId, dukkanId, hesapId: null}',
  (({ gecerli, musteriId, dukkanId, hesapId }) => gecerli === true && musteriId === DMUS && dukkanId === D.A && hesapId === null)(kDogru.rows?.[0]?.g ?? {}), JSON.stringify(kDogru));
o.sonuc('davet_kontrol yanlış kodda gecerli=false', (await dk(TEL, yanlisDkod)).rows?.[0]?.g?.gecerli === false);
o.sonuc('davet_kontrol yanlış telefonda gecerli=false', (await dk('905550000099', dkod)).rows?.[0]?.g?.gecerli === false);
o.sonuc('davet_kontrol kodu tüketmez', (await dk(TEL, dkod)).rows?.[0]?.g?.gecerli === true);
const kullan = await o.servis('select davet_kullan($1, $2, $3) as m', [TEL, dkod, H9]);
o.sonuc('kontrolden sonra kod yine kullanılabilir', kullan.rows?.[0]?.m === DMUS, JSON.stringify(kullan));
o.sonuc('kullanılmış kodda davet_kontrol gecerli=false', (await dk(TEL, dkod)).rows?.[0]?.g?.gecerli === false);
// Bağlı kayıt için yeni davet: hesapId döner (kurtarma yolu)
const dkodB = (await o.olarak(U.sahipA, 'select davet_olustur($1) as kod', [DMUS])).rows?.[0]?.kod;
const kBagli = (await dk(TEL, dkodB)).rows?.[0]?.g;
o.sonuc('bağlı kayıtta davet_kontrol hesapId döner', kBagli?.gecerli === true && kBagli?.hesapId === H9 && kBagli?.dukkanId === D.A, JSON.stringify(kBagli));
// Süresi geçmiş kod
await o.q(`update davetler set son_kullanma = now() - interval '1 minute' where musteri_id = $1 and kullanildi is null`, [DMUS]);
o.sonuc('süresi geçmiş kodda davet_kontrol gecerli=false', (await dk(TEL, dkodB)).rows?.[0]?.g?.gecerli === false);

// Ele geçirme senaryosu: B dükkânı, A'daki m2'nin telefonuyla kayıt açıp davet üretir.
// davet_kontrol kaydın B'ye ait ve hesaba bağlı OLMADIĞINI söyler → Edge Function mevcut şifreyi ister, şifre değişmez.
const SAHTE = '00000000-0000-0000-0000-0000000c9b20';
await o.q(`insert into musteriler (id, dukkan_id, ad, telefon) values ($1, $2, 'Sahte Kayıt', '905550000002')`, [SAHTE, D.B]);
const skod = (await o.olarak(U.sahipB, 'select davet_olustur($1) as kod', [SAHTE])).rows?.[0]?.kod;
const kSahte = (await dk('905550000002', skod)).rows?.[0]?.g;
o.sonuc('ele geçirme: sahte kaydın daveti B dükkânına ait ve hesaba bağlı değil (hesapId null)',
  kSahte?.gecerli === true && kSahte?.musteriId === SAHTE && kSahte?.dukkanId === D.B && kSahte?.hesapId === null, JSON.stringify(kSahte));
const m2Kayit = await o.q('select hesap_id from musteriler where id = $1', [M.m2A]);
o.sonuc('ele geçirme: kurbanın A kaydı kontrolle değişmez', m2Kayit[0]?.hesap_id === U.m2);

// hesap_baska_dukkanda_mi
const bd = async (k, d) => (await o.servis('select hesap_baska_dukkanda_mi($1, $2) as b', [k, d])).rows?.[0]?.b;
o.sonuc('yalnız A\'da bağlı hesap: hesap_baska_dukkanda_mi(A) false', (await bd(U.m2, D.A)) === false);
o.sonuc('A\'da bağlı hesap: hesap_baska_dukkanda_mi(B) true', (await bd(U.m2, D.B)) === true);
o.sonuc('A ve B\'de (onay bekleyen dahil) bağlı hesap: hesap_baska_dukkanda_mi(A) true', (await bd(U.m1, D.A)) === true);
o.sonuc('hiç kaydı olmayan hesap: false', (await bd('00000000-0000-0000-0000-0000000000ee', D.A)) === false);

// authenticated ve anon bu fonksiyonları çağıramaz, deneme tablosunu göremez
for (const [ad, sql, p] of [
  ['davet_denemesi_kaydet', 'select davet_denemesi_kaydet($1)', [TEL]],
  ['davet_kontrol', 'select davet_kontrol($1, $2)', [TEL, '123456']],
  ['davet_eslesen', 'select davet_eslesen($1, $2)', [TEL, '123456']],
  ['hesap_baska_dukkanda_mi', 'select hesap_baska_dukkanda_mi($1, $2)', [U.m1, D.A]],
  ['hesap_oturumlarini_kapat', 'select hesap_oturumlarini_kapat($1)', [U.m1]],
  ['hesap_kimligi_bul', 'select hesap_kimligi_bul($1)', ['m1@test.test']],
]) {
  const r = await o.olarak(U.sahipA, sql, p);
  o.sonuc(`authenticated ${ad} çağıramaz`, !!r.hata, JSON.stringify(r));
  o.sonuc(`anon ${ad} çağıramaz`, !!(await o.anon(sql, p)).hata);
}
const tablo = await o.olarak(U.sahipA, 'select * from davet_denemeleri');
o.sonuc('authenticated davet_denemeleri göremez', !!tablo.hata || tablo.rows.length === 0, JSON.stringify(tablo));

// hesap_kimligi_bul: e-postaya göre (büyük/küçük harf duyarsız) hesap kimliği, yoksa null
const hb = await o.servis('select hesap_kimligi_bul($1) as id', ['M1@Test.test']);
o.sonuc('hesap_kimligi_bul e-postadan kimliği bulur', hb.rows?.[0]?.id === U.m1, JSON.stringify(hb));
o.sonuc('hesap_kimligi_bul bilinmeyen e-postada null', (await o.servis('select hesap_kimligi_bul($1) as id', ['yok@test.test'])).rows?.[0]?.id === null);

// hesap_oturumlarini_kapat yalnız o kullanıcının oturumlarını siler
await o.q(`insert into auth.sessions (id, user_id) values (gen_random_uuid(), $1), (gen_random_uuid(), $1), (gen_random_uuid(), $2)`, [U.m1, U.m2]);
await o.q(`insert into auth.refresh_tokens (user_id, token) values ($1, 'a'), ($1, 'b'), ($2, 'c')`, [U.m1, U.m2]);
const kapat = await o.servis('select hesap_oturumlarini_kapat($1)', [U.m1]);
o.sonuc('hesap_oturumlarini_kapat çalışır', !kapat.hata, JSON.stringify(kapat));
const ses = await o.q(`select user_id::text as u, count(*)::int as n from auth.sessions group by 1`);
const tok = await o.q(`select user_id::text as u, count(*)::int as n from auth.refresh_tokens group by 1`);
o.sonuc('o kullanıcının oturumları silinir', !ses.some((r) => r.u === U.m1) && !tok.some((r) => r.u === U.m1), JSON.stringify({ ses, tok }));
o.sonuc('başka kullanıcının oturumları kalır', ses.find((r) => r.u === U.m2)?.n === 1 && tok.find((r) => r.u === U.m2)?.n === 1, JSON.stringify({ ses, tok }));

o.bitir();
