// Testlerde ortak kullanılan örnek veri. Süper kullanıcıyla (RLS'siz) yazılır.
export const U = {
  sahipA: '00000000-0000-0000-0000-0000000000a1',
  calisanA: '00000000-0000-0000-0000-0000000000a2', // kasa_gorur = false
  kasaciA: '00000000-0000-0000-0000-0000000000a3', // kasa_gorur = true
  sahipB: '00000000-0000-0000-0000-0000000000b1',
  yabanci: '00000000-0000-0000-0000-0000000000f1',
  platform: '00000000-0000-0000-0000-0000000000e1',
  m1: '00000000-0000-0000-0000-0000000000c1', // müşteri hesapları
  m2: '00000000-0000-0000-0000-0000000000c2',
};
export const D = {
  A: '00000000-0000-0000-0000-00000000d00a',
  B: '00000000-0000-0000-0000-00000000d00b',
};

/** Dükkânlar ve üyeler */
export async function dukkanlariKur(o) {
  for (const [ad, id] of Object.entries(U)) await o.kullaniciEkle(id, `${ad}@test.test`);
  await o.q(`insert into dukkanlar (id, ad, kod) values ($1, 'Ömer Usta', 'OMERUS'), ($2, 'Başka Servis', 'BASKAS')`, [D.A, D.B]);
  await o.q(`insert into dukkan_uyeleri (dukkan_id, kullanici_id, rol, kasa_gorur) values
    ($1, $2, 'sahip', true), ($1, $3, 'calisan', false), ($1, $4, 'calisan', true), ($5, $6, 'sahip', true)`,
    [D.A, U.sahipA, U.calisanA, U.kasaciA, D.B, U.sahipB]);
  await o.q(`insert into platform_yoneticileri (kullanici_id) values ($1)`, [U.platform]);
}

export const M = {
  m1A: '00000000-0000-0000-0000-0000000c1a01', // m1 hesabının A'daki müşteri kaydı
  m2A: '00000000-0000-0000-0000-0000000c2a01',
};
export const A = {
  arac1: '00000000-0000-0000-0000-0000000a0001', // m1'in aracı (A)
  arac2: '00000000-0000-0000-0000-0000000a0002', // m2'nin aracı (A)
};

/** A dükkânında iki bağlı müşteri ve birer araç (açık sahiplik dönemleriyle) */
export async function musterileriKur(o) {
  await o.q(`insert into musteriler (id, dukkan_id, ad, telefon, hesap_id) values
    ($1, $3, 'Ahmet Yılmaz', '905550000001', $4), ($2, $3, 'Mehmet Kaya', '905550000002', $5)`,
    [M.m1A, M.m2A, D.A, U.m1, U.m2]);
  await o.q(`insert into araclar (id, dukkan_id, plaka, marka, model, guncel_sahip_id) values
    ($1, $3, '42ABC123', 'Fiat', 'Egea', $4), ($2, $3, '42XYZ987', 'Renault', 'Clio', $5)`,
    [A.arac1, A.arac2, D.A, M.m1A, M.m2A]);
  await o.q(`insert into arac_sahiplikleri (dukkan_id, arac_id, musteri_id, baslangic) values
    ($1, $2, $3, now() - interval '1 year'), ($1, $4, $5, now() - interval '1 year')`,
    [D.A, A.arac1, M.m1A, A.arac2, M.m2A]);
}
