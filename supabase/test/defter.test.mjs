// Task 5: defter tabloları ve maliyet gizliliği
import { kur, engellendi } from './ortam.mjs';
import { U, D, M, A, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);

const IE1 = '00000000-0000-0000-0000-00000000e001'; // m1'in iş emri (arac1)
const IE2 = '00000000-0000-0000-0000-00000000e002'; // m2'nin iş emri (arac2)
const K1 = '00000000-0000-0000-0000-00000000f001';
const SK = '00000000-0000-0000-0000-00000000a5a5';
await o.q(`insert into is_emirleri (id, dukkan_id, no, arac_id, musteri_id, durum, sikayet) values
  ($1, $3, '2026-0001', $4, $5, 'serviste', 'Fren sesi'), ($2, $3, '2026-0002', $6, $7, 'kabul', 'Yağ')`,
  [IE1, IE2, D.A, A.arac1, M.m1A, A.arac2, M.m2A]);
await o.q(`insert into is_emri_kalemleri (id, dukkan_id, is_emri_id, tur, aciklama, adet, birim_fiyat, kdv_orani, onayli, kaynak)
  values ($1, $2, $3, 'parca', 'Balata', 1, 150000, 20, true, 'disaridan')`, [K1, D.A, IE1]);
await o.q(`insert into kalem_maliyetleri (kalem_id, dukkan_id, alis_fiyati) values ($1, $2, 90000)`, [K1, D.A]);
await o.q(`insert into stok_kartlari (id, dukkan_id, ad, birim, satis_fiyati) values ($1, $2, 'Motor yağı 5W30', 'litre', 40000)`, [SK, D.A]);
await o.q(`insert into stok_maliyetleri (stok_karti_id, dukkan_id, alis_fiyati) values ($1, $2, 25000)`, [SK, D.A]);
await o.q(`insert into stok_hareketleri (dukkan_id, stok_karti_id, degisim, neden, birim_maliyet) values ($1, $2, 10, 'alis', 25000)`, [D.A, SK]);
await o.q(`insert into kasa_hareketleri (dukkan_id, yon, tutar, yontem, kategori, aciklama) values ($1, 'cikis', 250000, 'nakit', 'parca_alis', 'Yağ alışı')`, [D.A]);
await o.q(`insert into parcacilar (id, dukkan_id, ad) values ('00000000-0000-0000-0000-00000000bbbb', $1, 'Konya Parça')`, [D.A]);
await o.q(`insert into parcaci_hareketleri (dukkan_id, parcaci_id, tur, tutar) values ($1, '00000000-0000-0000-0000-00000000bbbb', 'borc', 250000)`, [D.A]);
await o.q(`insert into gun_sonlari (dukkan_id, gun, beklenen_nakit, sayilan_nakit, fark) values ($1, '2026-11-25', 0, 0, 0)`, [D.A]);
await o.q(`insert into cari_hareketler (dukkan_id, musteri_id, is_emri_id, tur, tutar) values ($1, $2, $3, 'borc', 180000)`, [D.A, M.m1A, IE1]);

// Review Focus 3: çalışan maliyet göremez
for (const t of ['stok_maliyetleri', 'kalem_maliyetleri', 'stok_hareketleri', 'kasa_hareketleri', 'gun_sonlari', 'parcaci_hareketleri']) {
  o.sonuc(`çalışan ${t} göremez`, engellendi(await o.olarak(U.calisanA, `select * from ${t}`)));
  o.sonuc(`kasacı ${t} görür`, (await o.olarak(U.kasaciA, `select * from ${t}`)).rows?.length >= 1);
}
const kolon = await o.olarak(U.calisanA, 'select * from is_emri_kalemleri where id = $1', [K1]);
o.sonuc('çalışan kalemi görür ama alış fiyatı sütunu yok', kolon.rows?.length === 1 && !Object.keys(kolon.rows[0]).some((k) => k.includes('alis')), JSON.stringify(kolon));
const miktar = await o.olarak(U.calisanA, 'select * from stok_miktarlari($1)', [D.A]);
o.sonuc('çalışan stok miktarını fonksiyonla görür (maliyetsiz)', Number(miktar.rows?.[0]?.miktar) === 10 && !('birim_maliyet' in (miktar.rows?.[0] ?? {})), JSON.stringify(miktar));
o.sonuc('sahipB stok_miktarlari(A) çağıramaz', engellendi(await o.olarak(U.sahipB, 'select * from stok_miktarlari($1)', [D.A])));

// Tahsilat (Plan 2: istemci odeme_ekle kullanır; tahsilat_kaydet yalnız sunucu içinden)
const tO = await o.olarak(U.calisanA, `select odeme_ekle($1, 50000, 'nakit', $2) as e`, [M.m1A, IE1]);
const t = { rows: tO.rows ? [{ id: tO.rows[0]?.e?.id }] : undefined };
o.sonuc('çalışan tahsilat kaydeder', !!t.rows?.[0]?.id, JSON.stringify(tO));
const kasaGiris = await o.q(`select count(*)::int as n from kasa_hareketleri where cari_hareket_id = $1 and yon = 'giris' and tutar = 50000`, [t.rows?.[0]?.id]);
o.sonuc('tahsilat aynı işlemde kasaya girer', kasaGiris[0].n === 1);
o.sonuc('sıfır tahsilat reddedilir', !!(await o.olarak(U.calisanA, `select odeme_ekle($1, 0, 'nakit') as id`, [M.m1A])).hata);
o.sonuc('çalışan tahsilat_kaydet fonksiyonunu doğrudan çağıramaz', !!(await o.olarak(U.calisanA, `select tahsilat_kaydet($1, 1000, 'nakit') as id`, [M.m1A])).hata);
o.sonuc('çalışan cari hareket silemez', engellendi(await o.olarak(U.calisanA, 'delete from cari_hareketler where id = $1 returning id', [t.rows?.[0]?.id])));
o.sonuc('kasacı cari hareket silebilir', (await o.olarak(U.kasaciA, 'delete from cari_hareketler where id = $1 returning id', [t.rows?.[0]?.id])).rows?.length === 1);

// Müşteri görünürlüğü
const m1ie = await o.olarak(U.m1, 'select id from is_emirleri');
o.sonuc('m1 yalnız kendi iş emrini görür', m1ie.rows?.length === 1 && m1ie.rows[0].id === IE1, JSON.stringify(m1ie));
o.sonuc('m1 kendi kalemini görür', (await o.olarak(U.m1, 'select id from is_emri_kalemleri')).rows?.length === 1);
o.sonuc('m1 kalem maliyetini göremez', engellendi(await o.olarak(U.m1, 'select * from kalem_maliyetleri')));
o.sonuc('m1 kendi cari hareketini görür', (await o.olarak(U.m1, 'select id from cari_hareketler')).rows?.length === 1);
o.sonuc('m2, m1\'in iş emrini göremez', engellendi(await o.olarak(U.m2, 'select id from is_emirleri where id = $1', [IE1])));
o.sonuc('m1 iş emri durumunu değiştiremez', engellendi(await o.olarak(U.m1, `update is_emirleri set durum = 'teslim' where id = $1 returning id`, [IE1])));
o.sonuc('sahipB A\'nın iş emrini göremez', engellendi(await o.olarak(U.sahipB, 'select id from is_emirleri')));

// Review Focus 1: devirden sonra açılan iş emri
await o.q(`update arac_sahiplikleri set bitis = now() where arac_id = $1 and bitis is null`, [A.arac1]);
await o.q(`insert into arac_sahiplikleri (dukkan_id, arac_id, musteri_id) values ($1, $2, $3)`, [D.A, A.arac1, M.m2A]);
const IE3 = '00000000-0000-0000-0000-00000000e003';
await o.q(`insert into is_emirleri (id, dukkan_id, no, arac_id, musteri_id, durum, sikayet) values ($1, $2, '2026-0003', $3, $4, 'kabul', 'Lastik')`, [IE3, D.A, A.arac1, M.m2A]);
o.sonuc('eski sahip devirden sonraki iş emrini göremez', engellendi(await o.olarak(U.m1, 'select id from is_emirleri where id = $1', [IE3])));
o.sonuc('yeni sahip eski sahibin iş emrini göremez', engellendi(await o.olarak(U.m2, 'select id from is_emirleri where id = $1', [IE1])));

// Takip linki
o.sonuc('anon iş emirlerini göremez', engellendi(await o.anon('select id from is_emirleri')));
await o.q(`insert into takip_linkleri (dukkan_id, token, is_emri_id) values ($1, 'gecerli-token-123-gecerli-token-123-gecerli-token', $2), ($1, 'iptal-token-456-iptal-token-456-iptal-token-456-x', $2)`, [D.A, IE1]);
await o.q(`update takip_linkleri set iptal = now() where token = 'iptal-token-456-iptal-token-456-iptal-token-456-x'`);
await o.q(`insert into takip_linkleri (dukkan_id, token, is_emri_id, son_kullanma) values ($1, 'eski-token-789-eski-token-789-eski-token-789-xyz', $2, now() - interval '1 day')`, [D.A, IE1]);
const tk = await o.anon(`select takip_goruntule('gecerli-token-123-gecerli-token-123-gecerli-token') as v`);
const v = tk.rows?.[0]?.v;
o.sonuc('anon geçerli takip linkini görür', v?.plaka === '42ABC123' && v?.is_emri_no === '2026-0001', JSON.stringify(tk));
const metin = JSON.stringify(v ?? {});
o.sonuc('takip yanıtında maliyet ve müşteri telefonu yok', !/alis/.test(metin) && !metin.includes('905550000001'), metin);
o.sonuc('iptal edilmiş token → null', (await o.anon(`select takip_goruntule('iptal-token-456-iptal-token-456-iptal-token-456-x') as v`)).rows?.[0]?.v === null);
o.sonuc('süresi geçmiş token → null', (await o.anon(`select takip_goruntule('eski-token-789-eski-token-789-eski-token-789-xyz') as v`)).rows?.[0]?.v === null);
o.sonuc('anon başka fonksiyon çağıramaz', !!(await o.anon('select stok_miktarlari($1)', [D.A])).hata);

o.bitir();
