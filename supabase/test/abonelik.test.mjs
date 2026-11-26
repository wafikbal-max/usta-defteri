// Task 9: pasif abonelik (usta salt okunur, müşteri çalışır) ve realtime yayını
import { kur, engellendi } from './ortam.mjs';
import { U, D, M, A, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);
const hata = (r, kod) => new RegExp(kod).test(r.hata ?? '');

const IE = '00000000-0000-0000-0000-00000000e201';
await o.q(`insert into is_emirleri (id, dukkan_id, no, arac_id, musteri_id) values ($1, $2, '2026-0001', $3, $4)`, [IE, D.A, A.arac1, M.m1A]);
const T = (await o.olarak(U.m1, `select talep_olustur($1, $2, 'ariza', 'Ses var') as id`, [D.A, A.arac1])).rows[0].id;
await o.q(`update dukkanlar set abonelik_durumu = 'pasif' where id = $1`, [D.A]);

o.sonuc('pasifte sahip müşteri ekleyemez', engellendi(await o.olarak(U.sahipA, `insert into musteriler (dukkan_id, ad, telefon) values ($1, 'X', '905550000088') returning id`, [D.A])));
o.sonuc('pasifte iş emri güncellenemez', engellendi(await o.olarak(U.sahipA, `update is_emirleri set durum = 'serviste' where id = $1 returning id`, [IE])));
o.sonuc('pasifte stok kartı eklenemez', engellendi(await o.olarak(U.sahipA, `insert into stok_kartlari (dukkan_id, ad) values ($1, 'Filtre') returning id`, [D.A])));
o.sonuc('pasifte talep_cevapla → abonelik_pasif', hata(await o.olarak(U.calisanA, `select talep_cevapla($1, 'net', 100000, null, null, null, null, null)`, [T]), 'abonelik_pasif'));
o.sonuc('pasifte tahsilat → abonelik_pasif', hata(await o.olarak(U.calisanA, `select tahsilat_kaydet($1, 1000, 'nakit')`, [M.m1A]), 'abonelik_pasif'));
o.sonuc('pasifte kampanya → abonelik_pasif', hata(await o.olarak(U.sahipA, `select kampanya_gonder('X', 'Y', null, $1)`, [D.A]), 'abonelik_pasif'));
o.sonuc('pasifte davet → abonelik_pasif', hata(await o.olarak(U.sahipA, `select davet_olustur($1)`, [M.m2A]), 'abonelik_pasif'));
o.sonuc('pasifte okuma çalışır', (await o.olarak(U.sahipA, 'select id from is_emirleri')).rows?.length === 1);
o.sonuc('pasifte müşteri acil çağrı açar', !!(await o.olarak(U.m1, `select acil_cagri_olustur($1, $2, null, null, null) as id`, [D.A, A.arac1])).rows?.[0]?.id);
o.sonuc('pasifte müşteri mesaj yazar', !(await o.olarak(U.m1, `select talep_mesaj_yaz($1, 'Merhaba')`, [T])).hata);
o.sonuc('pasifte müşteri talep açar', !!(await o.olarak(U.m1, `select talep_olustur($1, null, 'genel_soru', 'Açık mısınız?') as id`, [D.A])).rows?.[0]?.id);

const bEkle = await o.olarak(U.sahipB, `insert into musteriler (dukkan_id, ad, telefon) values ($1, 'B Yeni', '905550000089') returning id`, [D.B]);
o.sonuc('aktif B dükkânı yazmaya devam eder', bEkle.rows?.length === 1, JSON.stringify(bEkle));

const yayin = (await o.q(`select tablename from pg_publication_tables where pubname = 'supabase_realtime'`)).map((r) => r.tablename);
const beklenen = ['is_emirleri', 'is_emri_durum_gecmisi', 'teklifler', 'talepler', 'talep_cevaplari', 'talep_mesajlari', 'randevular', 'acil_cagrilar', 'bildirim_kayitlari'];
o.sonuc('realtime yayınında 9 tablo var', beklenen.every((t) => yayin.includes(t)), JSON.stringify(yayin));

o.bitir();
