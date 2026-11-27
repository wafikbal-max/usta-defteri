/**
 * Dexie repo testleri. fake-indexeddb, Node ortamında IndexedDB'yi taklit eder;
 * böylece tarayıcı açmadan Dexie repo'sunu uçtan uca test edebiliyoruz.
 * Ortak davranışlar tests/sozlesme/ altındadır; burada yalnız fabrika ve Dexie'ye özgü testler var.
 */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDexieRepo } from '../src/data/dexie/dexieRepo';
import type { Repo } from '../src/data/types';
import { aracMusteriSozlesmesi } from './sozlesme/aracMusteri';
import { isEmriSozlesmesi } from './sozlesme/isEmri';
import { kalemTeklifSozlesmesi } from './sozlesme/kalemTeklif';
import { musteriSozlesmesi } from './sozlesme/musteri';

let repo: Repo;
let n = 0;

beforeEach(() => {
  // Her test kendi boş veritabanıyla başlasın
  repo = createDexieRepo(`test-${++n}`);
});

const yeni = async () => createDexieRepo(`test-${++n}`);
aracMusteriSozlesmesi(yeni);
isEmriSozlesmesi(yeni);
kalemTeklifSozlesmesi(yeni);
musteriSozlesmesi(yeni);

async function newVehicleWithOrder() {
  const vehicle = await repo.createVehicle({
    plate: '34 abc 123',
    brand: 'Fiat',
    model: 'Egea',
    owner: { create: { name: 'Ali Veli', phone: '0532 000 00 01', whatsappConsent: true } },
  });
  const wo = await repo.openWorkOrder({ vehicleId: vehicle.id, complaint: 'Fren sesi' });
  return { vehicle, wo };
}

describe('ilk açılış', () => {
  it('aynı anda gelen çağrılar tek dükkan ve 6 şablon oluşturur, hata vermez', async () => {
    const results = await Promise.all([repo.getShop(), repo.listVehicles(), repo.listTemplates(), repo.getShop()]);
    expect(results[0].id).toBe(results[3].id);
    expect(await repo.listTemplates()).toHaveLength(6);
  });

  it('aynı anda açılan iş emirleri farklı numara alır', async () => {
    const { vehicle } = await newVehicleWithOrder();
    const [a, b] = await Promise.all([
      repo.openWorkOrder({ vehicleId: vehicle.id, complaint: 'A' }),
      repo.openWorkOrder({ vehicleId: vehicle.id, complaint: 'B' }),
    ]);
    expect(a.no).not.toBe(b.no);
  });
});

describe('örnek veriler', () => {
  it('tutarlı yüklenir: 6 müşteri, 7 araç, 10 iş emri, 1 bekleyen teklif', async () => {
    await repo.loadSeed();
    expect(await repo.listCustomers()).toHaveLength(6);
    expect(await repo.listVehicles()).toHaveLength(7);
    const vehicles = await repo.listVehicles();
    let totalOrders = 0;
    for (const v of vehicles) totalOrders += (await repo.getVehicleDetail(v.vehicle.id))!.workOrders.length;
    expect(totalOrders).toBe(10);
    expect((await repo.getShop()).nextWorkOrderNo).toBe(11);
    const open = await repo.listOpenWorkOrders();
    expect(open).toHaveLength(4);
    expect(open.filter((o) => o.hasPendingQuote)).toHaveLength(1);
    expect((await repo.listTemplates()).map((t) => t.key)).toEqual([
      'arac_hazir',
      'durum_guncelleme',
      'teklif_onay',
      'parca_geldi',
      'bakim_hatirlatma',
      'borc_hatirlatma',
    ]);
  });

  it('veresiye listesi bakiyeye göre sıralı ve ortalama günler farklı', async () => {
    await repo.loadSeed();
    const debtors = await repo.listDebtors();
    const byName = Object.fromEntries(debtors.map((d) => [d.customer.name.split(' ')[0], d]));
    expect(debtors.map((d) => d.balance)).toEqual([...debtors.map((d) => d.balance)].sort((a, b) => b - a));
    expect(Object.keys(byName).sort()).toEqual(['Arslan', 'Hasan', 'Mehmet']);
    expect(byName.Mehmet.avgCollectionDays).toBe(42);
    expect(byName.Arslan.avgCollectionDays).toBe(18);
    expect(byName.Hasan.avgCollectionDays).toBeNull();
    // Hasan'ın borcu: triger 8.500 + KDV = 10.200 − 3.000 = 7.200 ₺
    expect(byName.Hasan.balance).toBe(720000);

    const customers = await repo.listCustomers();
    const ahmet = customers.find((c) => c.name.startsWith('Ahmet'))!;
    const fatma = customers.find((c) => c.name.startsWith('Fatma'))!;
    expect(await repo.getAverageCollectionDays(ahmet.id)).toBe(0);
    const ayse = customers.find((c) => c.name.startsWith('Ayşe'))!;
    expect(await repo.getAverageCollectionDays(ayse.id)).toBe(9);
    expect(await repo.getCustomerBalance(fatma.id)).toBe(0); // eski sahibin borcu ona geçmedi
  });

  it('sıfırlayınca boş dükkan ve varsayılan şablonlar kalır', async () => {
    await repo.loadSeed();
    await repo.resetAll();
    expect(await repo.listVehicles()).toHaveLength(0);
    expect(await repo.listTemplates()).toHaveLength(6);
    expect((await repo.getShop()).nextWorkOrderNo).toBe(1);
  });
});
