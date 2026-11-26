import { describe, expect, it } from 'vitest';
import { averageCollectionDays, customerBalance } from '../src/domain/ledger';
import type { LedgerKind } from '../src/domain/types';

/** Kısa yazım: e('borc', 1000, '2026-01-01') */
const e = (kind: LedgerKind, amount: number, day: string) => ({ kind, amount, date: `${day}T10:00:00.000Z` });

describe('customerBalance', () => {
  it('borçlardan ödemeleri çıkarır', () => {
    expect(
      customerBalance([e('borc', 100000, '2026-01-01'), e('odeme', 40000, '2026-01-05'), e('borc', 5000, '2026-01-06')]),
    ).toBe(65000);
  });
  it('hareket yoksa sıfır', () => {
    expect(customerBalance([])).toBe(0);
  });
  it('fazla ödemede negatif (avans) döner', () => {
    expect(customerBalance([e('borc', 1000, '2026-01-01'), e('odeme', 1500, '2026-01-02')])).toBe(-500);
  });
});

describe('averageCollectionDays', () => {
  it('hiç hareket yoksa null', () => {
    expect(averageCollectionDays([])).toBeNull();
  });

  it('hiç ödeme yoksa null', () => {
    expect(averageCollectionDays([e('borc', 1000, '2026-01-01'), e('borc', 2000, '2026-02-01')])).toBeNull();
  });

  it('tek borç tek ödemeyle kapanınca gün farkını verir', () => {
    expect(averageCollectionDays([e('borc', 1000, '2026-01-01'), e('odeme', 1000, '2026-01-11')])).toBe(10);
  });

  it('aynı gün ödenen borç 0 gün', () => {
    expect(averageCollectionDays([e('borc', 1000, '2026-03-01'), e('odeme', 1000, '2026-03-01')])).toBe(0);
  });

  it('kısmi ödemede borç, kapatan son ödemenin tarihine göre sayılır', () => {
    // 1000'lik borç: 6 Ocak'ta 400, 21 Ocak'ta 600 → 1 Ocak'tan 21 Ocak'a 20 gün
    expect(
      averageCollectionDays([e('borc', 1000, '2026-01-01'), e('odeme', 400, '2026-01-06'), e('odeme', 600, '2026-01-21')]),
    ).toBe(20);
  });

  it('kısmen ödenmiş borç hesaba girmez', () => {
    // İlk borç 10 günde kapandı, ikinci borç yarım kaldı → sadece ilki sayılır
    expect(
      averageCollectionDays([e('borc', 1000, '2026-01-01'), e('borc', 3000, '2026-01-02'), e('odeme', 2000, '2026-01-11')]),
    ).toBe(10);
  });

  it('kısmen ödenmiş tek borçta null', () => {
    expect(averageCollectionDays([e('borc', 1000, '2026-01-01'), e('odeme', 999, '2026-01-11')])).toBeNull();
  });

  it('FIFO: ödeme önce en eski borcu kapatır (giriş sırası karışık olsa da)', () => {
    // 10 Oca ve 1 Oca borçları, 15 Oca 1000 ödeme → 1 Oca borcu kapanır (14 gün)
    expect(
      averageCollectionDays([e('borc', 1000, '2026-01-10'), e('borc', 1000, '2026-01-01'), e('odeme', 1000, '2026-01-15')]),
    ).toBe(14);
  });

  it('tutara göre ağırlıklı ortalama alır', () => {
    // 3000'lik borç 30 günde, 1000'lik borç 10 günde → (3000×30 + 1000×10) / 4000 = 25
    expect(
      averageCollectionDays([
        e('borc', 3000, '2026-01-01'),
        e('odeme', 3000, '2026-01-31'),
        e('borc', 1000, '2026-02-01'),
        e('odeme', 1000, '2026-02-11'),
      ]),
    ).toBe(25);
  });

  it('tek ödeme birden çok borcu kapatabilir', () => {
    // 1 Oca ve 11 Oca borçları, 21 Oca toplu ödeme → 20 ve 10 gün, eşit ağırlık → 15
    expect(
      averageCollectionDays([e('borc', 1000, '2026-01-01'), e('borc', 1000, '2026-01-11'), e('odeme', 2000, '2026-01-21')]),
    ).toBe(15);
  });

  it('fazla ödeme: artan para sonraki borcu peşin kapatır (0 gün)', () => {
    // 1000 borç 10 günde 1500 ödendi → 500 avans. Sonra 500 borç → avansla anında kapanır.
    // (1000×10 + 500×0) / 1500 = 6,67
    const r = averageCollectionDays([
      e('borc', 1000, '2026-01-01'),
      e('odeme', 1500, '2026-01-11'),
      e('borc', 500, '2026-02-01'),
    ]);
    expect(r).toBeCloseTo(6.667, 2);
  });

  it('fazla ödeme tek borçta: borç yine ödeme gününde kapanmış sayılır', () => {
    expect(averageCollectionDays([e('borc', 1000, '2026-01-01'), e('odeme', 5000, '2026-01-04')])).toBe(3);
  });

  it('avans yetmezse kalan borç sonraki ödemeyle kapanır', () => {
    // 500 avans var, 1000 borç gelir → 500 kalır, 10 gün sonra 500 ödenince kapanır (10 gün)
    expect(
      averageCollectionDays([e('odeme', 500, '2026-01-01'), e('borc', 1000, '2026-01-05'), e('odeme', 500, '2026-01-15')]),
    ).toBe(10);
  });

  it('borçtan önce yapılan ödeme (avans) borcu 0 günde kapatır', () => {
    expect(averageCollectionDays([e('odeme', 1000, '2026-01-01'), e('borc', 1000, '2026-01-05')])).toBe(0);
  });
});
