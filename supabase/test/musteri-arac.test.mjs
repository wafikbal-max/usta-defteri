// Task 3: müşteriler, araçlar, sahiplik dönemleri
import { kur, engellendi } from './ortam.mjs';
import { U, D, M, A, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);

const yeni = await o.olarak(U.calisanA, `insert into musteriler (dukkan_id, ad, telefon) values ($1, 'Ali Veli', '905550000009') returning id`, [D.A]);
o.sonuc('çalışan müşteri ekler', yeni.rows?.length === 1, JSON.stringify(yeni));
const yeniArac = await o.olarak(U.calisanA, `insert into araclar (dukkan_id, plaka, marka, model, guncel_sahip_id) values ($1, '42AA001', 'Ford', 'Focus', $2) returning id`, [D.A, yeni.rows?.[0]?.id]);
o.sonuc('çalışan araç ekler', yeniArac.rows?.length === 1, JSON.stringify(yeniArac));
o.sonuc('sahipB A\'nın müşterilerini göremez', engellendi(await o.olarak(U.sahipB, 'select id from musteriler')));
o.sonuc('sahipB A\'nın araçlarını göremez', engellendi(await o.olarak(U.sahipB, 'select id from araclar')));

const ayniTel = await o.olarak(U.calisanA, `insert into musteriler (dukkan_id, ad, telefon) values ($1, 'Kopya', '905550000001') returning id`, [D.A]);
o.sonuc('aynı dükkânda aynı telefon reddedilir', !!ayniTel.hata, JSON.stringify(ayniTel));
const ayniPlaka = await o.olarak(U.calisanA, `insert into araclar (dukkan_id, plaka, guncel_sahip_id) values ($1, '42ABC123', $2) returning id`, [D.A, M.m1A]);
o.sonuc('aynı dükkânda aynı plaka reddedilir', !!ayniPlaka.hata, JSON.stringify(ayniPlaka));
await o.q(`insert into musteriler (id, dukkan_id, ad, telefon) values ('00000000-0000-0000-0000-0000000b0001', $1, 'B Müşterisi', '905550000001')`, [D.B]);
const bPlaka = await o.olarak(U.sahipB, `insert into araclar (dukkan_id, plaka, guncel_sahip_id) values ($1, '42ABC123', '00000000-0000-0000-0000-0000000b0001') returning id`, [D.B]);
o.sonuc('farklı dükkânda aynı plaka izinli', bPlaka.rows?.length === 1, JSON.stringify(bPlaka));

const m1Kendi = await o.olarak(U.m1, 'select id from musteriler');
o.sonuc('m1 yalnız kendi müşteri kaydını görür', m1Kendi.rows?.length === 1 && m1Kendi.rows[0].id === M.m1A, JSON.stringify(m1Kendi));
const m1Arac = await o.olarak(U.m1, 'select id from araclar');
o.sonuc('m1 yalnız kendi aracını görür', m1Arac.rows?.length === 1 && m1Arac.rows[0].id === A.arac1, JSON.stringify(m1Arac));
o.sonuc('m1 araç ekleyemez', engellendi(await o.olarak(U.m1, `insert into araclar (dukkan_id, plaka, guncel_sahip_id) values ($1, '42ZZ1', $2) returning id`, [D.A, M.m1A])));
o.sonuc('m1 kendi kaydını doğrudan güncelleyemez', engellendi(await o.olarak(U.m1, `update musteriler set ad = 'X' where id = $1 returning id`, [M.m1A])));

const m1Dukkan = await o.olarak(U.m1, 'select id from dukkanlar');
o.sonuc('m1 bağlı olduğu A dükkânını görür, B\'yi görmez', m1Dukkan.rows?.length === 1 && m1Dukkan.rows[0].id === D.A, JSON.stringify(m1Dukkan));

// Review Focus 1: araç el değiştirir (m1 → m2)
await o.q(`update arac_sahiplikleri set bitis = now() where arac_id = $1 and bitis is null`, [A.arac1]);
await o.q(`insert into arac_sahiplikleri (dukkan_id, arac_id, musteri_id, baslangic) values ($1, $2, $3, now())`, [D.A, A.arac1, M.m2A]);
await o.q(`update araclar set guncel_sahip_id = $1 where id = $2`, [M.m2A, A.arac1]);
o.sonuc('devirden sonra m1 güncel araç satırını göremez', engellendi(await o.olarak(U.m1, 'select id from araclar where id = $1', [A.arac1])));
o.sonuc('devirden sonra m1 eski aracını gecmis_araclarim() ile görür', (await o.olarak(U.m1, 'select plaka from gecmis_araclarim()')).rows?.[0]?.plaka === '42ABC123');
o.sonuc('devirden sonra m2 aracı görür', (await o.olarak(U.m2, 'select id from araclar where id = $1', [A.arac1])).rows?.length === 1);
const m1Donem = await o.olarak(U.m1, 'select musteri_id from arac_sahiplikleri where arac_id = $1', [A.arac1]);
o.sonuc('m1 yalnız kendi sahiplik dönemini görür', m1Donem.rows?.length === 1 && m1Donem.rows[0].musteri_id === M.m1A, JSON.stringify(m1Donem));
let ikinciAcik;
try { await o.q(`insert into arac_sahiplikleri (dukkan_id, arac_id, musteri_id, baslangic) values ($1, $2, $3, now())`, [D.A, A.arac1, M.m1A]); ikinciAcik = false; }
catch { ikinciAcik = true; }
o.sonuc('bir araçta ikinci açık sahiplik dönemi reddedilir', ikinciAcik);

await o.q(`insert into musteriler (id, dukkan_id, ad, telefon, hesap_id, kayit_durumu) values ('00000000-0000-0000-0000-0000000c3a01', $1, 'Bekleyen', '905550000003', $2, 'onay_bekliyor')`, [D.A, U.yabanci]);
const bek = await o.olarak(U.yabanci, 'select count(*)::int as n from benim_musteri_kayitlarim()');
o.sonuc('onay bekleyen kayıt benim_musteri_kayitlarim()\'a girmez', bek.rows?.[0]?.n === 0, JSON.stringify(bek));

o.bitir();
