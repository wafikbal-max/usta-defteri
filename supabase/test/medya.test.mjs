// Plan 4 Task 3: talep medyası — Storage klasör politikaları, medya kaydı yolu, kullanım
import { kur } from './ortam.mjs';
import { U, D, A, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);
const hata = (r, kod) => new RegExp(kod).test(r.hata ?? '');

const T = (await o.olarak(U.m1, `select talep_olustur($1, $2, 'ariza', 'Ses var') as id`, [D.A, A.arac1])).rows[0].id;
const T2 = (await o.olarak(U.m2, `select talep_olustur($1, $2, 'ariza', 'Klima') as id`, [D.A, A.arac2])).rows[0].id;
const yol = (t, f) => `${D.A}/${t}/${f}`;
const yukle = (u, ad, sahip = u) => o.olarak(u,
  `insert into storage.objects (bucket_id, name, owner, metadata) values ('talep-medya', $1, $2, '{"size": 1000}'::jsonb) returning id`, [ad, sahip]);

o.sonuc('bucket özel ve 25 MB sınırlı', (await o.q(`select public, file_size_limit from storage.buckets where id = 'talep-medya'`))[0]?.file_size_limit == 26214400);
o.sonuc('m1 kendi talep klasörüne yükler', !(await yukle(U.m1, yol(T, 'a.jpg'))).hata);
o.sonuc('m2, m1\'in talep klasörüne yükleyemez', !!(await yukle(U.m2, yol(T, 'b.jpg'))).hata);
o.sonuc('m1 talebin dükkânını yanlış yazarak yükleyemez', !!(await yukle(U.m1, `${D.B}/${T}/c.jpg`)).hata);
o.sonuc('bozuk yol reddedilir', !!(await yukle(U.m1, 'hepsi/bozuk.jpg')).hata);
o.sonuc('A üyesi (telefonla gelen talebe) yükleyebilir', !(await yukle(U.calisanA, yol(T2, 'u.jpg'))).hata);
o.sonuc('B üyesi A klasörüne yükleyemez', !!(await yukle(U.sahipB, yol(T, 'x.jpg'))).hata);

const gor = (u) => o.olarak(u, `select name from storage.objects where bucket_id = 'talep-medya'`);
o.sonuc('A üyesi A dosyalarını görür', (await gor(U.calisanA)).rows?.length === 2);
o.sonuc('B üyesi A dosyalarını göremez', (await gor(U.sahipB)).rows?.length === 0);
o.sonuc('m1 yalnız kendi talebinin dosyasını görür', (await gor(U.m1)).rows?.length === 1);
o.sonuc('m2, m1\'in dosyasını göremez', !(await gor(U.m2)).rows?.some((r) => r.name === yol(T, 'a.jpg')));

const sil = (u, ad) => o.olarak(u, `delete from storage.objects where name = $1 returning id`, [ad]);
o.sonuc('m2, m1\'in dosyasını silemez', (await sil(U.m2, yol(T, 'a.jpg'))).rows?.length === 0);

// Medya kaydı: yol talebin klasöründe olmalı; üye de ekleyebilir
const ekle = (u, t, tur, y) => o.olarak(u, 'select talep_medya_ekle($1, $2, $3)', [t, tur, y]);
o.sonuc('yanlış klasör yolu → gecersiz_bilgi', hata(await ekle(U.m1, T, 'foto', yol(T2, 'a.jpg')), 'gecersiz_bilgi'));
o.sonuc('müşteri doğru yolla ekler', !(await ekle(U.m1, T, 'foto', yol(T, 'a.jpg'))).hata);
o.sonuc('üye kendi dükkânının talebine ekler', !(await ekle(U.calisanA, T2, 'foto', yol(T2, 'u.jpg'))).hata);
o.sonuc('B üyesi ekleyemez', hata(await ekle(U.sahipB, T, 'foto', yol(T, 'z.jpg')), 'yetki_yok'));
for (let i = 2; i <= 4; i++) await ekle(U.m1, T, 'foto', yol(T, `f${i}.jpg`));
o.sonuc('5. foto → medya_siniri', hata(await ekle(U.m1, T, 'foto', yol(T, 'f5.jpg')), 'medya_siniri'));

// Kullanım (yalnız sahip)
o.sonuc('çalışan medya_kullanimi → yetki_yok', hata(await o.olarak(U.calisanA, 'select medya_kullanimi($1)', [D.A]), 'yetki_yok'));
const k = (await o.olarak(U.sahipA, 'select medya_kullanimi($1) as k', [D.A])).rows?.[0]?.k;
o.sonuc('sahip toplam bayt ve dosya sayısını görür', k?.bayt === 2000 && k?.dosya === 2, JSON.stringify(k));

// Codex incelemesi: Storage'a doğrudan yükleme de sınırlı
const T3 = (await o.olarak(U.m1, `select talep_olustur($1, $2, 'ariza', 'Sınır') as id`, [D.A, A.arac1])).rows[0].id;
for (let i = 1; i <= 5; i++) await yukle(U.m1, yol(T3, `s${i}.jpg`));
o.sonuc('klasörde 5 dosya varken 6. yükleme reddedilir', !!(await yukle(U.m1, yol(T3, 's6.jpg'))).hata);
const T4 = (await o.olarak(U.m1, `select talep_olustur($1, $2, 'ariza', 'İptal') as id`, [D.A, A.arac1])).rows[0].id;
await o.olarak(U.m1, 'select talep_iptal($1)', [T4]);
o.sonuc('iptal edilmiş talebe yüklenemez', !!(await yukle(U.m1, yol(T4, 'i.jpg'))).hata);
const T5 = (await o.olarak(U.m1, `select talep_olustur($1, $2, 'ariza', 'Pasif') as id`, [D.A, A.arac1])).rows[0].id;
await o.q(`update dukkanlar set abonelik_durumu = 'pasif' where id = $1`, [D.A]);
o.sonuc('pasif dükkânın üyesi yükleyemez', !!(await yukle(U.calisanA, yol(T5, 'p.jpg'))).hata);
o.sonuc('pasifte müşteri yükler (yazışma açık)', !(await yukle(U.m1, yol(T5, 'm.jpg'))).hata);
await o.q(`update dukkanlar set abonelik_durumu = 'aktif' where id = $1`, [D.A]);
// Kayıt tekrar çağrılabilir: aynı yol ikinci kez sınıra takılmaz, kopya oluşmaz
const e1 = (await ekle(U.m1, T, 'foto', yol(T, 'f2.jpg'))).rows?.[0];
const adet = (await o.q(`select count(*)::int as n from talep_medyalari where yol = $1`, [yol(T, 'f2.jpg')]))[0].n;
o.sonuc('aynı yol tekrar eklenince hata yok, kopya yok', !!e1 && adet === 1, JSON.stringify(e1));

o.bitir();
