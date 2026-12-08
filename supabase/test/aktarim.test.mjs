// aktarim.sql: eski programdan (Progratik) toplu müşteri + araç aktarımı
import { kur } from './ortam.mjs';
import { U, D, M, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);

const parca = [
  { kod: 'CR000001', ad: 'Eski Müşteri', telefon: '905550000101', il: 'Konya', not: 'Eski programdaki diğer adlar: E. Müşteri',
    araclar: [{ plaka: '42EM101', marka: 'Hyundai', model: 'Accent Era', yil: 2012, yakit: 'dizel', renk: 'Beyaz', sasiNo: 'NLHBN51BAAZ000001' },
              { plaka: '42EM102', marka: 'Fiat', yil: 'abc', yakit: 'odun' }] },
  { kod: 'CR000002', ad: 'Ahmet Y. (eski)', telefon: '905550000001', araclar: [{ plaka: '42AY002' }, { plaka: '42XYZ987' }] }, // telefon M.m1A'da var; 42XYZ987 başka müşterinin (m2A)
  { kod: 'CR000003', ad: '', telefon: '905550000103', araclar: [] }, // adsız
  { kod: 'CR000004', ad: 'Bozuk Telefon', telefon: '12345', araclar: [] },
  { kod: 'CR000005', ad: 'Bozuk Plaka', telefon: '905550000105', araclar: [{ plaka: 'XYZ' }] },
];

o.sonuc('çalışan aktaramaz', !!(await o.olarak(U.calisanA, 'select eski_kayitlari_aktar($1, $2)', [D.A, JSON.stringify({ musteriler: parca })])).hata);
o.sonuc('B sahibi A dükkânına aktaramaz', !!(await o.olarak(U.sahipB, 'select eski_kayitlari_aktar($1, $2)', [D.A, JSON.stringify({ musteriler: parca })])).hata);
o.sonuc('müşteri hesabı aktaramaz', !!(await o.olarak(U.m1, 'select eski_kayitlari_aktar($1, $2)', [D.A, JSON.stringify({ musteriler: parca })])).hata);
o.sonuc('anon aktaramaz', !!(await o.anon('select eski_kayitlari_aktar($1, $2)', [D.A, JSON.stringify({ musteriler: parca })])).hata);
const cok = Array.from({ length: 201 }, (_, i) => ({ kod: `X${i}`, ad: 'A', telefon: '905550000999', araclar: [] }));
o.sonuc('200\'den büyük parça reddedilir', !!(await o.olarak(U.sahipA, 'select eski_kayitlari_aktar($1, $2)', [D.A, JSON.stringify({ musteriler: cok })])).hata);

const r = await o.olarak(U.sahipA, 'select eski_kayitlari_aktar($1, $2) as s', [D.A, JSON.stringify({ musteriler: parca })]);
const s = r.rows?.[0]?.s;
o.sonuc('sahip aktarır', !!s, JSON.stringify(r));
o.sonuc('2 yeni müşteri (bozuk ve adsız atlanır), 1 mevcut', s?.yeniMusteri === 2 && s?.mevcutMusteri === 1, JSON.stringify(s));
o.sonuc('3 yeni araç (42EM101, 42EM102, 42AY002)', s?.yeniArac === 3, JSON.stringify(s));
const nedenler = (s?.atlanan ?? []).map((a) => `${a.kod}:${a.neden}`).sort();
o.sonuc('atlananlar raporda', JSON.stringify(nedenler) === JSON.stringify([
  'CR000002:42XYZ987 zaten kayıtlı', 'CR000003:Ad ya da telefon geçersiz', 'CR000004:Ad ya da telefon geçersiz', 'CR000005:Plaka geçersiz',
]), JSON.stringify(nedenler));

const em = (await o.q(`select m.ad, m.il, m.not_metni, m.aktarim_kodu, m.kayit_durumu, m.hesap_id from musteriler m where m.aktarim_kodu = 'CR000001'`))[0];
o.sonuc('müşteri bilgileri yazıldı, hesapsız ve aktif', em?.ad === 'Eski Müşteri' && em?.il === 'Konya' && em?.kayit_durumu === 'aktif' && em?.hesap_id === null && /diğer adlar/.test(em?.not_metni), JSON.stringify(em));
const a1 = (await o.q(`select marka, model, yil, yakit, renk, sasi_no from araclar where plaka = '42EM101'`))[0];
o.sonuc('araç bilgileri yazıldı', a1?.marka === 'Hyundai' && a1?.yil === 2012 && a1?.yakit === 'dizel' && a1?.sasi_no === 'NLHBN51BAAZ000001', JSON.stringify(a1));
const a2 = (await o.q(`select yil, yakit from araclar where plaka = '42EM102'`))[0];
o.sonuc('geçersiz yıl ve yakıt boş bırakılır', a2?.yil === null && a2?.yakit === null, JSON.stringify(a2));
const ay = (await o.q(`select a.guncel_sahip_id, s.musteri_id from araclar a join arac_sahiplikleri s on s.arac_id = a.id and s.bitis is null where a.plaka = '42AY002'`))[0];
o.sonuc('aynı telefonlu mevcut müşteriye araç eklendi (sahiplik dönemiyle)', ay?.guncel_sahip_id === M.m1A && ay?.musteri_id === M.m1A, JSON.stringify(ay));
o.sonuc('mevcut müşterinin adı değişmedi', (await o.q('select ad from musteriler where id = $1', [M.m1A]))[0].ad === 'Ahmet Yılmaz');

// Tekrar çalıştırma: mükerrer oluşmaz
const r2 = (await o.olarak(U.sahipA, 'select eski_kayitlari_aktar($1, $2) as s', [D.A, JSON.stringify({ musteriler: parca })])).rows?.[0]?.s;
o.sonuc('ikinci aktarımda yeni müşteri ve araç yok', r2?.yeniMusteri === 0 && r2?.yeniArac === 0 && r2?.mevcutMusteri === 3, JSON.stringify(r2));
o.sonuc('ikinci aktarımda kendi araçları "zaten kayıtlı" diye raporlanmaz', (r2?.atlanan ?? []).filter((a) => /zaten/.test(a.neden)).length === 1, JSON.stringify(r2?.atlanan));
o.sonuc('müşteri sayısı değişmedi', (await o.q(`select count(*)::int as n from musteriler where dukkan_id = $1`, [D.A]))[0].n === 4);

// Başka dükkân aynı numarayı ayrı müşteri olarak alır
const rb = (await o.olarak(U.sahipB, 'select eski_kayitlari_aktar($1, $2) as s', [D.B, JSON.stringify({ musteriler: [parca[0]] })])).rows?.[0]?.s;
o.sonuc('B dükkânı kendi kopyasını alır', rb?.yeniMusteri === 1 && rb?.yeniArac === 2, JSON.stringify(rb));
o.sonuc('A sahibi B\'nin aktardığını görmez', (await o.olarak(U.sahipA, `select count(*)::int as n from musteriler where dukkan_id = $1`, [D.B])).rows?.[0]?.n === 0);

o.bitir();
