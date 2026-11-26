import type { Kurus, LedgerEntry } from './types';

type Entry = Pick<LedgerEntry, 'kind' | 'amount' | 'date'>;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Müşteri bakiyesi = borçlar toplamı − ödemeler toplamı.
 * Pozitif: müşteri bize borçlu. Negatif: müşterinin bizde alacağı (avans) var.
 * Verilen listenin tek müşteriye ait olduğu varsayılır.
 */
export function customerBalance(entries: Pick<LedgerEntry, 'kind' | 'amount'>[]): Kurus {
  let sum = 0;
  for (const e of entries) sum += e.kind === 'borc' ? e.amount : -e.amount;
  return sum;
}

/** İki tarih arasındaki gün farkı (takvim günü, negatif olmaz) */
function daysBetween(fromISO: string, toISO: string): number {
  const diff = new Date(toISO).getTime() - new Date(fromISO).getTime();
  return Math.max(0, Math.round(diff / DAY_MS));
}

/**
 * Ortalama tahsilat süresi (gün).
 *
 * Yöntem (FIFO):
 *  1. Hareketler tarih sırasıyla gezilir (aynı anda olanlarda borç önce).
 *  2. Her ödeme en eski açık borçtan başlayarak borçları kapatır.
 *  3. Bir borç tamamen kapandığında "borç tarihi → kapatan ödemenin tarihi"
 *     gün farkı kaydedilir, ağırlığı borcun tutarıdır.
 *  4. Fazla ödeme "avans" olarak bekler; sonradan gelen borç bu avansla
 *     kapanırsa süresi 0 gündür (müşteri peşin ödemiş sayılır).
 *  5. Kısmen ödenmiş ya da hiç ödenmemiş borçlar hesaba girmez.
 *
 * Sonuç: tutara göre ağırlıklı ortalama. Hiç kapanmış borç yoksa null.
 */
export function averageCollectionDays(entries: Entry[]): number | null {
  const sorted = [...entries].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.kind === b.kind) return 0;
    return a.kind === 'borc' ? -1 : 1;
  });

  // Açık borç kuyruğu: en eski başta
  const open: { date: string; amount: Kurus; remaining: Kurus }[] = [];
  let credit: Kurus = 0; // borçlardan artan ödeme
  let weightedDays = 0;
  let weight = 0;

  const close = (debt: { date: string; amount: Kurus }, paidAt: string) => {
    weightedDays += daysBetween(debt.date, paidAt) * debt.amount;
    weight += debt.amount;
  };

  for (const e of sorted) {
    if (e.amount <= 0) continue;
    if (e.kind === 'borc') {
      const debt = { date: e.date, amount: e.amount, remaining: e.amount };
      if (credit > 0) {
        const used = Math.min(credit, debt.remaining);
        credit -= used;
        debt.remaining -= used;
      }
      if (debt.remaining === 0) close(debt, e.date);
      else open.push(debt);
    } else {
      let pay = e.amount;
      while (pay > 0 && open.length > 0) {
        const debt = open[0];
        const used = Math.min(pay, debt.remaining);
        debt.remaining -= used;
        pay -= used;
        if (debt.remaining === 0) {
          close(debt, e.date);
          open.shift();
        }
      }
      credit += pay;
    }
  }

  return weight === 0 ? null : weightedDays / weight;
}
