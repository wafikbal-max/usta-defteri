/**
 * Kasa ve gün sonu kuralları (saf fonksiyonlar).
 */
import { dayKey } from '../lib/date';
import type { CashEntry, DayClose, Kurus, PaymentMethod } from './types';

type Entry = Pick<CashEntry, 'direction' | 'amount' | 'method' | 'date'>;

const signed = (e: Entry) => (e.direction === 'giris' ? e.amount : -e.amount);

export interface DaySummary {
  income: Kurus; // toplam giriş
  expense: Kurus; // toplam çıkış
  net: Kurus;
  /** Yönteme göre net (giriş − çıkış) */
  byMethod: Record<PaymentMethod, { income: Kurus; expense: Kurus }>;
}

/** Bir günün kasa özeti */
export function summarizeDay(entries: Entry[], key: string): DaySummary {
  return summarizeEntries(entries.filter((e) => dayKey(e.date) === key));
}

/** Verilen hareketlerin özeti (gün süzmez: hareketler zaten o günündür, ör. sunucunun İstanbul gününe göre seçtikleri) */
export function summarizeEntries(entries: Pick<CashEntry, 'direction' | 'amount' | 'method'>[]): DaySummary {
  const byMethod: DaySummary['byMethod'] = {
    nakit: { income: 0, expense: 0 },
    kart: { income: 0, expense: 0 },
    havale: { income: 0, expense: 0 },
  };
  let income = 0;
  let expense = 0;
  for (const e of entries) {
    if (e.direction === 'giris') {
      income += e.amount;
      byMethod[e.method].income += e.amount;
    } else {
      expense += e.amount;
      byMethod[e.method].expense += e.amount;
    }
  }
  return { income, expense, net: income - expense, byMethod };
}

/**
 * Seçilen günün sonunda kasada olması gereken NAKİT.
 *
 *  - Seçilen günden önce kapatılmış bir gün varsa, en sonuncusu başlangıçtır:
 *      sayılan nakit + (o kapanıştan sonraki günden seçilen günün sonuna kadar nakit hareketler)
 *    Usta bir günü kapatmayı unutsa da o günün hareketleri kaybolmaz.
 *  - Hiç kapanış yoksa: 0 + sadece seçilen günün nakit hareketleri.
 */
export function expectedCash(entries: Entry[], closes: Pick<DayClose, 'date' | 'countedCash'>[], key: string): Kurus {
  const previous = closes
    .filter((c) => c.date < key)
    .sort((a, b) => (a.date < b.date ? 1 : -1))[0];

  let total = previous ? previous.countedCash : 0;
  for (const e of entries) {
    if (e.method !== 'nakit') continue;
    const k = dayKey(e.date);
    const inRange = previous ? k > previous.date && k <= key : k === key;
    if (inRange) total += signed(e);
  }
  return total;
}
