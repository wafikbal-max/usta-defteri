import { describe, expect, it } from 'vitest';
import { zamanCizelgesiKur, type ZamanHam } from '../src/domain/zamanCizelgesi';

const bos: ZamanHam = { workOrders: [], statusHistory: [], approvals: [], ledger: [], messages: [], ownerships: [], invites: [], requests: [], requestAnswers: [], appointments: [] };
const t = (s: string) => `2026-11-${s}T10:00:00.000Z`;
const wo = { id: 'w1', no: '2026-0001', createdAt: t('01'), vehicleId: 'v1' } as never;
const log = (status: string, changedAt: string) => ({ id: status, workOrderId: 'w1', status, changedAt }) as never;
const cari = (kind: 'borc' | 'odeme', date: string, amount: number) =>
  ({ id: kind + date, customerId: 'c', workOrderId: 'w1', kind, amount, date, method: kind === 'odeme' ? 'nakit' : undefined }) as never;

describe('zamanCizelgesiKur', () => {
  it('açılış, durum, teslim, borç ve ödeme yeniden eskiye; kabul satırı çift görünmez', () => {
    const r = zamanCizelgesiKur({
      ...bos,
      workOrders: [wo],
      statusHistory: [log('kabul', t('01')), log('serviste', t('02')), log('teslim', t('03'))],
      ledger: [cari('borc', t('03'), 12000), cari('odeme', t('04'), 5000)],
    });
    expect(r.map((o) => o.tur)).toEqual(['odeme', 'durum', 'borc', 'durum', 'is_emri_acildi']);
    expect(r[0]).toMatchObject({ baslik: 'Ödeme alındı (Nakit)', tutar: 5000, workOrderId: 'w1' });
    expect(r.at(-1)).toMatchObject({ baslik: 'İş emri açıldı — 2026-0001', workOrderId: 'w1' });
  });

  it('aynı anda borç ve ödemede borç önce gelir (sabit sıra)', () => {
    const r = zamanCizelgesiKur({ ...bos, ledger: [cari('odeme', t('05'), 1), cari('borc', t('05'), 2)] });
    expect(r.map((o) => o.tur)).toEqual(['borc', 'odeme']);
  });

  it('devredilen araç dönemi hem eklendi hem devredildi olayı üretir', () => {
    const r = zamanCizelgesiKur({ ...bos, ownerships: [{ vehicleId: 'v1', plate: '42ABC123', from: t('01'), to: t('09') }] });
    expect(r.map((o) => [o.tur, o.baslik])).toEqual([
      ['arac_devredildi', 'Araç devredildi — 42ABC123'],
      ['arac_eklendi', 'Araç eklendi — 42ABC123'],
    ]);
  });

  it('kullanılmış davet hem gönderildi hem katıldı üretir', () => {
    const r = zamanCizelgesiKur({ ...bos, invites: [{ createdAt: t('01'), usedAt: t('02') }, { createdAt: t('03'), usedAt: null }] });
    expect(r.map((o) => o.tur)).toEqual(['davet', 'uygulamaya_katildi', 'davet']);
  });

  it('teklif kararı ve WhatsApp mesajı', () => {
    const r = zamanCizelgesiKur({
      ...bos,
      approvals: [{ id: 'a', workOrderId: 'w1', decision: 'reddedildi', decidedAt: t('06') } as never],
      messages: [{ id: 'm', workOrderId: 'w1', templateKey: 'hazir', text: 'Aracınız hazır, teslim alabilirsiniz.', createdAt: t('07') } as never],
    });
    expect(r.map((o) => [o.tur, o.baslik])).toEqual([
      ['mesaj', 'WhatsApp mesajı gönderildi'],
      ['teklif_karari', 'Teklif reddedildi'],
    ]);
    expect(r[0].ayrinti).toBe('Aracınız hazır, teslim alabilirsiniz.');
  });

  it('talep, cevap, kabul ve randevu olayları; aynı anda olanlarda talep önce', () => {
    const r = zamanCizelgesiKur({
      ...bos,
      requests: [{ id: 'r1', createdAt: t('10'), tur: 'ariza', aciklama: 'Frenden ses', durum: 'randevu_alindi', kaynak: 'dukkan' }],
      requestAnswers: [{ requestId: 'r1', createdAt: t('11'), tur: 'net', ozet: '4.500 ₺ (KDV dahil)', acceptedAt: t('12') }],
      appointments: [{ id: 'a1', createdAt: t('10'), gun: '2026-11-20', aralik: 'sabah', durum: 'onaylandi' }],
    });
    expect(r.map((o) => [o.tur, o.baslik])).toEqual([
      ['cevap_kabul', 'Müşteri fiyatı kabul etti'],
      ['talep_cevabi', 'Dükkân cevap verdi — 4.500 ₺ (KDV dahil)'],
      ['talep', 'Talep açıldı (telefonla)'],
      ['randevu', 'Randevu: 20 Kasım Cuma sabah — Onaylandı'],
    ]);
    expect(r[2].ayrinti).toBe('Frenden ses');
  });
});
