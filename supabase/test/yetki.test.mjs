// Task 2: dükkânlar, üyelik ve yetki yardımcıları
import { kur, engellendi } from './ortam.mjs';
import { U, D, dukkanlariKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);

const sA = await o.olarak(U.sahipA, 'select id from dukkanlar');
o.sonuc('sahipA yalnız kendi dükkânını görür', sA.rows?.length === 1 && sA.rows[0].id === D.A, JSON.stringify(sA));

o.sonuc('yetkisiz kullanıcı hiçbir dükkân görmez', engellendi(await o.olarak(U.yabanci, 'select id from dukkanlar')));
o.sonuc('anon dükkânları göremez', engellendi(await o.anon('select id from dukkanlar')));
o.sonuc('platform yöneticisi iki dükkânı da görür', (await o.olarak(U.platform, 'select id from dukkanlar')).rows?.length === 2);

const cGun = await o.olarak(U.calisanA, `update dukkanlar set ad = 'X' where id = $1 returning id`, [D.A]);
o.sonuc('çalışan dükkân bilgisini değiştiremez', engellendi(cGun), JSON.stringify(cGun));
const sGun = await o.olarak(U.sahipA, `update dukkanlar set telefon = '905551112233' where id = $1 returning id`, [D.A]);
o.sonuc('sahip dükkân bilgisini değiştirir', sGun.rows?.length === 1, JSON.stringify(sGun));

const kasa = await o.q(`select
  (select kasa_gorebilir_mi($1)) as x`, [D.A]); // süper kullanıcıda auth.uid() boş → false
o.sonuc('girişsiz kasa_gorebilir_mi false', kasa[0].x === false);
for (const [ad, beklenen] of [['sahipA', true], ['kasaciA', true], ['calisanA', false], ['sahipB', false]]) {
  const r = await o.olarak(U[ad], 'select kasa_gorebilir_mi($1) as x', [D.A]);
  o.sonuc(`kasa_gorebilir_mi(A) ${ad} = ${beklenen}`, r.rows?.[0]?.x === beklenen, JSON.stringify(r));
}
const uyeMi = await o.olarak(U.sahipB, 'select dukkan_uyesi_mi($1) as x, dukkan_sahibi_mi($2) as y', [D.A, D.B]);
o.sonuc('sahipB A üyesi değil, B sahibi', uyeMi.rows?.[0]?.x === false && uyeMi.rows?.[0]?.y === true, JSON.stringify(uyeMi));

const cEkle = await o.olarak(U.calisanA, `insert into dukkan_uyeleri (dukkan_id, kullanici_id, rol) values ($1, $2, 'calisan') returning kullanici_id`, [D.A, U.yabanci]);
o.sonuc('çalışan üye ekleyemez', engellendi(cEkle), JSON.stringify(cEkle));
const sEkle = await o.olarak(U.sahipA, `insert into dukkan_uyeleri (dukkan_id, kullanici_id, rol) values ($1, $2, 'calisan') returning kullanici_id`, [D.A, U.yabanci]);
o.sonuc('sahip çalışan ekler', sEkle.rows?.length === 1, JSON.stringify(sEkle));
const bEkle = await o.olarak(U.sahipB, `insert into dukkan_uyeleri (dukkan_id, kullanici_id, rol) values ($1, $2, 'sahip') returning kullanici_id`, [D.A, U.sahipB]);
o.sonuc('başka dükkânın sahibi A\'ya kendini ekleyemez', engellendi(bEkle), JSON.stringify(bEkle));

const kendiSil = await o.olarak(U.sahipA, `delete from dukkan_uyeleri where dukkan_id = $1 and kullanici_id = $2 returning kullanici_id`, [D.A, U.sahipA]);
o.sonuc('sahip kendi sahiplik satırını silemez', engellendi(kendiSil), JSON.stringify(kendiSil));

const uyeler = await o.olarak(U.calisanA, 'select kullanici_id from dukkan_uyeleri');
o.sonuc('çalışan kendi dükkânının üyelerini görür, B\'yi görmez',
  uyeler.rows?.length >= 3 && !uyeler.rows.some((r) => r.kullanici_id === U.sahipB), JSON.stringify(uyeler));

o.sonuc('dukkan_aktif_mi(A) true', (await o.olarak(U.sahipA, 'select dukkan_aktif_mi($1) as x', [D.A])).rows?.[0]?.x === true);

const ayarSahip = await o.olarak(U.sahipA, `update dukkan_ayarlari set randevu_sabah_kapasite = 3 where dukkan_id = $1 returning dukkan_id`, [D.A]);
o.sonuc('dükkân açılınca ayar satırı oluşur ve sahip değiştirir', ayarSahip.rows?.length === 1, JSON.stringify(ayarSahip));
const ayarCal = await o.olarak(U.calisanA, `update dukkan_ayarlari set randevu_sabah_kapasite = 9 where dukkan_id = $1 returning dukkan_id`, [D.A]);
o.sonuc('çalışan ayarı değiştiremez', engellendi(ayarCal), JSON.stringify(ayarCal));

o.bitir();
