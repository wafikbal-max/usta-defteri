/**
 * 3. aşama: token, müşteri görünümü, bağlantıdan teklif kararı, durum geçmişi, fiş toplamları.
 */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDexieRepo } from '../src/data/dexie/dexieRepo';
import type { Repo } from '../src/data/types';
import { buildTimeline, generateToken } from '../src/domain/tracking';

let repo: Repo;
let n = 0;
beforeEach(() => {
  repo = createDexieRepo(`stage3-${++n}`);
});
afterEach(() => {
  vi.useRealTimers();
});

/** Onay bekleyen teklifi olan bir iş emri */
async function setupQuote() {
  const vehicle = await repo.createVehicle({
    plate: '34 ABC 123',
    brand: 'Fiat',
    model: 'Egea',
    owner: { create: { name: 'Çağrı Şükrü Işık Öztürk', phone: '05320000001', whatsappConsent: true } },
  });
  const wo = await repo.openWorkOrder({ vehicleId: vehicle.id, complaint: 'Debriyaj kaçırıyor' });
  const stock = await repo.saveStockItem({ name: 'Debriyaj seti', brand: 'LuK', unit: 'takim', purchasePrice: 480000, salePrice: 650000, minQty: 1 });
  await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'Arıza tespiti', qty: 1, unitPrice: 50000 });
  const part = await repo.addItem({
    workOrderId: wo.id, type: 'parca', source: 'stok', stockItemId: stock.id, description: 'Debriyaj seti', qty: 1, unitPrice: 650000,
  });
  const labor = await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'Debriyaj işçiliği', qty: 1, unitPrice: 300000 });
  const quote = await repo.createQuote(wo.id, [part.id, labor.id]);
  const token = await repo.getOrCreateTrackingLink(wo.id);
  return { vehicle, wo, quote, token };
}

describe('token', () => {
  it('43 karakter base64url', () => {
    const t = generateToken();
    expect(t).toHaveLength(43);
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  it('art arda üretilen 1000 token birbirinden farklı', () => {
    const set = new Set(Array.from({ length: 1000 }, generateToken));
    expect(set.size).toBe(1000);
  });
});

describe('takip bağlantısı', () => {
  it('aynı iş emri için aynı token döner; iptal edilince yenisi üretilir', async () => {
    const { wo, token } = await setupQuote();
    expect(await repo.getOrCreateTrackingLink(wo.id)).toBe(token);
    await repo.revokeTrackingLink(wo.id);
    expect(await repo.getPublicWorkOrderView(token)).toBeNull();
    const next = await repo.getOrCreateTrackingLink(wo.id);
    expect(next).not.toBe(token);
    expect(await repo.getPublicWorkOrderView(next)).not.toBeNull();
  });

  it('bilinmeyen token null', async () => {
    await setupQuote();
    expect(await repo.getPublicWorkOrderView(generateToken())).toBeNull();
    expect(await repo.getPublicWorkOrderView('')).toBeNull();
  });

  it('teslimden 30 gün sonra süresi dolar; teslim edilmemişse dolmaz', async () => {
    const { wo, quote, token } = await setupQuote();
    await repo.decideQuote(quote.id, 'onaylandi', 'usta');

    // Teslim edilmeden 1 yıl geçse de geçerli
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.now() + 365 * 86400000));
    expect(await repo.getPublicWorkOrderView(token)).not.toBeNull();
    vi.useRealTimers();

    await repo.setWorkOrderStatus(wo.id, 'teslim');
    expect(await repo.getPublicWorkOrderView(token)).not.toBeNull();

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.now() + 29 * 86400000));
    expect(await repo.getPublicWorkOrderView(token)).not.toBeNull();
    vi.setSystemTime(new Date(Date.now() + 2 * 86400000)); // toplam 31 gün
    expect(await repo.getPublicWorkOrderView(token)).toBeNull();
  });
});

describe('müşteriye gösterilen görünüm', () => {
  it('sadece izin verilen alanlar var; alış fiyatı, kâr, stok, kasa, parçacı yok', async () => {
    const { token } = await setupQuote();
    const view = (await repo.getPublicWorkOrderView(token))!;

    expect(Object.keys(view).sort()).toEqual(
      ['items', 'lastDecision', 'pendingQuote', 'receipt', 'shop', 'status', 'timeline', 'totals', 'vehicle', 'workOrderNo'].sort(),
    );
    expect(Object.keys(view.shop).sort()).toEqual(['name', 'phone']);
    expect(Object.keys(view.vehicle).sort()).toEqual(['brand', 'model', 'plate']);
    expect(Object.keys(view.totals).sort()).toEqual(['gross', 'paid', 'remaining']);
    expect(Object.keys(view.items[0]).sort()).toEqual(['description', 'qty', 'total']);
    expect(Object.keys(view.pendingQuote!).sort()).toEqual(['consentText', 'id', 'items', 'sentAt', 'total']);
    expect(Object.keys(view.receipt).sort()).toEqual(
      ['approval', 'complaint', 'customer', 'date', 'lines', 'no', 'shop', 'status', 'totals', 'vehicle'].sort(),
    );
    expect(Object.keys(view.receipt.lines[0]).sort()).toEqual(['description', 'qty', 'total', 'type', 'unitPrice', 'vatRate']);

    // Derinlemesine tara: hiçbir seviyede yasak alan adı olmasın
    const forbidden = /purchase|cost|profit|stock|cash|supplier|ledger|customerId|shopId|token|approved$/i;
    const walk = (o: unknown, path = ''): string[] =>
      o && typeof o === 'object'
        ? Object.entries(o).flatMap(([k, v]) => [...(forbidden.test(k) ? [`${path}.${k}`] : []), ...walk(v, `${path}.${k}`)])
        : [];
    expect(walk(view)).toEqual([]);
  });

  it('bekleyen teklif kalemleri ve toplamı; onaylı kalemler ayrı', async () => {
    const { token } = await setupQuote();
    const view = (await repo.getPublicWorkOrderView(token))!;
    expect(view.status).toBe('onay_bekliyor');
    expect(view.items.map((i) => i.description)).toEqual(['Arıza tespiti']);
    expect(view.pendingQuote!.items.map((i) => i.description)).toEqual(['Debriyaj seti', 'Debriyaj işçiliği']);
    expect(view.pendingQuote!.total).toBe((650000 + 300000) * 1.2);
    expect(view.pendingQuote!.consentText).toContain('Yukarıdaki işlemleri ve 11.400 ₺ toplam tutarı onaylıyorum.');
    expect(view.timeline.find((s) => s.status === 'onay_bekliyor')!.state).toBe('current');
  });
});

describe('bağlantıdan teklif kararı', () => {
  it('ApprovalRecord oluşur (müşteri bağlantısı), kalemler işe işlenir, ikinci karar reddedilir', async () => {
    const { wo, quote, token } = await setupQuote();
    const record = await repo.decideQuoteViaLink(token, quote.id, 'onaylandi', { userAgent: 'TestTarayıcı/1.0' });
    expect(record.decidedVia).toBe('musteri_link');
    expect(record.decision).toBe('onaylandi');
    expect(record.userAgent).toBe('TestTarayıcı/1.0');
    expect(record.consentText).toContain('İş emri ' + wo.no);
    expect(record.consentText).toContain('Debriyaj seti');

    const d = (await repo.getWorkOrderDetail(wo.id))!;
    expect(d.workOrder.status).toBe('serviste');
    expect(d.totals.net).toBe(50000 + 650000 + 300000);
    expect(d.quotes[0].decidedVia).toBe('musteri_link');
    expect(d.approvals).toHaveLength(1);

    await expect(repo.decideQuoteViaLink(token, quote.id, 'reddedildi')).rejects.toThrow('zaten karar');
    expect((await repo.getWorkOrderDetail(wo.id))!.approvals).toHaveLength(1);

    const view = (await repo.getPublicWorkOrderView(token))!;
    expect(view.pendingQuote).toBeNull();
    expect(view.lastDecision).toMatchObject({ decision: 'onaylandi', via: 'musteri_link' });
  });

  it('iptal edilmiş bağlantıyla karar verilemez', async () => {
    const { wo, quote, token } = await setupQuote();
    await repo.revokeTrackingLink(wo.id);
    await expect(repo.decideQuoteViaLink(token, quote.id, 'onaylandi')).rejects.toThrow('geçersiz');
  });

  it('başka iş emrinin teklifine karar verilemez', async () => {
    const a = await setupQuote();
    const other = await repo.createVehicle({
      plate: '06 XY 99', brand: 'Renault', model: 'Clio',
      owner: { create: { name: 'Başka', phone: '05320000002', whatsappConsent: false } },
    });
    const wo2 = await repo.openWorkOrder({ vehicleId: other.id, complaint: '' });
    const token2 = await repo.getOrCreateTrackingLink(wo2.id);
    await expect(repo.decideQuoteViaLink(token2, a.quote.id, 'onaylandi')).rejects.toThrow('bulunamadı');
  });

  it('usta kararı da onay kaydı yazar (decidedVia = usta)', async () => {
    const { wo, quote } = await setupQuote();
    await repo.decideQuote(quote.id, 'reddedildi', 'usta', { userAgent: 'UstaTel' });
    const d = (await repo.getWorkOrderDetail(wo.id))!;
    expect(d.approvals[0]).toMatchObject({ decidedVia: 'usta', decision: 'reddedildi', userAgent: 'UstaTel' });
  });
});

describe('durum geçmişi', () => {
  it('her durum değişikliği kaydedilir ve çizelgeye yansır', async () => {
    const { wo, quote, token } = await setupQuote();
    await repo.decideQuote(quote.id, 'onaylandi', 'usta');
    await repo.setWorkOrderStatus(wo.id, 'hazir');
    await repo.setWorkOrderStatus(wo.id, 'teslim');
    const view = (await repo.getPublicWorkOrderView(token))!;
    expect(view.timeline.map((s) => [s.status, s.state, !!s.at])).toEqual([
      ['kabul', 'done', true],
      ['serviste', 'done', true],
      ['onay_bekliyor', 'done', true],
      ['hazir', 'done', true],
      ['teslim', 'current', true],
    ]);
  });

  it('onaydan sonra iş serviste iken onay adımı "Onayınız alındı" olarak tamamlanmış görünür', async () => {
    const { quote, token } = await setupQuote();
    await repo.decideQuoteViaLink(token, quote.id, 'onaylandi');
    const view = (await repo.getPublicWorkOrderView(token))!;
    const onay = view.timeline.find((s) => s.status === 'onay_bekliyor')!;
    expect(view.status).toBe('serviste');
    expect(onay).toMatchObject({ state: 'done', label: 'Onayınız alındı' });
    expect(onay.at).toBe(view.lastDecision!.decidedAt);
    expect(view.timeline.find((s) => s.status === 'serviste')!.state).toBe('current');
  });

  it('çizelge: ileriki adımların tarihi yok, geri dönülünce son geçiş saati görünür', () => {
    const t = buildTimeline(
      [
        { status: 'kabul', changedAt: '2026-11-01T09:00:00Z' },
        { status: 'serviste', changedAt: '2026-11-01T10:00:00Z' },
        { status: 'hazir', changedAt: '2026-11-01T12:00:00Z' },
        { status: 'serviste', changedAt: '2026-11-01T13:00:00Z' },
      ],
      'serviste',
    );
    expect(t[1]).toMatchObject({ state: 'current', at: '2026-11-01T13:00:00Z' });
    expect(t[3]).toMatchObject({ state: 'todo', at: null });
  });
});

describe('servis fişi', () => {
  it('fiş toplamları iş emri toplamlarıyla birebir aynı (örnek verilerdeki bütün iş emirleri)', async () => {
    await repo.loadSeed();
    const orders = [...(await repo.listOpenWorkOrders())];
    const vehicles = await repo.listVehicles();
    const ids = new Set(orders.map((o) => o.workOrder.id));
    for (const v of vehicles) for (const w of (await repo.getVehicleDetail(v.vehicle.id))!.workOrders) ids.add(w.workOrder.id);
    expect(ids.size).toBe(10);

    for (const id of ids) {
      const d = (await repo.getWorkOrderDetail(id))!;
      const r = (await repo.getReceipt(id))!;
      expect(r.totals.net).toBe(d.totals.net);
      expect(r.totals.vat).toBe(d.totals.vat);
      expect(r.totals.gross).toBe(d.totals.gross);
      expect(r.totals.paid).toBe(d.paidForWorkOrder);
      expect(r.lines.reduce((s, l) => s + l.total, 0)).toBe(d.totals.net);
      expect(r.lines).toHaveLength(d.items.filter((i) => i.approved).length);
    }
  });

  it('onaylı teklif fişte onay satırı olarak görünür', async () => {
    const { wo, quote, token } = await setupQuote();
    expect((await repo.getReceipt(wo.id))!.approval).toBeNull();
    await repo.decideQuoteViaLink(token, quote.id, 'onaylandi');
    expect((await repo.getReceipt(wo.id))!.approval).toMatchObject({ via: 'musteri_link' });
  });
});
