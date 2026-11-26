// Test ortamının kendisi: Supabase taklidi kuruluyor mu, SQL dosyaları iki kez çalışabiliyor mu?
import { kur } from './ortam.mjs';

const o = await kur();

o.sonuc('kurulum hatasız bitti ve sorgu çalışıyor', (await o.q('select 1 as bir'))[0]?.bir === 1);

const anonKim = await o.anon('select current_user as kim');
o.sonuc('anon rolüyle sorgu anon olarak çalışır', anonKim.rows?.[0]?.kim === 'anon', JSON.stringify(anonKim));

const id = '00000000-0000-0000-0000-00000000aaaa';
await o.kullaniciEkle(id, 'deneme@test.test');
const uid = await o.olarak(id, 'select auth.uid() as uid');
o.sonuc('olarak() auth.uid() değerini ayarlar', uid.rows?.[0]?.uid === id, JSON.stringify(uid));

o.bitir();
