// Bakım ve muayene takibi: bakım kaydı, yaklaşanlar adayları, hatırlatma; yetki, RLS ve abonelik
import { kur, engellendi } from './ortam.mjs';
import { U, D, M, A, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);
const hata = (r, kod) => new RegExp(kod).test(r.hata ?? '');
const tek = (r) => (r.rows?.[0] ? Object.values(r.rows[0])[0] : undefined);
const bugun = (await o.q(`select bugun_istanbul()::text as g`))[0].g;
const gun = async (n) => (await o.q(`select (bugun_istanbul() + $1::int)::text as g`, [n]))[0].g;

const isle = (u, arac, bilgi) => o.olarak(u, 'select bakim_isle($1, $2::jsonb)', [arac, JSON.stringify(bilgi)]);

// ---------- bakım işle ----------
const r1 = await isle(U.calisanA, A.arac1, {
  yapilanTarih: bugun, yapilanKm: 85000, not: ' 5W-30 ',
  kalemler: [{ tur: 'yag', sonrakiKm: 95000, sonrakiTarih: await gun(365) }, { tur: 'diger', ad: ' Debriyaj ' }],
});
o.sonuc('çalışan bakım işler', !r1.hata, r1.hata);
const list = tek(await o.olarak(U.calisanA, 'select bakimlari_listele($1) as l', [A.arac1])) ?? [];
o.sonuc('iki kayıt, ad ve not kırpılmış', list.length === 2 && list.some((b) => b.ad === 'Debriyaj' && b.not === '5W-30' && b.yapilanKm === 85000), JSON.stringify(list));
o.sonuc('araç km güncellendi', (await o.q('select km from araclar where id = $1', [A.arac1]))[0].km === 85000);
await isle(U.calisanA, A.arac1, { yapilanTarih: bugun, yapilanKm: 70000, kalemler: [{ tur: 'antifriz' }] });
o.sonuc('km geri gitmez', (await o.q('select km from araclar where id = $1', [A.arac1]))[0].km === 85000);

o.sonuc('kalemler alanı yok → gecersiz_bilgi, km değişmez', hata(await isle(U.calisanA, A.arac1, { yapilanTarih: bugun, yapilanKm: 999999 }), 'gecersiz_bilgi')
  && (await o.q('select km from araclar where id = $1', [A.arac1]))[0].km === 85000);
o.sonuc('kalemler null → gecersiz_bilgi', hata(await isle(U.calisanA, A.arac1, { yapilanTarih: bugun, kalemler: null }), 'gecersiz_bilgi'));
o.sonuc('kalemler nesne → gecersiz_bilgi', hata(await isle(U.calisanA, A.arac1, { yapilanTarih: bugun, kalemler: { tur: 'yag' } }), 'gecersiz_bilgi'));
o.sonuc('kalemsiz → gecersiz_bilgi', hata(await isle(U.calisanA, A.arac1, { yapilanTarih: bugun, kalemler: [] }), 'gecersiz_bilgi'));
o.sonuc('bilinmeyen tür → gecersiz_bilgi', hata(await isle(U.calisanA, A.arac1, { yapilanTarih: bugun, kalemler: [{ tur: 'x' }] }), 'gecersiz_bilgi'));
o.sonuc('sonraki km küçük → gecersiz_bilgi', hata(await isle(U.calisanA, A.arac1, { yapilanTarih: bugun, yapilanKm: 1000, kalemler: [{ tur: 'yag', sonrakiKm: 500 }] }), 'gecersiz_bilgi'));
o.sonuc('adsız diğer → gecersiz_bilgi', hata(await isle(U.calisanA, A.arac1, { yapilanTarih: bugun, kalemler: [{ tur: 'diger', ad: ' ' }] }), 'gecersiz_bilgi'));
o.sonuc('ileri tarih → gecersiz_bilgi', hata(await isle(U.calisanA, A.arac1, { yapilanTarih: await gun(10), kalemler: [{ tur: 'yag' }] }), 'gecersiz_bilgi'));
o.sonuc('B üyesi A aracına işleyemez', hata(await isle(U.sahipB, A.arac1, { yapilanTarih: bugun, kalemler: [{ tur: 'yag' }] }), 'yetki_yok'));
o.sonuc('müşteri işleyemez', hata(await isle(U.m1, A.arac1, { yapilanTarih: bugun, kalemler: [{ tur: 'yag' }] }), 'yetki_yok'));
o.sonuc('B üyesi listeleyemez', hata(await o.olarak(U.sahipB, 'select bakimlari_listele($1)', [A.arac1]), 'yetki_yok'));

// ---------- RLS ----------
o.sonuc('A üyesi tabloyu okur', !engellendi(await o.olarak(U.calisanA, 'select id from bakimlar')));
o.sonuc('B üyesi tabloyu okuyamaz', engellendi(await o.olarak(U.sahipB, 'select id from bakimlar')));
o.sonuc('müşteri tabloyu okuyamaz', engellendi(await o.olarak(U.m1, 'select id from bakimlar')));
o.sonuc('doğrudan ekleme yok', engellendi(await o.olarak(U.sahipA, `insert into bakimlar (dukkan_id, arac_id, tur, yapilan_tarih) values ($1, $2, 'yag', $3) returning id`, [D.A, A.arac1, bugun])));
o.sonuc('anon okuyamaz', engellendi(await o.anon('select id from bakimlar')));
o.sonuc('anon fonksiyonu çağıramaz', !!(await o.anon('select bakimlari_listele($1)', [A.arac1])).hata);
o.sonuc('j_bakim istemciye kapalı', !!(await o.olarak(U.sahipA, 'select j_bakim(b) from bakimlar b limit 1')).hata);

// ---------- yaklaşanlar ----------
await o.q(`update araclar set muayene_bitis = bugun_istanbul() + 10, sigorta_bitis = bugun_istanbul() + 200 where id = $1`, [A.arac2]);
const kay = async (u) => o.olarak(u, 'select yaklasan_kaynaklari($1, $2::date) as k', [D.A, bugun]);
const k1 = tek(await kay(U.calisanA)) ?? [];
const a2 = k1.find((k) => k.arac.id === A.arac2);
o.sonuc('muayenesi yaklaşan araç aday', !!a2 && a2.arac.inspectionUntil === (await gun(10)) && a2.sahip?.name === 'Mehmet Kaya', JSON.stringify(a2));
const a1 = k1.find((k) => k.arac.id === A.arac1);
o.sonuc('bakımına 10.000 km olan araç aday değil (tam liste gönderilmez)', !a1, JSON.stringify(a1));
o.sonuc('bugün tarihi sunucunun gününden çok farklıysa reddedilir', hata(await o.olarak(U.calisanA, 'select yaklasan_kaynaklari($1, $2::date)', [D.A, await gun(10)]), 'gecersiz_bilgi'));

// Tahminle geçen bakım: son okuma eşiğin çok altında ama günlük ortalamayla bugün geçmiş (sabit pay ile kaçardı)
const ATAHMIN = '00000000-0000-0000-0000-0000000a0077';
await o.q(`insert into araclar (id, dukkan_id, plaka, marka, model, guncel_sahip_id, km) values ($1, $2, '42TAH077', 'Örnek', 'Model', $3, 100000)`, [ATAHMIN, D.A, M.m1A]);
await o.q(`insert into bakimlar (dukkan_id, arac_id, tur, yapilan_tarih, yapilan_km, sonraki_km, sonraki_tarih) values
  ($1, $2, 'yag', bugun_istanbul() - 400, 60000, 120000, bugun_istanbul() + 300),
  ($1, $2, 'antifriz', bugun_istanbul() - 200, 100000, null, null)`, [D.A, ATAHMIN]);
const tah = (tek(await kay(U.calisanA)) ?? []).find((k) => k.arac.id === ATAHMIN);
// 200 günde 40.000 km → günde 200 km; son okumadan 200 gün sonra ≈ 140.000 > 120.000
o.sonuc('km tahminiyle geçen bakım aday olur', !!tah && tah.kmNoktalari.length === 2 && tah.kmNoktalari[1].km === 100000, JSON.stringify(tah));
const ozet = (await o.q(`select tahmin from arac_km_ozeti($1, bugun_istanbul()) where arac_id = $2`, [D.A, ATAHMIN]))[0];
o.sonuc('sunucu tahmini istemci kuralıyla aynı (≈140.000)', ozet?.tahmin === 140000, JSON.stringify(ozet));
o.sonuc('arac_km_ozeti istemciye kapalı', !!(await o.olarak(U.sahipA, 'select * from arac_km_ozeti($1, current_date)', [D.A])).hata);
await o.q(`update araclar set muayene_bitis = bugun_istanbul() + 300 where id = $1`, [A.arac2]);
o.sonuc('uzaktaki araç aday değil', !(tek(await kay(U.calisanA)) ?? []).some((k) => k.arac.id === A.arac2));
o.sonuc('B üyesi A yaklaşanlarını göremez', hata(await kay(U.sahipB), 'yetki_yok'));

// ---------- hatırlatma ----------
await o.q(`update araclar set muayene_bitis = '2027-01-01' where id = $1`, [A.arac1]);
const hat = (u, konu, hedef) => o.olarak(u, 'select hatirlatma_kaydet($1, $2, $3)', [A.arac1, konu, hedef]);
o.sonuc('hatırlatma kaydedilir', !(await hat(U.calisanA, 'muayene', '2027-01-01')).hata);
o.sonuc('tekrar basınca tek kayıt', !(await hat(U.calisanA, 'muayene', '2027-01-01')).hata
  && (await o.q(`select count(*)::int as n from hatirlatmalar where arac_id = $1`, [A.arac1]))[0].n === 1);
o.sonuc('hatalı konu → gecersiz_bilgi', hata(await hat(U.calisanA, 'baska', 'x'), 'gecersiz_bilgi'));
o.sonuc('B üyesi hatırlatma yazamaz', hata(await hat(U.sahipB, 'muayene', '2027-01-01'), 'yetki_yok'));
const k2 = (tek(await kay(U.calisanA)) ?? []).find((k) => k.arac.id === A.arac1);
o.sonuc('hatırlatma adayda görünür', k2?.hatirlatmalar?.[0]?.konu === 'muayene', JSON.stringify(k2?.hatirlatmalar));
await o.q(`insert into hatirlatmalar (dukkan_id, arac_id, konu, hedef) values ($1, $2, 'muayene', '2025-01-01')`, [D.A, A.arac1]);
const k3 = (tek(await kay(U.calisanA)) ?? []).find((k) => k.arac.id === A.arac1);
o.sonuc('eski dönemin hatırlatması gönderilmez', k3?.hatirlatmalar?.length === 1, JSON.stringify(k3?.hatirlatmalar));

// ---------- silme ve abonelik ----------
const silinecek = list.find((b) => b.tur === 'diger').id;
o.sonuc('B üyesi silemez', hata(await o.olarak(U.sahipB, 'select bakim_sil($1)', [silinecek]), 'yetki_yok'));
o.sonuc('çalışan silemez', hata(await o.olarak(U.calisanA, 'select bakim_sil($1)', [silinecek]), 'yetki_yok'));
o.sonuc('dükkân sahibi siler', !(await o.olarak(U.sahipA, 'select bakim_sil($1)', [silinecek])).hata
  && (await o.q('select count(*)::int as n from bakimlar where id = $1', [silinecek]))[0].n === 0);
await o.q(`update dukkanlar set abonelik_durumu = 'pasif' where id = $1`, [D.A]);
o.sonuc('pasifte bakım işlenmez', hata(await isle(U.calisanA, A.arac1, { yapilanTarih: bugun, kalemler: [{ tur: 'yag' }] }), 'abonelik_pasif'));
o.sonuc('pasifte hatırlatma yazılmaz', hata(await hat(U.calisanA, 'sigorta', '2027-01-01'), 'abonelik_pasif'));
o.sonuc('pasifte liste okunur', !(await kay(U.calisanA)).hata);
void M;

o.bitir();
