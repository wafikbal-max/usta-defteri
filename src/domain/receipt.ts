/**
 * Servis fişi verisi (saf fonksiyon).
 *
 * Fişin hem ekrandaki önizlemesi hem PDF'i hem de müşteri takip sayfası
 * SADECE bu tipi kullanır. Tipte alış fiyatı, maliyet, kâr, stok ya da
 * parçacı alanı hiç yok; yani iç bilgilerin fişe sızması tip düzeyinde
 * imkânsız.
 */
import { approvedTotals, lineNet } from './money';
import type {
  Customer,
  ISODate,
  Kurus,
  LedgerEntry,
  Quote,
  QuoteDecider,
  Shop,
  Vehicle,
  WorkOrder,
  WorkOrderItem,
  WorkOrderStatus,
} from './types';

export interface ReceiptLine {
  type: 'Parça' | 'İşçilik';
  description: string;
  qty: number;
  unitPrice: Kurus; // KDV hariç
  vatRate: number;
  total: Kurus; // KDV hariç satır tutarı
}

export interface Receipt {
  shop: { name: string; address: string; phone: string; taxOffice: string; taxNo: string };
  /** Fiş no = iş emri no */
  no: string;
  /** Teslim edildiyse teslim tarihi, değilse iş emrinin açılış tarihi */
  date: ISODate;
  status: WorkOrderStatus;
  customer: { name: string; phone: string };
  vehicle: { plate: string; brand: string; model: string; year?: number; km?: number };
  complaint: string;
  lines: ReceiptLine[];
  totals: { net: Kurus; vat: Kurus; gross: Kurus; paid: Kurus; remaining: Kurus };
  /** En son onaylanan teklif */
  approval: { decidedAt: ISODate; via: QuoteDecider } | null;
}

export function buildReceipt(input: {
  shop: Shop;
  workOrder: WorkOrder;
  vehicle: Vehicle;
  customer: Customer;
  items: WorkOrderItem[];
  quotes: Quote[];
  /** Bu iş emrine bağlı cari hareketler */
  ledger: LedgerEntry[];
}): Receipt {
  const { shop, workOrder: wo, vehicle, customer } = input;
  // Fişe sadece onaylı kalemler girer (bekleyen/reddedilen teklif kalemleri girmez)
  const approved = [...input.items].filter((i) => i.approved).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const t = approvedTotals(approved);
  const paid = input.ledger.filter((l) => l.kind === 'odeme').reduce((s, l) => s + l.amount, 0);
  const debt = input.ledger.find((l) => l.kind === 'borc');
  const lastApproved = input.quotes
    .filter((q) => q.status === 'onaylandi' && q.decidedAt)
    .sort((a, b) => b.decidedAt!.localeCompare(a.decidedAt!))[0];

  return {
    shop: { name: shop.name, address: shop.address, phone: shop.phone, taxOffice: shop.taxOffice, taxNo: shop.taxNo },
    no: wo.no,
    date: wo.deliveredAt ?? wo.createdAt,
    status: wo.status,
    customer: { name: customer.name, phone: customer.phone },
    vehicle: { plate: vehicle.plate, brand: vehicle.brand, model: vehicle.model, year: vehicle.year, km: wo.km ?? vehicle.km },
    complaint: wo.complaint,
    lines: approved.map((i) => ({
      type: i.type === 'parca' ? 'Parça' : 'İşçilik',
      description: i.description,
      qty: i.qty,
      unitPrice: i.unitPrice,
      vatRate: i.vatRate,
      total: lineNet(i),
    })),
    totals: {
      net: t.net,
      vat: t.vat,
      gross: t.gross,
      paid,
      // Teslim edildiyse yazılan borçtan, edilmediyse güncel toplamdan kalan
      remaining: Math.max(0, (debt?.amount ?? t.gross) - paid),
    },
    approval: lastApproved ? { decidedAt: lastApproved.decidedAt!, via: lastApproved.decidedVia ?? 'usta' } : null,
  };
}

/** "servis-fisi-2026-0001-34ABC123.pdf" */
export function receiptFileName(r: Pick<Receipt, 'no' | 'vehicle'>): string {
  return `servis-fisi-${r.no}-${r.vehicle.plate}.pdf`;
}

export const APPROVAL_VIA_TEXT: Record<QuoteDecider, string> = {
  musteri_link: 'müşteri bağlantısı üzerinden',
  usta: 'usta tarafından işaretlendi',
};
