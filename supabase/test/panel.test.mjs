// Plan 3: web paneli fonksiyonları — sayfalı listeler, sayaç, müşteri detayı, maliyet, çalışanlar, davetler. RLS ve yetki.
import { kur } from './ortam.mjs';
import { U, D, M, A, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);

const hata = (r, anahtar) => new RegExp(anahtar).test(r.hata ?? '');
const cagir = (kullanici, fn, imza, ...p) => o.olarak(kullanici, `select ${fn}(${imza}) as s`, p);
const deger = (r) => r.rows?.[0]?.s;

// ---------- Task 2: iş emri sayaçları ve sayfalı liste ----------
const SAYFA = JSON.stringify({ limit: 50, offset: 0 });
o.sonuc('B üyesi is_emri_sayilari(A) → yetki_yok', hata(await cagir(U.sahipB, 'is_emri_sayilari', '$1::uuid', D.A), 'yetki_yok'));
o.sonuc('B üyesi is_emirleri_listele(A) → yetki_yok',
  hata(await cagir(U.sahipB, 'is_emirleri_listele', '$1::uuid, $2::jsonb', D.A, SAYFA), 'yetki_yok'));
o.sonuc('müşteri hesabı sayaç ve listeyi çağıramaz',
  hata(await cagir(U.m1, 'is_emri_sayilari', '$1::uuid', D.A), 'yetki_yok') &&
  hata(await cagir(U.m1, 'is_emirleri_listele', '$1::uuid, $2::jsonb', D.A, SAYFA), 'yetki_yok'));
o.sonuc('limit 500 → gecersiz_bilgi',
  hata(await cagir(U.sahipA, 'is_emirleri_listele', '$1::uuid, $2::jsonb', D.A, JSON.stringify({ limit: 500, offset: 0 })), 'gecersiz_bilgi'));
o.sonuc('kasa yetkisiz çalışan sayaç görür (dört anahtar)',
  Object.keys(deger(await cagir(U.calisanA, 'is_emri_sayilari', '$1::uuid', D.A)) ?? {}).sort().join() === 'hazir,kabul,onay_bekliyor,serviste');

// ---------- Task 3: detaylı müşteri ve müşteri özetleri ----------
const MUSTERI = JSON.stringify({ name: 'Yeni', phone: '905550000301', whatsappConsent: true });
o.sonuc("B üyesi A'ya musteri_olustur → yetki_yok", hata(await cagir(U.sahipB, 'musteri_olustur', '$1::uuid, $2::jsonb', D.A, MUSTERI), 'yetki_yok'));
o.sonuc('B üyesi musteri_ozetleri(A) → yetki_yok', hata(await cagir(U.sahipB, 'musteri_ozetleri', '$1::uuid, $2::jsonb', D.A, SAYFA), 'yetki_yok'));
o.sonuc('müşteri hesabı musteri_ozetleri / musteri_telefonla çağıramaz',
  hata(await cagir(U.m1, 'musteri_ozetleri', '$1::uuid, $2::jsonb', D.A, SAYFA), 'yetki_yok') &&
  hata(await cagir(U.m1, 'musteri_telefonla', '$1::uuid, $2::text', D.A, '905550000001'), 'yetki_yok'));
o.sonuc('SQL de geçersiz doğum gününü reddeder',
  hata(await cagir(U.sahipA, 'musteri_guncelle', `$1::uuid, '{"birthday":"2026-02-30"}'::jsonb`, M.m1A), 'gecersiz_bilgi'));
o.sonuc("SQL de rakam olmayan vergi no'yu reddeder",
  hata(await cagir(U.sahipA, 'musteri_guncelle', `$1::uuid, '{"taxNo":"12ab"}'::jsonb`, M.m1A), 'gecersiz_bilgi'));
{
  const ozet = async () => Object.fromEntries((deger(await cagir(U.sahipA, 'musteri_ozetleri', '$1::uuid, $2::jsonb', D.A, SAYFA)) ?? [])
    .map((r) => [r.customer.id, r.appStatus]));
  const m3 = '00000000-0000-0000-0000-0000000c3a01';
  await o.q(`insert into musteriler (id, dukkan_id, ad, telefon) values ($1, $2, 'Davetli', '905550000302')`, [m3, D.A]);
  let d = await ozet();
  o.sonuc('hesabı bağlı müşteri: kullaniyor; davetsiz: yok', d[M.m1A] === 'kullaniyor' && d[m3] === 'yok');
  await cagir(U.sahipA, 'davet_olustur', '$1::uuid', m3);
  d = await ozet();
  o.sonuc('yeni davet: davet_edildi', d[m3] === 'davet_edildi');
  await o.q(`update davetler set son_kullanma = now() - interval '1 minute' where musteri_id = $1`, [m3]);
  d = await ozet();
  o.sonuc('süresi geçmiş davet: yok', d[m3] === 'yok');
}

// ---------- Task 4: detaylı araç ----------
o.sonuc('kasa yetkisiz çalışan araç bilgisini güncelleyebilir',
  !(await cagir(U.calisanA, 'arac_guncelle', `$1::uuid, '{"color":"Kırmızı","inspectionUntil":"2027-01-01"}'::jsonb`, A.arac1)).hata &&
  (await o.q(`select renk, muayene_bitis::text as m from araclar where id = $1`, [A.arac1]))[0].m === '2027-01-01');
o.sonuc('B üyesi A aracını güncelleyemez',
  hata(await cagir(U.sahipB, 'arac_guncelle', `$1::uuid, '{"color":"X"}'::jsonb`, A.arac1), 'yetki_yok'));
o.sonuc('SQL geçersiz muayene tarihini reddeder',
  hata(await cagir(U.sahipA, 'arac_guncelle', `$1::uuid, '{"inspectionUntil":"2026-13-01"}'::jsonb`, A.arac1), 'gecersiz_bilgi'));

// ---------- Task 5: müşteri detayı ----------
o.sonuc('B üyesi musteri_detay(A müşterisi) → yetki_yok', hata(await cagir(U.sahipB, 'musteri_detay', '$1::uuid', M.m1A), 'yetki_yok'));
{
  const r = await cagir(U.calisanA, 'musteri_detay', '$1::uuid', M.m1A);
  const d = deger(r);
  o.sonuc('kasa yetkisiz çalışan müşteri detayını görür, cari gelir', !r.hata && Array.isArray(d?.ledger) && d.customer.id === M.m1A);
  o.sonuc('müşteri detayında kod özeti yok', !JSON.stringify(d ?? {}).includes('kod_ozeti') && !JSON.stringify(d ?? {}).includes('kodOzeti'));
}
o.sonuc('müşteri hesabı musteri_detay çağıramaz', hata(await cagir(U.m1, 'musteri_detay', '$1::uuid', M.m1A), 'yetki_yok'));

// ---------- Task 6: kasa yetkisiz çalışan — dışarıdan parça, maliyet tamamlama, parçacı bakiyesi ----------
{
  const wo = deger(await cagir(U.sahipA, 'is_emri_ac', '$1::uuid, $2::text, null::int', A.arac2, 'Ayna'));
  const r = await cagir(U.calisanA, 'kalem_ekle', '$1::jsonb', JSON.stringify({ workOrderId: wo.id, type: 'parca', description: 'Ayna', qty: 1, unitPrice: 50000, source: 'disaridan' }));
  o.sonuc('kasa yetkisiz çalışan alış fiyatsız dışarıdan kalem ekler', !r.hata, r.hata);
  const kalem = deger(r);
  const BILGI = JSON.stringify({ purchasePrice: 30000, purchasePayment: { mode: 'kasa', method: 'nakit' } });
  o.sonuc('çalışan kalem_maliyeti_tamamla → kasa_yetkisi_yok',
    hata(await cagir(U.calisanA, 'kalem_maliyeti_tamamla', '$1::uuid, $2::jsonb', kalem?.id, BILGI), 'kasa_yetkisi_yok'));
  o.sonuc('çalışan maliyetsiz_kalemler → boş liste', JSON.stringify(deger(await cagir(U.calisanA, 'maliyetsiz_kalemler', '$1::uuid', D.A))) === '[]');
  o.sonuc('sahip maliyetsiz kalemi görür',
    (deger(await cagir(U.sahipA, 'maliyetsiz_kalemler', '$1::uuid', D.A)) ?? []).some((x) => x.item.id === kalem?.id));
  o.sonuc('B üyesi A kalemine maliyet yazamaz',
    hata(await cagir(U.sahipB, 'kalem_maliyeti_tamamla', '$1::uuid, $2::jsonb', kalem?.id, BILGI), 'yetki_yok'));
  o.sonuc('sahip maliyeti tamamlar, kasa çıkışı yazılır',
    !(await cagir(U.sahipA, 'kalem_maliyeti_tamamla', '$1::uuid, $2::jsonb', kalem?.id, BILGI)).hata &&
    (await o.q(`select count(*)::int as n from kasa_hareketleri where kalem_id = $1 and tutar = 30000`, [kalem?.id]))[0].n === 1);
  o.sonuc('ikinci tamamlama → maliyet_var', hata(await cagir(U.sahipA, 'kalem_maliyeti_tamamla', '$1::uuid, $2::jsonb', kalem?.id, BILGI), 'maliyet_var'));
}
await o.q(`insert into parcacilar (dukkan_id, ad) values ($1, 'Test Parçacı')`, [D.A]);
o.sonuc('kasa yetkisiz çalışana parçacı bakiyesi null',
  (deger(await cagir(U.calisanA, 'parcacilari_listele', '$1::uuid', D.A)) ?? []).every((x) => x.balance === null) &&
  (deger(await cagir(U.sahipA, 'parcacilari_listele', '$1::uuid', D.A)) ?? []).every((x) => typeof x.balance === 'number'));

// ---------- Task 7: gün sonu izi ----------
await cagir(U.sahipA, 'gun_sonu_kapat', `$1::uuid, '2026-11-20'::date, 1000::bigint, 'ilk'::text`, D.A);
await cagir(U.sahipA, 'gun_sonu_kapat', `$1::uuid, '2026-11-20'::date, 2000::bigint, 'ikinci'::text`, D.A);
o.sonuc('yeniden kapatma geçmişe yazıldı',
  (await o.q(`select sayilan_nakit, kapatan from gun_sonu_gecmisi where dukkan_id = $1 and gun = '2026-11-20'`, [D.A]))
    .map((r) => r.sayilan_nakit).join() === '1000');
o.sonuc('kasa yetkisiz çalışan gün sonu geçmişini okuyamaz',
  ((await o.olarak(U.calisanA, `select count(*)::int as n from gun_sonu_gecmisi`)).rows?.[0]?.n ?? -1) === 0);
o.sonuc('kasa yetkili çalışan geçmişi okur',
  ((await o.olarak(U.kasaciA, `select count(*)::int as n from gun_sonu_gecmisi`)).rows?.[0]?.n ?? -1) === 1);
o.sonuc('üye gün sonu geçmişine doğrudan yazamaz',
  !!(await o.olarak(U.sahipA, `insert into gun_sonu_gecmisi (dukkan_id, gun, beklenen_nakit, sayilan_nakit, fark, kapanis) values ($1, '2026-11-21', 0, 0, 0, now())`, [D.A])).hata);

o.bitir();
