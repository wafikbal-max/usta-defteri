/**
 * Müşteri sözleşmesi (Plan 3): detaylı kayıt alanları, mükerrer telefon, sayfalı müşteri listesi.
 * Dexie ve Supabase repo'ları aynı sözleşmeyi koşar.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { RepoError, type CustomerInput, type Repo } from '../../src/data/types';

export function musteriSozlesmesi(yeni: () => Promise<Repo>): void {
  let repo: Repo;
  beforeEach(async () => {
    repo = await yeni();
  });
  const SAYFA = { limit: 50, offset: 0 };

  const tam: CustomerInput = {
    name: 'Ayşe Demir',
    phone: '0532 000 00 41',
    whatsappConsent: false,
    phone2: '0533 000 00 42',
    address: 'Sanayi Sitesi 4. blok',
    city: 'Konya',
    district: 'Selçuklu',
    kind: 'firma',
    companyTitle: 'Demir Nakliyat Ltd.',
    taxOffice: 'Selçuk',
    taxNo: '1234567890',
    birthday: '1980-05-17',
    source: 'tavsiye',
    sourceNote: 'Komşusu önerdi',
    note: 'Sabah arayın',
    kvkkConsentAt: '2026-11-27T08:00:00.000Z',
    campaignConsentAt: '2026-11-27T08:00:00.000Z',
  };

  describe('detaylı müşteri kaydı', () => {
    it('bütün alanlar yazılır ve listede geri gelir', async () => {
      const c = await repo.createCustomer(tam);
      const [s] = await repo.listCustomerSummaries(SAYFA);
      expect(s.customer.id).toBe(c.id);
      const { name, phone, whatsappConsent, phone2, ...geri } = s.customer as unknown as Record<string, unknown>;
      expect({ name, phone, whatsappConsent, phone2 }).toEqual({ name: 'Ayşe Demir', phone: '905320000041', whatsappConsent: false, phone2: '905330000042' });
      for (const k of ['address', 'city', 'district', 'kind', 'companyTitle', 'taxOffice', 'taxNo', 'birthday', 'source', 'sourceNote', 'note'] as const)
        expect(geri[k]).toBe(tam[k]);
      expect(new Date(geri.kvkkConsentAt as string).toISOString()).toBe(tam.kvkkConsentAt);
      expect(s).toMatchObject({ balance: 0, plates: [], lastVisit: null, appStatus: 'yok' });
    });

    it('boş metin ya da null alanı siler', async () => {
      const c = await repo.createCustomer(tam);
      await repo.updateCustomer(c.id, { note: '', kvkkConsentAt: null });
      const [s] = await repo.listCustomerSummaries(SAYFA);
      expect(s.customer.note).toBeUndefined();
      expect(s.customer.kvkkConsentAt).toBeUndefined();
      expect(s.customer.address).toBe(tam.address);
    });

    it('geçersiz doğum günü ve vergi no reddedilir', async () => {
      const c = await repo.createCustomer({ name: 'X', phone: '0532 000 00 43', whatsappConsent: true });
      await expect(repo.updateCustomer(c.id, { birthday: '2026-02-30' })).rejects.toThrow('Doğum günü hatalı.');
      await expect(repo.updateCustomer(c.id, { taxNo: '12ab' })).rejects.toThrow('Vergi numarası 10 ya da 11 rakam olmalı.');
      await expect(repo.updateCustomer(c.id, { phone2: '12' })).rejects.toThrow('İkinci telefon hatalı.');
    });

    it('bireysele dönünce firma bilgileri silinir', async () => {
      const c = await repo.createCustomer(tam);
      await repo.updateCustomer(c.id, { kind: 'bireysel' });
      const [s] = await repo.listCustomerSummaries(SAYFA);
      expect(s.customer.kind).toBe('bireysel');
      expect(s.customer.companyTitle).toBeUndefined();
      expect(s.customer.taxNo).toBeUndefined();
    });

    it('aynı telefonla ikinci müşteri açılamaz', async () => {
      await repo.createCustomer({ name: 'A', phone: '0532 000 00 44', whatsappConsent: true });
      const p = repo.createCustomer({ name: 'B', phone: '05320000044', whatsappConsent: true });
      await expect(p).rejects.toThrow(RepoError);
      await expect(p).rejects.toThrow('Bu telefon numarası başka bir müşteride kayıtlı.');
    });

    it('telefonla müşteri bulunur', async () => {
      const c = await repo.createCustomer({ name: 'A', phone: '0532 000 00 45', whatsappConsent: true });
      expect((await repo.findCustomerByPhone('0532 000 00 45'))?.id).toBe(c.id);
      expect(await repo.findCustomerByPhone('0532 000 00 46')).toBeNull();
    });
  });

  describe('sayfalı müşteri listesi', () => {
    it('borçlu süzgeci yalnız bakiyesi olanları verir; plaka ve son geliş özetlenir', async () => {
      const v = await repo.createVehicle({
        plate: '42 ab 101',
        brand: 'Fiat',
        model: 'Egea',
        owner: { create: { name: 'Borçlu', phone: '0532 000 00 47', whatsappConsent: true } },
      });
      await repo.createCustomer({ name: 'Temiz', phone: '0532 000 00 48', whatsappConsent: true });
      const wo = await repo.openWorkOrder({ vehicleId: v.id, complaint: 'x' });
      await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'İşçilik', qty: 1, unitPrice: 10000 });
      await repo.deliverWorkOrder(wo.id);
      const borclu = await repo.listCustomerSummaries({ ...SAYFA, filter: 'borclu' });
      expect(borclu.map((r) => r.customer.name)).toEqual(['Borçlu']);
      expect(borclu[0]).toMatchObject({ balance: 12000, plates: ['42AB101'], lastVisit: wo.createdAt });
      expect(await repo.listCustomerSummaries(SAYFA)).toHaveLength(2);
    });

    it('Türkçe büyük/küçük harfle ve plakayla arar', async () => {
      await repo.createCustomer({ name: 'İSMAİL TEST', phone: '0532 000 00 49', whatsappConsent: true });
      await repo.createCustomer({ name: 'ıspanak', phone: '0532 000 00 50', whatsappConsent: true });
      expect((await repo.listCustomerSummaries({ ...SAYFA, search: 'ismail' })).map((r) => r.customer.name)).toEqual(['İSMAİL TEST']);
      expect(await repo.listCustomerSummaries({ ...SAYFA, search: 'ispanak' })).toHaveLength(0);
      expect(await repo.listCustomerSummaries({ ...SAYFA, search: '0000050' })).toHaveLength(1);
    });

    it('aynı adlı müşterilerde sayfalar kesişmez', async () => {
      for (const t of ['51', '52', '53']) await repo.createCustomer({ name: 'Aynı Ad', phone: `0532 000 00 ${t}`, whatsappConsent: true });
      const s1 = (await repo.listCustomerSummaries({ limit: 2, offset: 0 })).map((r) => r.customer.id);
      const s2 = (await repo.listCustomerSummaries({ limit: 2, offset: 2 })).map((r) => r.customer.id);
      expect(new Set([...s1, ...s2]).size).toBe(3);
    });
  });

  describe('müşteri detayı', () => {
    it('iş emri ve ödeme zaman çizelgesinde; devredilen araç eski sahipte geçmiş olur', async () => {
      const v = await repo.createVehicle({
        plate: '42 ab 102',
        brand: 'Fiat',
        model: 'Egea',
        owner: { create: { name: 'Eski Sahip', phone: '0532 000 00 71', whatsappConsent: true } },
      });
      const wo = await repo.openWorkOrder({ vehicleId: v.id, complaint: 'x' });
      await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'İşçilik', qty: 1, unitPrice: 10000 });
      await repo.deliverWorkOrder(wo.id, { amount: 5000, method: 'kart' });
      const yeni = await repo.createCustomer({ name: 'Yeni Sahip', phone: '0532 000 00 72', whatsappConsent: true });
      await repo.changeOwner(v.id, { existingId: yeni.id });

      const d = (await repo.getCustomerDetail(wo.customerId))!;
      expect(d.customer.name).toBe('Eski Sahip');
      expect(d.balance).toBe(7000);
      expect(d.appStatus).toBe('yok');
      expect(d.vehicles).toEqual([expect.objectContaining({ current: false, vehicle: expect.objectContaining({ id: v.id }) })]);
      expect(d.workOrders.map((w) => w.workOrder.id)).toEqual([wo.id]);
      expect(d.ledger).toHaveLength(2);
      const odeme = d.timeline.find((o) => o.tur === 'odeme');
      expect(odeme).toMatchObject({ tutar: 5000, baslik: 'Ödeme alındı (Kart)' });
      expect(d.timeline.some((o) => o.tur === 'arac_devredildi')).toBe(true);
      expect(d.timeline.some((o) => o.tur === 'is_emri_acildi')).toBe(true);

      const d2 = (await repo.getCustomerDetail(yeni.id))!;
      expect(d2.vehicles).toEqual([expect.objectContaining({ current: true })]);
    });

    it('olmayan müşteri → null', async () => {
      expect(await repo.getCustomerDetail('00000000-0000-4000-8000-000000000000')).toBeNull();
    });
  });
}
