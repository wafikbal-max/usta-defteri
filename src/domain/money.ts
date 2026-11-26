import type { Kurus, WorkOrderItem } from './types';

type PricedItem = Pick<WorkOrderItem, 'qty' | 'unitPrice' | 'vatRate'>;

/** Kalemin KDV hariç tutarı. Adet 1,5 gibi küsuratlı olabilir (yağ litresi), sonucu kuruşa yuvarlarız. */
export function lineNet(item: PricedItem): Kurus {
  return Math.round(item.qty * item.unitPrice);
}

/** Kalemin KDV tutarı */
export function lineVat(item: PricedItem): Kurus {
  return Math.round((lineNet(item) * item.vatRate) / 100);
}

export interface Totals {
  net: Kurus; // KDV hariç toplam
  vat: Kurus; // KDV toplamı
  gross: Kurus; // genel toplam (KDV dahil)
}

/**
 * Kalem listesinin toplamları. KDV her satırda ayrı yuvarlanır,
 * böylece fişte satır satır görünen KDV'lerin toplamı genel KDV'ye eşit olur.
 */
export function totals(items: PricedItem[]): Totals {
  let net = 0;
  let vat = 0;
  for (const it of items) {
    net += lineNet(it);
    vat += lineVat(it);
  }
  return { net, vat, gross: net + vat };
}

/** Sadece onaylı kalemlerin toplamı (müşteriye yansıyan tutar) */
export function approvedTotals(items: WorkOrderItem[]): Totals {
  return totals(items.filter((i) => i.approved));
}
