// Plan 2 son inceleme düzeltmeleri: kurulum penceresi, kasa yetkisiz tahsilat, doğrudan tablo yazımı, tahsilat_kaydet,
// müşteri teklif kararı (kalem bazlı ortak yol), kilit sırası, takip km'si, kurtarma yarışı, realtime için guncelleme.
import { kur, SQL_DOSYALARI } from './ortam.mjs';
import { U, D, M, A, dukkanlariKur, musterileriKur } from './ornek.mjs';

const hata = (r, anahtar) => new RegExp(anahtar).test(r.hata ?? '');

// =====================================================================
// 4) Kurulum ara anı: uygulama.sql + giris.sql çalıştı, izinler.sql henüz çalışmadı.
// Sunucu-içi yardımcılar bu anda da anon/authenticated'a kapalı olmalı.
// =====================================================================
const YARDIMCILAR = [
  'musteri_bakiyesi(uuid)', 'j_kalem(is_emri_kalemleri)', 'musteri_coz(uuid, jsonb)', 'dogrudan_is_emri_yok()',
  'is_emri_kilitle(uuid)', 'j_stok_hareketi(stok_hareketleri)', 'kalem_normalize(jsonb)',
  'kalem_stok_esitle(uuid, uuid, uuid, uuid, numeric)', 'kalem_teklifte_mi(uuid, uuid)', 'kalem_stogunu_esitle(is_emri_kalemleri)',
  'onay_tl(bigint)', 'teklif_onay_metni(uuid)', 'teklif_karar_metni(uuid, uuid[])',
  'teklif_kalem_karari_uygula(uuid, uuid[], text, text)', 'teklif_karari_uygula(uuid, text, text, text)',
  'tahsilat_yaz(uuid, bigint, text, uuid, timestamptz)', 'varsayilan_sablonlar()', 'varsayilan_sablonlari_ekle()',
  'j_sablon(mesaj_sablonlari)', 'beklenen_nakit(uuid, date)', 'j_stok_karti(stok_kartlari, bigint)', 'j_parcaci(parcacilar)',
  'j_parcaci_hareketi(parcaci_hareketleri)', 'j_kasa(kasa_hareketleri)', 'j_gun_sonu(gun_sonlari)',
  'davet_denemesi_kaydet(text)', 'davet_kontrol(text, text)', 'hesap_baska_dukkanda_mi(uuid, uuid)',
  'hesap_oturumlarini_kapat(uuid)', 'hesap_kimligi_bul(text)', 'davet_kullan_kurtarma(text, text, uuid)',
];
{
  const ara = await kur({ dosyalar: SQL_DOSYALARI.filter((f) => f !== 'izinler.sql'), tekrar: 1 });
  const acik = [];
  for (const f of YARDIMCILAR) {
    const r = await ara.q(`select has_function_privilege('anon', $1, 'execute') as a, has_function_privilege('authenticated', $1, 'execute') as u,
                                  has_function_privilege('service_role', $1, 'execute') as s`, [f]).catch((e) => [{ hata: e.message }]);
    if (r[0].hata || r[0].a || r[0].u || !r[0].s) acik.push(`${f} ${JSON.stringify(r[0])}`);
  }
  ara.sonuc('izinler.sql öncesi: sunucu-içi yardımcılar anon/authenticated\'a kapalı, service_role\'a açık', acik.length === 0, acik.join('; '));
  ara.sonuc('izinler.sql öncesi: anon is_emri_kilitle çağıramaz', hata(await ara.anon('select is_emri_kilitle(gen_random_uuid())'), 'permission denied'));
}

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);
const cagir = (k, fn, imza, ...p) => o.olarak(k, `select ${fn}(${imza}) as s`, p);
const s = (r) => r.rows?.[0]?.s;

// Kurulum sonu kontrol sorgusu (KURULUM.md'deki ile aynı): anon yalnız iki fonksiyonu çağırabilir
const anonAcik = (await o.q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                              where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') order by 1`)).map((r) => r.proname);
o.sonuc('anon yalnız takip_goruntule + takip_teklif_karari çağırabilir', JSON.stringify(anonAcik) === JSON.stringify(['takip_goruntule', 'takip_teklif_karari']), JSON.stringify(anonAcik));

// Ortak hazırlık: A'da iş emri (m1'in aracı) + işçilik kalemi
const ie = s(await cagir(U.sahipA, 'is_emri_ac', '$1::uuid, $2, $3', A.arac1, 'Fren sesi', 1000));
const kalemEkle = (k, bilgi) => cagir(k, 'kalem_ekle', '$1::jsonb', JSON.stringify(bilgi));
const ki = s(await kalemEkle(U.sahipA, { workOrderId: ie.id, type: 'iscilik', description: 'Fren bakımı', qty: 1, unitPrice: 100000, vatRate: 20 }));
o.sonuc('hazırlık: iş emri ve kalem', !!ie?.id && !!ki?.id);

// =====================================================================
// 2) Kasa yetkisiz çalışan: kapalı gün sorgusu, tahsilat ve teslim ödemesi
// =====================================================================
const bugun = (await o.q(`select bugun_istanbul()::text as g`))[0].g;
const gk = await cagir(U.calisanA, 'gun_kapali_mi', '$1::uuid, $2::date', D.A, bugun);
o.sonuc('kasa yetkisiz çalışan gun_kapali_mi çağırabilir (false)', !gk.hata && s(gk) === false, JSON.stringify(gk));
await cagir(U.sahipA, 'gun_sonu_kapat', '$1::uuid, $2::date, 0', D.A, bugun);
o.sonuc('kapanıştan sonra çalışan için gun_kapali_mi true', s(await cagir(U.calisanA, 'gun_kapali_mi', '$1::uuid, $2::date', D.A, bugun)) === true);
o.sonuc('başka dükkân gun_kapali_mi(A) çağıramaz', hata(await cagir(U.sahipB, 'gun_kapali_mi', '$1::uuid, $2::date', D.A, bugun), 'yetki_yok'));
const od = await cagir(U.calisanA, 'odeme_ekle', `$1::uuid, 5000, 'nakit', $2::uuid`, M.m1A, ie.id);
o.sonuc('kasa yetkisiz çalışan odeme_ekle ile tahsilat alır', !od.hata && s(od)?.amount === 5000, JSON.stringify(od));

// =====================================================================
// 7) tahsilat_kaydet (Plan 1) istemciye kapalı: kontrolleri atlıyordu
// =====================================================================
o.sonuc('authenticated tahsilat_kaydet yetkisi yok',
  (await o.q(`select has_function_privilege('authenticated', 'tahsilat_kaydet(uuid, bigint, text, uuid, text)', 'execute') as y`))[0].y === false);
o.sonuc('çalışan tahsilat_kaydet çağıramaz', hata(await o.olarak(U.calisanA, `select tahsilat_kaydet($1, 1000, 'nakit')`, [M.m1A]), 'permission denied'));

// =====================================================================
// 12) Kalem düzeltme/silme ve tahsilat iş emrinin guncelleme'sini ilerletir (realtime is_emirleri'nden gelir)
// =====================================================================
const eskit = () => o.q(`update is_emirleri set guncelleme = '2000-01-01' where id = $1`, [ie.id]);
const ilerledi = async () => (await o.q(`select guncelleme > '2001-01-01' as y from is_emirleri where id = $1`, [ie.id]))[0].y;
await eskit();
await cagir(U.sahipA, 'kalem_guncelle', `$1::uuid, '{"description":"Fren bakımı ve ayar"}'::jsonb`, ki.id);
o.sonuc('kalem_guncelle iş emri guncelleme\'sini ilerletir', await ilerledi());
const kSil = s(await kalemEkle(U.sahipA, { workOrderId: ie.id, type: 'iscilik', description: 'Silinecek', qty: 1, unitPrice: 1 }));
await eskit();
await cagir(U.sahipA, 'kalem_sil', '$1::uuid', kSil.id);
o.sonuc('kalem_sil iş emri guncelleme\'sini ilerletir', await ilerledi());
await eskit();
await cagir(U.calisanA, 'odeme_ekle', `$1::uuid, 1000, 'kart', $2::uuid`, M.m1A, ie.id);
o.sonuc('iş emrine bağlı tahsilat guncelleme\'yi ilerletir', await ilerledi());

// =====================================================================
// 3) Doğrudan tablo yazımı iş kurallarını atlayamaz
// =====================================================================
for (const [alan, deger] of [
  ['durum', `'teslim'`], ['no', `'X-1'`], ['musteri_id', `'${M.m2A}'`], ['arac_id', `'${A.arac2}'`],
  ['hazir_tarihi', 'now()'], ['teslim_tarihi', 'now()'],
]) {
  const r = await o.olarak(U.sahipA, `update is_emirleri set ${alan} = ${deger} where id = $1 returning id`, [ie.id]);
  o.sonuc(`üye is_emirleri.${alan} alanını doğrudan değiştiremez`, hata(r, 'dogrudan_degisiklik_yok'), JSON.stringify(r));
}
o.sonuc('iş emri durumu doğrudan yazımla değişmedi', (await o.q(`select durum from is_emirleri where id = $1`, [ie.id]))[0].durum === 'kabul');
o.sonuc('şikâyet gibi serbest alan doğrudan değişebilir (politika aynen)',
  (await o.olarak(U.sahipA, `update is_emirleri set sikayet = 'Fren sesi, sağ ön' where id = $1 returning id`, [ie.id])).rows?.length === 1);

// Teslim edilmiş iş emrinin kalemi açık iş emrine taşınamaz (ve tersi)
const ieT = s(await cagir(U.sahipA, 'is_emri_ac', '$1::uuid, $2', A.arac2, 'Yağ değişimi'));
const kT = s(await kalemEkle(U.sahipA, { workOrderId: ieT.id, type: 'iscilik', description: 'Yağ değişimi', qty: 1, unitPrice: 50000 }));
const teslim = await cagir(U.calisanA, 'is_emri_teslim_et', `$1::uuid, 10000, 'nakit'`, ieT.id);
o.sonuc('2) kasa yetkisiz çalışan teslimde ödeme alır', !teslim.hata, JSON.stringify(teslim));
const tasi = await o.olarak(U.sahipA, `update is_emri_kalemleri set is_emri_id = $1 where id = $2 returning id`, [ie.id, kT.id]);
o.sonuc('teslim edilmiş emrin kalemi açık emre taşınamaz', !!tasi.hata, JSON.stringify(tasi));
const geriTasi = await o.olarak(U.sahipA, `update is_emri_kalemleri set is_emri_id = $1 where id = $2 returning id`, [ieT.id, ki.id]);
o.sonuc('açık emrin kalemi teslim edilmiş emre taşınamaz', !!geriTasi.hata, JSON.stringify(geriTasi));
const ieAcik2 = s(await cagir(U.sahipA, 'is_emri_ac', '$1::uuid, $2', A.arac1, 'İkinci iş'));
const acikTasi = await o.olarak(U.sahipA, `update is_emri_kalemleri set is_emri_id = $1 where id = $2 returning id`, [ieAcik2.id, ki.id]);
o.sonuc('açık iki emir arasında da kalem taşınamaz → dogrudan_degisiklik_yok', hata(acikTasi, 'dogrudan_degisiklik_yok'), JSON.stringify(acikTasi));
o.sonuc('teslim edilmiş emrin kalemi silinemez (eski iş emri denetlenir)',
  !!(await o.olarak(U.sahipA, `delete from is_emri_kalemleri where id = $1 returning id`, [kT.id])).hata ||
  (await o.q(`select count(*)::int as n from is_emri_kalemleri where id = $1`, [kT.id]))[0].n === 1);
o.sonuc('açık emrin kalem açıklaması doğrudan değişebilir (politika aynen)',
  (await o.olarak(U.sahipA, `update is_emri_kalemleri set aciklama = 'Fren bakımı (ön)' where id = $1 returning id`, [ki.id])).rows?.length === 1);

// =====================================================================
// 8) Müşteri uygulamasının teklif kararı kalem bazlı ortak yolda: ret → stok iadesi, durum serviste, geçmiş
// =====================================================================
const stok = s(await cagir(U.sahipA, 'stok_karti_kaydet', '$1::uuid, $2::jsonb',
  D.A, JSON.stringify({ name: 'Yağ filtresi', brand: 'X', unit: 'adet', purchasePrice: 5000, salePrice: 10000, minQty: 0 })));
await cagir(U.sahipA, 'stok_alisi', '$1::jsonb', JSON.stringify({ stockItemId: stok.id, qty: 10, unitCost: 5000, payment: { mode: 'kasa', method: 'nakit' } }));
const stokMiktari = async () => Number((await o.q(`select coalesce(sum(degisim), 0) as m from stok_hareketleri where stok_karti_id = $1`, [stok.id]))[0].m);
const ie8 = s(await cagir(U.sahipA, 'is_emri_ac', '$1::uuid, $2', A.arac1, 'Bakım'));
const kStok = s(await kalemEkle(U.sahipA, { workOrderId: ie8.id, type: 'parca', description: 'Yağ filtresi', qty: 2, unitPrice: 10000, vatRate: 20, source: 'stok', stockItemId: stok.id }));
const kIsc = s(await kalemEkle(U.sahipA, { workOrderId: ie8.id, type: 'iscilik', description: 'Filtre değişimi', qty: 1, unitPrice: 15000, vatRate: 20 }));
o.sonuc('hazırlık: stok kalemi stoktan düştü', (await stokMiktari()) === 8);
const t8 = s(await cagir(U.sahipA, 'teklif_olustur', '$1::uuid, $2::uuid[]', ie8.id, [kStok.id, kIsc.id]));
const kr8 = await o.olarak(U.m1, 'select teklif_karari_ver($1, $2)', [t8.id, [kIsc.id]]);
o.sonuc('m1 kısmi karar verir', !kr8.hata, JSON.stringify(kr8));
const k8 = await o.q(`select id, onayli from is_emri_kalemleri where is_emri_id = $1`, [ie8.id]);
o.sonuc('onaylanan kalem onaylı, reddedilen onaysız ve kayıtta', k8.find((k) => k.id === kIsc.id)?.onayli === true && k8.find((k) => k.id === kStok.id)?.onayli === false);
o.sonuc('reddedilen stok kalemi stoğa döner', (await stokMiktari()) === 10, String(await stokMiktari()));
const w8 = (await o.q(`select durum from is_emirleri where id = $1`, [ie8.id]))[0];
o.sonuc('iş emri serviste (onay_bekliyor\'da kalmaz)', w8.durum === 'serviste', JSON.stringify(w8));
const g8 = await o.q(`select durum from is_emri_durum_gecmisi where is_emri_id = $1 order by degisim desc, durum limit 1`, [ie8.id]);
o.sonuc('durum geçmişine serviste yazılır', g8[0]?.durum === 'serviste', JSON.stringify(g8));
const on8 = (await o.q(`select karar, karar_yolu, onay_metni from onay_kayitlari where teklif_id = $1`, [t8.id]))[0];
o.sonuc('kısmi karar: teklif onaylandi, yol musteri_uygulama, metinde onaylanan toplam ve reddedilen',
  on8?.karar === 'onaylandi' && on8.karar_yolu === 'musteri_uygulama' && on8.onay_metni.includes('- Filtre değişimi (1 adet): 180 ₺')
  && on8.onay_metni.includes('180 ₺ toplam tutarı onaylıyorum.') && on8.onay_metni.includes('Reddedilen: Yağ filtresi (2 adet).'), JSON.stringify(on8));
// Tam ret: metin Dexie consentFor ile aynı (teklif_onay_metni), stok iade
const t8b = s(await cagir(U.sahipA, 'teklif_olustur', '$1::uuid, $2::uuid[]', ie8.id, [kStok.id]));
await o.olarak(U.m1, 'select teklif_karari_ver($1, $2)', [t8b.id, []]);
const on8b = (await o.q(`select karar, onay_metni, (select teklif_onay_metni(teklif_id)) as beklenen from onay_kayitlari where teklif_id = $1`, [t8b.id]))[0];
o.sonuc('tam ret: karar reddedildi, metin teklif_onay_metni ile aynı', on8b?.karar === 'reddedildi' && on8b.onay_metni === on8b.beklenen, JSON.stringify(on8b));
o.sonuc('tam ret sonrası stok tam', (await stokMiktari()) === 10);
o.sonuc('m2 m1\'in teklifine karar veremez (yetki korunur)', hata(await o.olarak(U.m2, 'select teklif_karari_ver($1, $2)', [t8b.id, []]), 'yetki_yok'));

// =====================================================================
// 9) Kilit sırası: bütün teklif/kalem yazma yollarında önce iş emri kilitlenir
// =====================================================================
for (const fn of ['kalem_guncelle', 'kalem_sil', 'teklif_karari_usta', 'takip_teklif_karari', 'teklif_karari_ver']) {
  const govde = (await o.q(`select pg_get_functiondef(p.oid) as d from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                             where n.nspname = 'public' and p.proname = $1`, [fn]))[0].d;
  const ieKilit = govde.search(/is_emri_kilitle\(|from is_emirleri where id = [^;]* for update/);
  const digerKilit = govde.search(/from (is_emri_kalemleri|teklifler) where [^;]* for update/);
  o.sonuc(`${fn}: önce iş emri, sonra teklif/kalem kilitlenir`, ieKilit >= 0 && digerKilit > ieKilit, `${ieKilit} / ${digerKilit}`);
}

// =====================================================================
// 10) Takip yanıtındaki km iş emrinin km'si (aracın güncel km'si değil)
// =====================================================================
const ie10 = s(await cagir(U.sahipA, 'is_emri_ac', '$1::uuid, $2, $3', A.arac2, 'Kontrol', 70000));
const tok10 = s(await cagir(U.sahipA, 'takip_linki_olustur', '$1::uuid', ie10.id));
await cagir(U.sahipA, 'arac_guncelle', `$1::uuid, '{"km": 99999}'::jsonb`, A.arac2);
const v10 = (await o.anon('select takip_goruntule($1) as v', [tok10])).rows?.[0]?.v;
o.sonuc('takip yanıtında vehicle.km iş emrinin km\'si', v10?.vehicle?.km === 70000 && v10?.workOrder?.km === 70000, JSON.stringify(v10?.vehicle));

// =====================================================================
// 11) Kurtarma: kontrol + tüketim tek SQL çağrısında, hesap kimliğine kilitle
// =====================================================================
const kurtar = (tel, kod, hesap) => o.servis('select davet_kullan_kurtarma($1, $2, $3) as m', [tel, kod, hesap]);
const kodM2 = (await o.olarak(U.sahipA, 'select davet_olustur($1) as kod', [M.m2A])).rows?.[0]?.kod;
const kr11 = await kurtar('905550000002', kodM2, U.m2);
o.sonuc('yalnız A\'da bağlı hesap: kurtarma daveti tüketir, müşteri kaydını döner', kr11.rows?.[0]?.m === M.m2A, JSON.stringify(kr11));
o.sonuc('kurtarma sonrası davet kullanılmış', (await o.q(`select count(*)::int as n from davetler where musteri_id = $1 and kullanildi is null and son_kullanma > now()`, [M.m2A]))[0].n === 0);
o.sonuc('aynı kod ikinci kez → davet_gecersiz', hata(await kurtar('905550000002', kodM2, U.m2), 'davet_gecersiz'));
// m1 B dükkânında da bağlı → kurtarma reddedilir, davet tüketilmez
await o.q(`insert into musteriler (dukkan_id, ad, telefon, hesap_id) values ($1, 'Ahmet Y.', '905550000001', $2)`, [D.B, U.m1]);
const kodM1 = (await o.olarak(U.sahipA, 'select davet_olustur($1) as kod', [M.m1A])).rows?.[0]?.kod;
o.sonuc('başka dükkânda da bağlı hesap → hesap_baska_dukkanda', hata(await kurtar('905550000001', kodM1, U.m1), 'hesap_baska_dukkanda'));
o.sonuc('reddedilen kurtarmada davet tüketilmez', (await o.q(`select count(*)::int as n from davetler where musteri_id = $1 and kullanildi is null and son_kullanma > now()`, [M.m1A]))[0].n === 1);
// Davetin kaydı bu hesaba bağlı değilse kurtarma değildir
const MY = '00000000-0000-0000-0000-0000000c3a01';
await o.q(`insert into musteriler (id, dukkan_id, ad, telefon) values ($1, $2, 'Yeni Kişi', '905550000033')`, [MY, D.A]);
const kodY = (await o.olarak(U.sahipA, 'select davet_olustur($1) as kod', [MY])).rows?.[0]?.kod;
o.sonuc('bağlı olmayan kaydın daveti kurtarmada kullanılamaz → davet_gecersiz', hata(await kurtar('905550000033', kodY, U.m2), 'davet_gecersiz'));
o.sonuc('authenticated davet_kullan_kurtarma çağıramaz', !!(await o.olarak(U.sahipA, 'select davet_kullan_kurtarma($1, $2, $3)', ['905550000033', kodY, U.m2])).hata);
o.sonuc('anon davet_kullan_kurtarma çağıramaz', !!(await o.anon('select davet_kullan_kurtarma($1, $2, $3)', ['905550000033', kodY, U.m2])).hata);
for (const fn of ['davet_kullan', 'davet_kullan_kurtarma']) {
  const d = (await o.q(`select pg_get_functiondef(p.oid) as d from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                         where n.nspname = 'public' and p.proname = $1`, [fn]))[0]?.d ?? '';
  o.sonuc(`${fn} hesap kimliğine advisory lock alır (bağlama ve kurtarma sırayla)`, /pg_advisory_xact_lock\(hashtextextended\('hesap:'/.test(d));
}

o.bitir();
