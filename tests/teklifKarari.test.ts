import { describe, expect, it } from 'vitest';
import { sonTeklifKarari } from '../src/domain/workOrder';
import type { Quote } from '../src/domain/types';

const teklif = (p: Partial<Quote>): Quote =>
  ({
    id: 'q',
    shopId: 's',
    workOrderId: 'w',
    itemIds: ['k1'],
    status: 'bekliyor',
    sentAt: '2026-12-06T12:00:00.000Z',
    decidedAt: null,
    decidedVia: null,
    createdAt: '2026-12-06T12:00:00.000Z',
    updatedAt: '2026-12-06T12:00:00.000Z',
    ...p,
  }) as Quote;

describe('sonTeklifKarari', () => {
  it('müşteri bağlantıdan onayladıysa kararı verir', () => {
    const q = teklif({ status: 'onaylandi', decidedAt: '2026-12-06T12:13:00.000Z', decidedVia: 'musteri_link' });
    expect(sonTeklifKarari('serviste', [q])).toEqual({
      karar: 'onaylandi',
      tarih: '2026-12-06T12:13:00.000Z',
      yol: 'musteri_link',
    });
  });

  it('birden çok teklifte en son karar verilen seçilir (sıradan bağımsız)', () => {
    const eski = teklif({ id: 'a', status: 'reddedildi', decidedAt: '2026-12-06T10:00:00.000Z', decidedVia: 'usta' });
    const yeni = teklif({ id: 'b', status: 'onaylandi', decidedAt: '2026-12-06T11:00:00.000Z', decidedVia: 'musteri_link' });
    expect(sonTeklifKarari('hazir', [eski, yeni])?.karar).toBe('onaylandi');
    expect(sonTeklifKarari('hazir', [yeni, eski])?.karar).toBe('onaylandi');
  });

  it('bekleyen teklif varken gösterilmez (onay bekleniyor kutusu var)', () => {
    const eski = teklif({ id: 'a', status: 'onaylandi', decidedAt: '2026-12-06T10:00:00.000Z', decidedVia: 'usta' });
    const bekleyen = teklif({ id: 'b' });
    expect(sonTeklifKarari('onay_bekliyor', [bekleyen, eski])).toBeNull();
  });

  it('teslim edilmiş iş emrinde ve teklifsiz iş emrinde gösterilmez', () => {
    const q = teklif({ status: 'onaylandi', decidedAt: '2026-12-06T12:13:00.000Z', decidedVia: 'usta' });
    expect(sonTeklifKarari('teslim', [q])).toBeNull();
    expect(sonTeklifKarari('serviste', [])).toBeNull();
  });

  it('karar yolu boşsa usta sayılır', () => {
    const q = teklif({ status: 'reddedildi', decidedAt: '2026-12-06T12:13:00.000Z', decidedVia: null });
    expect(sonTeklifKarari('serviste', [q])?.yol).toBe('usta');
  });
});
