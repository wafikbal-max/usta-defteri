// kayit.sql: dükkân koduyla kendi kendine kayıt (Edge Function yolu), onay listesi, reddetme
import { kur } from './ortam.mjs';
import { U, D, M, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);

const K = '00000000-0000-0000-0000-0000000000c7'; // yeni müşteri hesabı (Edge Function açtı)
await o.kullaniciEkle(K, 'm905550000071@musteri.usta-defteri.invalid');
const Y = '00000000-0000-0000-0000-0000000000c8'; // telefonu olmayan (usta) hesabı
await o.kullaniciEkle(Y, 'usta@test.test');

// Yetki: yalnız service_role
o.sonuc('istemci kendi_kaydi_ac çağıramaz', !!(await o.olarak(K, `select kendi_kaydi_ac($1, 'OMERUS', 'Deneme', '')`, [K])).hata);
o.sonuc('istemci dukkan_kodu_var_mi çağıramaz', !!(await o.olarak(K, `select dukkan_kodu_var_mi('OMERUS')`)).hata);
o.sonuc('istemci kendi_kaydi_yaz çağıramaz', !!(await o.olarak(K, `select kendi_kaydi_yaz($1, 'OMERUS', 'Deneme', '')`, [K])).hata);
o.sonuc('anon dukkan_kodu_var_mi çağıramaz', !!(await o.anon(`select dukkan_kodu_var_mi('OMERUS')`)).hata);
o.sonuc('servis: kod var', (await o.servis(`select dukkan_kodu_var_mi(' omerus ') as v`)).rows?.[0]?.v === true);
o.sonuc('servis: kod yok', (await o.servis(`select dukkan_kodu_var_mi('YOKYOK') as v`)).rows?.[0]?.v === false);

// Kayıt
const r1 = await o.servis(`select kendi_kaydi_ac($1, 'omerus', '  Deneme Kişi ', '42 kk 71') as id`, [K]);
const bekleyen = r1.rows?.[0]?.id;
o.sonuc('servis kaydı açar', !!bekleyen, JSON.stringify(r1));
const satir = (await o.q('select telefon, ad, kayit_durumu, hesap_id from musteriler where id = $1', [bekleyen]))[0];
o.sonuc('telefon hesaptan gelir, kayıt onay bekler', satir?.telefon === '905550000071' && satir?.kayit_durumu === 'onay_bekliyor' && satir?.hesap_id === K && satir?.ad === 'Deneme Kişi', JSON.stringify(satir));
o.sonuc('plakayla araç açıldı', (await o.q(`select count(*)::int as n from araclar where plaka = '42KK71' and guncel_sahip_id = $1`, [bekleyen]))[0].n === 1);
const tekrar = await o.servis(`select kendi_kaydi_ac($1, 'OMERUS', 'Deneme Kişi', '') as id`, [K]);
o.sonuc('aynı hesap ikinci kez kaydolursa aynı kayıt döner', tekrar.rows?.[0]?.id === bekleyen, JSON.stringify(tekrar));
o.sonuc('telefonsuz hesap → telefon_gecersiz', /telefon_gecersiz/.test((await o.servis(`select kendi_kaydi_ac($1, 'OMERUS', 'Usta', '')`, [Y])).hata ?? ''));
o.sonuc('yanlış kod → dukkan_bulunamadi', /dukkan_bulunamadi/.test((await o.servis(`select kendi_kaydi_ac($1, 'YOKYOK', 'Deneme', '')`, [K])).hata ?? ''));
o.sonuc('kısa ad → ad_gecersiz', /ad_gecersiz/.test((await o.servis(`select kendi_kaydi_ac($1, 'BASKAS', 'D', '')`, [K])).hata ?? ''));

// Giriş yapmış müşteri yolu: p_telefon yok sayılır
const K2 = '00000000-0000-0000-0000-0000000000c9';
await o.kullaniciEkle(K2, 'm905550000072@musteri.usta-defteri.invalid');
const r2 = await o.olarak(K2, `select kendi_kaydini_olustur('OMERUS', 'İkinci Kişi', '905550000002', '', null, null) as id`);
const tel2 = (await o.q('select telefon from musteriler where id = $1', [r2.rows?.[0]?.id]))[0]?.telefon;
o.sonuc('kendi_kaydini_olustur başka numara yazamaz (hesabın numarası kullanılır)', tel2 === '905550000072', JSON.stringify({ r2, tel2 }));

// Onay listesi
const liste = await o.olarak(U.calisanA, 'select bekleyen_kayitlar($1) as l', [D.A]);
const l = liste.rows?.[0]?.l ?? [];
o.sonuc('çalışan bekleyenleri görür (2)', l.length === 2, JSON.stringify(liste));
o.sonuc('listede plaka var', l.find((x) => x.id === bekleyen)?.plakalar?.[0] === '42KK71');
o.sonuc('B sahibi A\'nın bekleyenlerini göremez', !!(await o.olarak(U.sahipB, 'select bekleyen_kayitlar($1)', [D.A])).hata);
o.sonuc('müşteri listeyi göremez', !!(await o.olarak(K, 'select bekleyen_kayitlar($1)', [D.A])).hata);

// Aynı telefonlu aktif kayıt "eslesen" olarak gelir
const K3 = '00000000-0000-0000-0000-0000000000ca';
await o.kullaniciEkle(K3, 'm905550000001@musteri.usta-defteri.invalid'); // M.m1A ile aynı numara
const r3 = (await o.servis(`select kendi_kaydi_ac($1, 'OMERUS', 'Ahmet', '') as id`, [K3])).rows?.[0]?.id;
const l3 = (await o.olarak(U.sahipA, 'select bekleyen_kayitlar($1) as l', [D.A])).rows?.[0]?.l ?? [];
o.sonuc('aynı telefonlu mevcut kayıt eslesen olarak döner', l3.find((x) => x.id === r3)?.eslesen?.id === M.m1A, JSON.stringify(l3));

// Reddetme
o.sonuc('müşteri reddedemez', !!(await o.olarak(K, 'select kaydi_reddet($1)', [bekleyen])).hata);
o.sonuc('B sahibi A\'nın kaydını reddedemez', !!(await o.olarak(U.sahipB, 'select kaydi_reddet($1)', [bekleyen])).hata);
const red = await o.olarak(U.calisanA, 'select kaydi_reddet($1)', [bekleyen]);
o.sonuc('çalışan reddeder', !red.hata, JSON.stringify(red));
o.sonuc('reddedilen kayıt silindi', (await o.q('select count(*)::int as n from musteriler where id = $1', [bekleyen]))[0].n === 0);
o.sonuc('kayıtla açılan araç silindi', (await o.q(`select count(*)::int as n from araclar where plaka = '42KK71'`))[0].n === 0);
o.sonuc('hesap silinmedi', (await o.q('select count(*)::int as n from auth.users where id = $1', [K]))[0].n === 1);
o.sonuc('aktif kayıt reddedilemez', !!(await o.olarak(U.sahipA, 'select kaydi_reddet($1)', [M.m1A])).hata);

o.bitir();
