// Task 6: talepler, cevaplar, mesajlar
import { kur, engellendi } from './ortam.mjs';
import { U, D, M, A, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);
const hata = (r, kod) => new RegExp(kod).test(r.hata ?? '');

const t1 = await o.olarak(U.m1, `select talep_olustur($1, $2, 'ariza', 'Frenden ses geliyor') as id`, [D.A, A.arac1]);
const T = t1.rows?.[0]?.id;
o.sonuc('m1 kendi aracı için talep açar', !!T, JSON.stringify(t1));
const baskasi = await o.olarak(U.m1, `select talep_olustur($1, $2, 'ariza', 'X') as id`, [D.A, A.arac2]);
o.sonuc('m1, m2\'nin aracıyla talep açamaz', hata(baskasi, 'arac_size_ait_degil'), JSON.stringify(baskasi));
o.sonuc('genel soru araçsız açılabilir', !!(await o.olarak(U.m1, `select talep_olustur($1, null, 'genel_soru', 'Cumartesi açık mısınız?') as id`, [D.A])).rows?.[0]?.id);
o.sonuc('arıza talebi araçsız açılamaz', !!(await o.olarak(U.m1, `select talep_olustur($1, null, 'ariza', 'X') as id`, [D.A])).hata);
o.sonuc('m1 doğrudan talep ekleyemez', engellendi(await o.olarak(U.m1, `insert into talepler (dukkan_id, musteri_id, tur, aciklama) values ($1, $2, 'genel_soru', 'X') returning id`, [D.A, M.m1A])));

// Bekleyen kayıt sahibi
const HB = '00000000-0000-0000-0000-0000000000c5';
await o.kullaniciEkle(HB);
await o.q(`update auth.users set email = 'm905550000066@musteri.usta-defteri.invalid' where id = $1`, [HB]); // kayıttaki telefon hesaptan gelir
await o.olarak(HB, `select kendi_kaydini_olustur('OMERUS', 'Yeni Kişi', '905550000066', '42YK66', 'Fiat', 'Doblo') as id`);
const bekAracId = (await o.q(`select id from araclar where plaka = '42YK66'`))[0].id;
const bt = await o.olarak(HB, `select talep_olustur($1, $2, 'ariza', 'Klima çalışmıyor') as id`, [D.A, bekAracId]);
o.sonuc('bekleyen kayıt sahibi talep açabilir', !!bt.rows?.[0]?.id, JSON.stringify(bt));
o.sonuc('bekleyen kayıt sahibi kendi talebini görür', (await o.olarak(HB, 'select id from talepler')).rows?.length === 1);
o.sonuc('bekleyen kayıt sahibi iş emri göremez', engellendi(await o.olarak(HB, 'select id from is_emirleri')));

// Cevap kuralları
const cv = (tur, tutar, alt, ust) => o.olarak(U.calisanA, 'select talep_cevapla($1, $2, $3, $4, $5, $6, null, null) as id', [T, tur, tutar, alt, ust, 'Not']);
o.sonuc('net cevapta tutar zorunlu', !!(await cv('net', null, null, null)).hata);
o.sonuc('yaklaşık cevapta alt < üst zorunlu', !!(await cv('yaklasik', null, 300000, 200000)).hata);
o.sonuc('randevu cevabında tutar olamaz', !!(await cv('randevu', 100000, null, null)).hata);
o.sonuc('sahipB A\'nın talebine cevap veremez', !!(await o.olarak(U.sahipB, 'select talep_cevapla($1, $2, $3, null, null, null, null, null) as id', [T, 'net', 100000])).hata);

const yak = await cv('yaklasik', null, 200000, 300000);
o.sonuc('yaklaşık cevap verilir', !!yak.rows?.[0]?.id, JSON.stringify(yak));
o.sonuc('talep cevaplandi olur', (await o.q('select durum from talepler where id = $1', [T]))[0].durum === 'cevaplandi');
const kabulY = await o.olarak(U.m1, 'select talep_cevabini_kabul_et($1)', [yak.rows?.[0]?.id]);
const metinY = (await o.q('select kabul_metni from talep_cevaplari where id = $1', [yak.rows?.[0]?.id]))[0]?.kabul_metni ?? '';
o.sonuc('yaklaşık kabul metninde plaka ve "yaklaşık" var', !kabulY.hata && metinY.includes('42ABC123') && metinY.includes('yaklaşık'), metinY || JSON.stringify(kabulY));

const net = await cv('net', 240000, null, null);
o.sonuc('m2 başkasının cevabını kabul edemez', !!(await o.olarak(U.m2, 'select talep_cevabini_kabul_et($1)', [net.rows?.[0]?.id])).hata);
await o.olarak(U.m1, 'select talep_cevabini_kabul_et($1)', [net.rows?.[0]?.id]);
const metinN = (await o.q('select kabul_metni, kabul_tarihi from talep_cevaplari where id = $1', [net.rows?.[0]?.id]))[0];
o.sonuc('net kabul metninde plaka ve tutar var', !!metinN?.kabul_tarihi && metinN.kabul_metni.includes('42ABC123') && metinN.kabul_metni.includes('2.400'), JSON.stringify(metinN));

// Mesajlar
await o.olarak(U.m1, `select talep_mesaj_yaz($1, 'Yarın gelebilir miyim?')`, [T]);
await o.olarak(U.calisanA, `select talep_mesaj_yaz($1, 'Tabii, sabah bekleriz.')`, [T]);
const msj = await o.q('select gonderen_tur from talep_mesajlari where talep_id = $1 order by olusturma, id', [T]);
o.sonuc('mesaj göndereni sunucu belirler (müşteri, dükkân)', msj.length === 2 && msj.some((m) => m.gonderen_tur === 'musteri') && msj.some((m) => m.gonderen_tur === 'dukkan'), JSON.stringify(msj));
o.sonuc('m2, m1\'in talebine yazamaz', !!(await o.olarak(U.m2, `select talep_mesaj_yaz($1, 'X')`, [T])).hata);
o.sonuc('m1 mesajları görür', (await o.olarak(U.m1, 'select id from talep_mesajlari')).rows?.length === 2);
o.sonuc('sahipB A\'nın taleplerini göremez', engellendi(await o.olarak(U.sahipB, 'select id from talepler')));
o.sonuc('m2, m1\'in talebini göremez', engellendi(await o.olarak(U.m2, 'select id from talepler where id = $1', [T])));

// Medya sınırı
for (let i = 1; i <= 4; i++) await o.olarak(U.m1, `select talep_medya_ekle($1, 'foto', $2)`, [T, `${D.A}/${T}/f${i}.jpg`]);
o.sonuc('5. foto → medya_siniri', hata(await o.olarak(U.m1, `select talep_medya_ekle($1, 'foto', $2)`, [T, `${D.A}/${T}/x.jpg`]), 'medya_siniri'));
await o.olarak(U.m1, `select talep_medya_ekle($1, 'video', $2)`, [T, `${D.A}/${T}/v1.mp4`]);
o.sonuc('2. video → medya_siniri', hata(await o.olarak(U.m1, `select talep_medya_ekle($1, 'video', $2)`, [T, `${D.A}/${T}/v2.mp4`]), 'medya_siniri'));
o.sonuc('çalışan medya kayıtlarını görür', (await o.olarak(U.calisanA, 'select id from talep_medyalari')).rows?.length === 5);

// İptal ve birleştirmede taşınma
o.sonuc('m2 talebi iptal edemez', !!(await o.olarak(U.m2, 'select talep_iptal($1)', [T])).hata);
await o.q(`update talepler set durum = 'is_emrine_dondu' where id = $1`, [T]);
o.sonuc('iş emrine dönen talep iptal edilemez', !!(await o.olarak(U.m1, 'select talep_iptal($1)', [T])).hata);
const bekMusteri = (await o.q(`select id from musteriler where hesap_id = $1`, [HB]))[0].id;
await o.olarak(U.calisanA, 'select kaydi_onayla($1, $2)', [bekMusteri, M.m2A]);
const tasindi = await o.q(`select musteri_id from talepler where aciklama = 'Klima çalışmıyor'`);
o.sonuc('birleştirmede bekleyenin talepleri mevcut kayda taşınır', tasindi[0]?.musteri_id === M.m2A, JSON.stringify(tasindi));

// Müşteri detayı: zaman çizelgesi için talep, cevap ve randevu dizileri (mesaj metni dönmez)
await o.q(`insert into randevular (dukkan_id, musteri_id, arac_id, talep_id, gun, aralik, durum) values ($1, $2, $3, $4, current_date + 1, 'sabah', 'onaylandi')`, [D.A, M.m1A, A.arac1, T]);
const md = await o.olarak(U.calisanA, 'select musteri_detay($1) as d', [M.m1A]);
const mdj = md.rows?.[0]?.d;
o.sonuc('musteri_detay talepleri döner', mdj?.requests?.some((r) => r.id === T && r.tur === 'ariza' && r.aciklama === 'Frenden ses geliyor' && r.kaynak === 'musteri'), JSON.stringify(mdj?.requests ?? md.hata));
o.sonuc('musteri_detay cevapları döner (tutar ve kabul tarihiyle)', mdj?.requestAnswers?.length >= 2 && mdj.requestAnswers.some((c) => c.tur === 'net' && c.tutar === 240000 && c.acceptedAt), JSON.stringify(mdj?.requestAnswers));
o.sonuc('musteri_detay randevuları döner', mdj?.appointments?.length === 1 && mdj.appointments[0].aralik === 'sabah' && mdj.appointments[0].durum === 'onaylandi', JSON.stringify(mdj?.appointments));
o.sonuc('musteri_detay talep mesaj metni döndürmez', !!mdj && !JSON.stringify(mdj).includes('"metin"') && !JSON.stringify(mdj).includes('sabah bekleriz'));
o.sonuc('B üyesi musteri_detay çağıramaz', hata(await o.olarak(U.sahipB, 'select musteri_detay($1)', [M.m1A]), 'yetki_yok'));

o.bitir();
