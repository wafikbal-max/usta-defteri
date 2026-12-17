/** Dexie: bakım kaydı, yaklaşanlar, hatırlatma ve 3 → 4 şema geçişi */
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { SCHEMA_V3, UstaDB } from '../src/data/dexie/db';
import { createDexieRepo } from '../src/data/dexie/dexieRepo';
import { addDays, dayKey } from '../src/lib/date';

let n = 0;
const yeniRepo = () => createDexieRepo(`bakim-test-${++n}`);
const BUGUN = dayKey();

async function aracli() {
  const repo = yeniRepo();
  const arac = await repo.createVehicle({
    plate: '42 TST 001',
    brand: 'Örnek',
    model: 'Model',
    km: 80000,
    owner: { create: { name: 'Deneme Müşteri', phone: '05550000001', whatsappConsent: true } },
  });
  return { repo, arac };
}

describe('bakım kaydı', () => {
  it('her kalem ayrı kayıt; araç km\'si büyürse güncellenir', async () => {
    const { repo, arac } = await aracli();
    await repo.bakimIsle({
      aracId: arac.id,
      yapilanTarih: BUGUN,
      yapilanKm: 85000,
      not: '  5W-30  ',
      kalemler: [
        { tur: 'yag', sonrakiKm: 95000, sonrakiTarih: addDays(BUGUN, 365) },
        { tur: 'diger', ad: ' Debriyaj ' },
      ],
    });
    const list = await repo.listBakimlar(arac.id);
    expect(list).toHaveLength(2);
    expect(list.find((b) => b.tur === 'diger')).toMatchObject({ ad: 'Debriyaj', yapilanKm: 85000, not: '5W-30' });
    expect((await repo.getVehicleDetail(arac.id))?.vehicle.km).toBe(85000);
  });

  it('km geri gitmez', async () => {
    const { repo, arac } = await aracli();
    await repo.bakimIsle({ aracId: arac.id, yapilanTarih: BUGUN, yapilanKm: 70000, kalemler: [{ tur: 'yag' }] });
    expect((await repo.getVehicleDetail(arac.id))?.vehicle.km).toBe(80000);
  });

  it('hatalı girdi kaydedilmez', async () => {
    const { repo, arac } = await aracli();
    await expect(repo.bakimIsle({ aracId: arac.id, yapilanTarih: BUGUN, kalemler: [] })).rejects.toThrow('kalem');
    await expect(repo.bakimIsle({ aracId: 'yok', yapilanTarih: BUGUN, kalemler: [{ tur: 'yag' }] })).rejects.toThrow('Araç');
    expect(await repo.listBakimlar(arac.id)).toHaveLength(0);
  });

  it('silinir', async () => {
    const { repo, arac } = await aracli();
    await repo.bakimIsle({ aracId: arac.id, yapilanTarih: BUGUN, kalemler: [{ tur: 'antifriz' }] });
    const [b] = await repo.listBakimlar(arac.id);
    await repo.bakimSil(b.id);
    expect(await repo.listBakimlar(arac.id)).toHaveLength(0);
  });
});

describe('yaklaşanlar ve hatırlatma', () => {
  it('muayenesi yaklaşan ve bakımı geçen araç listede; uzaktaki yok', async () => {
    const { repo, arac } = await aracli();
    await repo.updateVehicle(arac.id, { inspectionUntil: addDays(BUGUN, 10), insuranceUntil: addDays(BUGUN, 200) });
    await repo.bakimIsle({ aracId: arac.id, yapilanTarih: addDays(BUGUN, -400), kalemler: [{ tur: 'polen_filtresi', sonrakiTarih: addDays(BUGUN, -5) }] });
    const list = await repo.listYaklasanlar(BUGUN);
    expect(list.map((s) => [s.konu, s.durum])).toEqual([
      ['bakim:polen_filtresi', 'gecti'],
      ['muayene', 'yaklasti'],
    ]);
    expect(list[0].sahip?.name).toBe('Deneme Müşteri');
  });

  it('hatırlatma aynı dönem için kaydedilir, tekrar basınca tek kayıt kalır', async () => {
    const { repo, arac } = await aracli();
    const tarih = addDays(BUGUN, 3);
    await repo.updateVehicle(arac.id, { inspectionUntil: tarih });
    await repo.hatirlatmaKaydet({ aracId: arac.id, konu: 'muayene', hedef: tarih });
    await repo.hatirlatmaKaydet({ aracId: arac.id, konu: 'muayene', hedef: tarih });
    const [s] = await repo.listYaklasanlar(BUGUN);
    expect(s.hatirlatildi).not.toBeNull();
    await expect(repo.hatirlatmaKaydet({ aracId: arac.id, konu: 'baska', hedef: tarih })).rejects.toThrow('hatalı');
  });

  it('resetAll bakım ve hatırlatmaları da siler', async () => {
    const { repo, arac } = await aracli();
    await repo.bakimIsle({ aracId: arac.id, yapilanTarih: BUGUN, kalemler: [{ tur: 'yag' }] });
    await repo.resetAll();
    expect(await repo.listBakimlar(arac.id)).toHaveLength(0);
  });
});

describe('şema geçişi 3 → 4', () => {
  it('eski kayıtlar kalır, bakım tabloları boş gelir', async () => {
    const name = 'bakim-gecis-test';
    const t = '2026-10-01T10:00:00.000Z';
    // Sürüm 3 veritabanı (bakım tabloları yokken)
    const v3 = new Dexie(name);
    v3.version(3).stores(SCHEMA_V3);
    await v3.table('vehicles').add({ id: 'v1', shopId: 's', createdAt: t, updatedAt: t, plate: '42TST001', brand: 'Örnek', model: '', currentOwnerId: 'c1', ownerHistory: [] });
    v3.close();

    const db = new UstaDB(name);
    await db.open();
    expect(db.verno).toBe(4);
    expect(await db.vehicles.count()).toBe(1);
    expect(await db.bakimlar.count()).toBe(0);
    expect(await db.hatirlatmalar.count()).toBe(0);
    db.close();
  });
});
