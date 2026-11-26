/**
 * Supabase repo testleri (PGlite üzerinde). Sözleşmeler sonraki görevlerde buraya eklenir.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, yeniDukkanRepo, type Ortam } from './destek/pgliteRepo';
import { aracMusteriSozlesmesi } from './sozlesme/aracMusteri';

let ortam: Ortam;
beforeAll(async () => {
  ortam = await ortamKur();
}, 60_000);

describe('test ortamı', () => {
  it('yeni dükkân sahibi kendi dükkânının üyesi, başka dükkânın değil', async () => {
    const a = await yeniDukkanRepo(ortam);
    const b = await yeniDukkanRepo(ortam);
    expect(await a.rpc.cagir<boolean>('dukkan_uyesi_mi', { p_dukkan: a.dukkanId })).toBe(true);
    expect(await a.rpc.cagir<boolean>('dukkan_uyesi_mi', { p_dukkan: b.dukkanId })).toBe(false);
  });

  it('çalışan seçenekleri üyeliğe yazılır', async () => {
    const c = await yeniDukkanRepo(ortam, { rol: 'calisan', kasaGorur: false });
    const [u] = await ortam.q(`select rol, kasa_gorur from dukkan_uyeleri where kullanici_id = $1`, [c.kullaniciId]);
    expect(u).toEqual({ rol: 'calisan', kasa_gorur: false });
  });
});

describe('Supabase repo: araç ve müşteri', () => {
  aracMusteriSozlesmesi(async () => (await yeniDukkanRepo(ortam)).repo, {
    // openWorkOrder, addItem ve setWorkOrderStatus Task 3'te yazılır; o görevde bu satır silinir
    atla: ['eski sahibin borcu yeni sahibe geçmez, yeni iş yeni sahibe yazılır'],
  });
});

describe('Supabase repo: dükkân, bildirim ve eksik bölümler', () => {
  it('dükkân bilgisini okur ve günceller; yazma abonelere haber verir', async () => {
    const { repo } = await yeniDukkanRepo(ortam);
    let bildirim = 0;
    const bitir = repo.subscribe(() => bildirim++);
    await repo.updateShop({ name: 'Test Oto', taxNo: '1234567890' });
    const dukkan = await repo.getShop();
    expect(dukkan).toMatchObject({ name: 'Test Oto', taxNo: '1234567890', address: '', nextWorkOrderNo: 1 });
    expect(bildirim).toBe(1);
    bitir();
    await repo.updateShop({ phone: '05320000000' });
    expect(bildirim).toBe(1);
  });

  it('sahip değişimi ve müşteri güncelleme çalışır; hata yazma bildirimi göndermez', async () => {
    const { repo } = await yeniDukkanRepo(ortam);
    const arac = await repo.createVehicle({
      plate: '06 AB 123',
      brand: 'Fiat',
      model: 'Egea',
      owner: { create: { name: 'Ali Veli', phone: '0532 000 00 11', whatsappConsent: true } },
    });
    await repo.changeOwner(arac.id, { create: { name: 'Yeni Sahip', phone: '0532 000 00 12', whatsappConsent: false } });
    const detay = (await repo.getVehicleDetail(arac.id))!;
    expect(detay.ownerHistory).toHaveLength(2);
    expect(detay.ownerHistory[0].customer?.name).toBe('Ali Veli');
    expect(detay.owner?.name).toBe('Yeni Sahip');
    await expect(repo.changeOwner(arac.id, { existingId: detay.owner!.id })).rejects.toThrow('zaten bu müşteride');
    await repo.updateCustomer(detay.owner!.id, { name: ' Yeni Ad ', phone: '0532 000 00 13' });
    expect((await repo.listCustomers()).find((c) => c.id === detay.owner!.id)).toMatchObject({ name: 'Yeni Ad', phone: '905320000013' });
    await expect(repo.updateCustomer(detay.owner!.id, { phone: '12' })).rejects.toThrow('Telefon');
  });

  it('henüz yazılmamış bölümler "Henüz hazır değil." der', async () => {
    const { repo } = await yeniDukkanRepo(ortam);
    await expect(repo.listStock()).rejects.toThrow('Henüz hazır değil.');
  });
});
