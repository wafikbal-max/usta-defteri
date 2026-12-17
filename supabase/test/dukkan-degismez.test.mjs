// Kayıt dükkân değiştiremez: iki dükkâna üye kullanıcı aracın/müşterinin dukkan_id'sini öbür dükkânına çeviremez
import { kur } from './ortam.mjs';
import { U, D, M, A, dukkanlariKur, musterileriKur } from './ornek.mjs';

const o = await kur();
await dukkanlariKur(o);
await musterileriKur(o);
const hata = (r, kod) => new RegExp(kod).test(r.hata ?? '');
const dukkani = async (tablo, id) => (await o.q(`select dukkan_id from ${tablo} where id = $1`, [id]))[0].dukkan_id;

// B'nin sahibi A'da da çalışan: iki dükkâna birden üye
await o.q(`insert into dukkan_uyeleri (dukkan_id, kullanici_id, rol, kasa_gorur) values ($1, $2, 'calisan', false)`, [D.A, U.sahipB]);

// ---------- doğrudan UPDATE ----------
o.sonuc('iki dükkân üyesi aracı öbür dükkânına taşıyamaz',
  hata(await o.olarak(U.sahipB, 'update araclar set dukkan_id = $1 where id = $2 returning id', [D.B, A.arac1]), 'dukkan_degistirilemez')
  && (await dukkani('araclar', A.arac1)) === D.A);
o.sonuc('iki dükkân üyesi müşteriyi öbür dükkânına taşıyamaz',
  hata(await o.olarak(U.sahipB, 'update musteriler set dukkan_id = $1 where id = $2 returning id', [D.B, M.m1A]), 'dukkan_degistirilemez')
  && (await dukkani('musteriler', M.m1A)) === D.A);
o.sonuc('sahiplik dönemi taşınamaz',
  hata(await o.olarak(U.sahipB, 'update arac_sahiplikleri set dukkan_id = $1 where arac_id = $2 returning id', [D.B, A.arac1]), 'dukkan_degistirilemez'));
o.sonuc('süper kullanıcı da taşıyamaz',
  /dukkan_degistirilemez/.test(await o.q('update araclar set dukkan_id = $1 where id = $2', [D.B, A.arac2]).then(() => '', (e) => e.message)));

// ---------- normal güncelleme çalışır ----------
o.sonuc('aynı dükkânla yazmak serbest',
  !(await o.olarak(U.sahipB, 'update araclar set dukkan_id = dukkan_id, km = 1000 where id = $1 returning id', [A.arac1])).hata);
const g = await o.olarak(U.sahipB, 'select arac_guncelle($1, $2::jsonb)', [A.arac1, JSON.stringify({ km: 12345, model: 'Egea Cross' })]);
const a = (await o.q('select km, model, dukkan_id from araclar where id = $1', [A.arac1]))[0];
o.sonuc('arac_guncelle çalışır', !g.hata && a.km === 12345 && a.model === 'Egea Cross' && a.dukkan_id === D.A, g.hata ?? JSON.stringify(a));

// ---------- her dukkan_id tablosunda tetikleyici var ----------
const eksik = await o.q(`select c.table_name as t from information_schema.columns c
    join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name
   where c.table_schema = 'public' and c.column_name = 'dukkan_id' and tb.table_type = 'BASE TABLE'
     and not exists (select 1 from pg_trigger tr where tr.tgrelid = format('public.%I', c.table_name)::regclass
                       and tr.tgname = 'a_dukkan_degismez' and not tr.tgisinternal)`);
o.sonuc('dukkan_id olan bütün tablolarda tetikleyici bağlı', eksik.length === 0, eksik.map((r) => r.t).join(', '));
o.sonuc('tetikleyici fonksiyonu istemciye kapalı',
  !(await o.q(`select has_function_privilege('authenticated', 'dukkan_degismez()', 'execute') as v`))[0].v
  && !(await o.q(`select has_function_privilege('anon', 'dukkan_degismez()', 'execute') as v`))[0].v);

o.bitir();
