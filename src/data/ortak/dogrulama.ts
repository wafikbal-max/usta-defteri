/**
 * İki repo'nun (Dexie ve Supabase) ortak kullandığı girdi doğrulamaları.
 * Metinler kullanıcıya aynen gösterilir; iki repo aynı hatada aynı metni verir.
 * Supabase'de sunucu aynı kuralları ayrıca denetler (ikinci kapı).
 */
import type { CevapGirdisi } from '../../domain/talep';
import type { PaymentMethod } from '../../domain/types';
import { UNIT_LABELS } from '../../domain/types';
import { normalizePhone } from '../../lib/phone';
import { RepoError, type VehiclePatch, type CustomerInput, type ItemPatch, type NewItemInput, type StockItemInput, type SupplierInput } from '../types';

/** Tutar doğrulaması: kuruş, tam sayı, sıfırdan büyük (`sifirOlur` ile sıfır da olur) */
export function tutariDogrula(tutar: number, ne = 'Tutar', sifirOlur = false): void {
  if (!Number.isInteger(tutar) || tutar < 0 || (!sifirOlur && tutar === 0)) {
    throw new RepoError(`${ne} ${sifirOlur ? 'hatalı' : 'sıfırdan büyük olmalı'}.`);
  }
}

/** Ödeme yöntemi: nakit, kart ya da havale (teslimdeki tahsilat ve cari ödeme) */
export function odemeYontemiDogrula(yontem: string): asserts yontem is PaymentMethod {
  if (!['nakit', 'kart', 'havale'].includes(yontem)) throw new RepoError('Ödeme yöntemi hatalı.');
}

/**
 * Kalem girdisi doğrulaması. Tam girdide (yeni kalem ya da kalemin birleştirilmiş hali)
 * bütün kurallar, kısmi düzeltmede yalnız verilen alanlar denetlenir:
 *  - açıklama boş olamaz, adet sıfırdan büyük, fiyat tam sayı kuruş, KDV 0–100
 *  - stoktan parçada stok kalemi seçilmeli
 *  - dışarıdan parçada alış fiyatı tam sayı kuruş; parası ödenecekse alış fiyatı,
 *    borçlanılacaksa parçacı zorunlu
 */
export function kalemGirdisiniDogrula(i: NewItemInput | ItemPatch): void {
  if (i.description !== undefined && !i.description.trim()) throw new RepoError('Açıklama yazın.');
  if (i.qty !== undefined && !(i.qty > 0)) throw new RepoError('Adet sıfırdan büyük olmalı.');
  if (i.unitPrice !== undefined && (!Number.isInteger(i.unitPrice) || i.unitPrice < 0)) throw new RepoError('Fiyat hatalı.');
  const vatRate = i.vatRate ?? 20;
  if (vatRate < 0 || vatRate > 100) throw new RepoError('KDV oranı hatalı.');

  if (i.type !== 'parca') return;
  const source = i.source ?? 'disaridan';
  if (source === 'stok') {
    if (!i.stockItemId) throw new RepoError('Stoktan bir parça seçin.');
    return;
  }
  if (i.purchasePrice !== undefined && (!Number.isInteger(i.purchasePrice) || i.purchasePrice < 0))
    throw new RepoError('Alış fiyatı hatalı.');
  const odeme = 'purchasePayment' in i ? i.purchasePayment : undefined;
  if (odeme) {
    if (i.purchasePrice === undefined) throw new RepoError('Alış fiyatını yazın.');
    if (odeme.mode === 'borc' && !i.supplierId) throw new RepoError('Borçlanmak için parçacı seçin.');
  }
}

/** Stok kartı girdisi: ad zorunlu, fiyatlar tam sayı kuruş, minimum miktar eksi olamaz, birim bilinen bir birim. Kırpılmış girdi döner. */
export function stokKartiniDogrula(input: StockItemInput): StockItemInput {
  const name = input.name.trim();
  if (!name) throw new RepoError('Parça adını yazın.');
  tutariDogrula(input.purchasePrice, 'Alış fiyatı', true);
  tutariDogrula(input.salePrice, 'Satış fiyatı', true);
  if (!(input.minQty >= 0)) throw new RepoError('Minimum miktar hatalı.');
  if (!(input.unit in UNIT_LABELS)) throw new RepoError('Birim hatalı.');
  return {
    ...input,
    name,
    brand: input.brand.trim(),
    partCode: input.partCode?.trim() || undefined,
  };
}

/** Parçacı girdisi: ad zorunlu, telefon boş ya da geçerli. Kırpılmış ve telefonu normalleştirilmiş girdi döner. */
export function parcaciyiDogrula(input: SupplierInput): SupplierInput {
  const name = input.name.trim();
  if (!name) throw new RepoError('Parçacı adını yazın.');
  let phone = '';
  if (input.phone.trim()) {
    const p = normalizePhone(input.phone);
    if (!p) throw new RepoError('Telefon numarası hatalı. Örnek: 0532 000 00 01');
    phone = p;
  }
  return { name, phone, note: input.note.trim() };
}

const TELEFON_HATASI = 'Telefon numarası eksik ya da hatalı. Örnek: 0532 000 00 01';
const METIN_ALANLARI = ['address', 'city', 'district', 'companyTitle', 'taxOffice', 'sourceNote', 'note'] as const;

/** "YYYY-MM-DD" gerçek bir takvim günü mü (2026-02-30 değil) */
export function takvimGunuMu(metin: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(metin)) return false;
  const [y, m, d] = metin.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/**
 * Müşteri girdisi (tam ya da kısmi). Verilen alanlar denetlenir ve temizlenir:
 * metinler kırpılır, boş metin `null` olur (alan silinir); telefonlar 90XXXXXXXXXX'e çevrilir;
 * doğum günü gerçek gün, vergi no 10–11 rakam olmalı; bireysel müşteride firma alanları silinir.
 */
export function musteriGirdisiniDogrula(g: Partial<CustomerInput>): Partial<CustomerInput> {
  const r: Partial<CustomerInput> = { ...g };
  if (g.name !== undefined) {
    r.name = g.name.trim();
    if (!r.name) throw new RepoError('Müşteri adını yazın.');
  }
  if (g.phone !== undefined) {
    const p = normalizePhone(g.phone);
    if (!p) throw new RepoError(TELEFON_HATASI);
    r.phone = p;
  }
  for (const k of METIN_ALANLARI) if (k in g) r[k] = g[k]?.trim() || null;
  if ('phone2' in g) {
    const ham = g.phone2?.trim();
    if (ham) {
      const p = normalizePhone(ham);
      if (!p) throw new RepoError('İkinci telefon hatalı.');
      r.phone2 = p;
    } else r.phone2 = null;
  }
  if ('birthday' in g) {
    const ham = g.birthday?.trim();
    if (ham && !takvimGunuMu(ham)) throw new RepoError('Doğum günü hatalı.');
    r.birthday = ham || null;
  }
  if ('taxNo' in g) {
    const ham = g.taxNo?.replace(/\s/g, '');
    if (ham && !/^\d{10,11}$/.test(ham)) throw new RepoError('Vergi numarası 10 ya da 11 rakam olmalı.');
    r.taxNo = ham || null;
  }
  if (g.kind !== undefined && g.kind !== null && g.kind !== 'bireysel' && g.kind !== 'firma') throw new RepoError('Müşteri türü hatalı.');
  if (g.kind === 'bireysel') {
    r.companyTitle = null;
    r.taxOffice = null;
    r.taxNo = null;
  }
  return r;
}

const ARAC_METINLERI = ['engineSize', 'engineNo', 'color', 'note'] as const;
const ARAC_TARIHLERI = ['inspectionUntil', 'insuranceUntil', 'cascoUntil'] as const;

/**
 * Araç girdisi (kısmi): metinler kırpılır, boş metin `null` olur; tarih gerçek gün, yıl 1950 ile gelecek yıl arası,
 * km eksi olamaz; yakıt/vites bilinen değer. Temizlenmiş girdi döner.
 */
export function aracGirdisiniDogrula<T extends VehiclePatch>(g: T): T {
  const r: VehiclePatch = { ...g };
  for (const k of ARAC_METINLERI) if (k in g) r[k] = g[k]?.trim() || null;
  for (const k of ARAC_TARIHLERI)
    if (k in g) {
      const ham = g[k]?.trim();
      if (ham && !takvimGunuMu(ham)) throw new RepoError('Tarih hatalı.');
      r[k] = ham || null;
    }
  if (g.year !== undefined && g.year !== null) {
    const ust = new Date().getFullYear() + 1;
    if (!Number.isInteger(g.year) || g.year < 1950 || g.year > ust) throw new RepoError('Model yılı hatalı.');
  }
  if (g.km !== undefined && g.km !== null && (!Number.isInteger(g.km) || g.km < 0)) throw new RepoError('Kilometre hatalı.');
  if (g.fuel && !['benzin', 'dizel', 'lpg', 'hibrit', 'elektrik'].includes(g.fuel)) throw new RepoError('Yakıt türü hatalı.');
  if (g.transmission && !['manuel', 'otomatik'].includes(g.transmission)) throw new RepoError('Vites türü hatalı.');
  return r as T;
}

/**
 * Talep cevabı (Plan 4). Türüne ait olmayan tutarlar atılır; not kırpılır, boşsa atılır.
 * Sunucu (talep_cevaplari check kısıtları) aynı kuralları ayrıca denetler.
 */
export function cevapGirdisiniDogrula(g: CevapGirdisi): CevapGirdisi {
  const sonuc: CevapGirdisi = { tur: g.tur };
  if (g.tur === 'net') {
    if (!g.tutar || !Number.isInteger(g.tutar) || g.tutar <= 0) throw new RepoError('Fiyatı yazın.');
    sonuc.tutar = g.tutar;
  } else if (g.tur === 'yaklasik') {
    const alt = g.altTutar ?? 0;
    const ust = g.ustTutar ?? 0;
    if (!Number.isInteger(alt) || !Number.isInteger(ust) || alt <= 0 || ust <= 0) throw new RepoError('Fiyatı yazın.');
    if (alt >= ust) throw new RepoError('Alt fiyat üst fiyattan küçük olmalı.');
    sonuc.altTutar = alt;
    sonuc.ustTutar = ust;
  }
  const not = g.not?.trim();
  if (not && not.length > 2000) throw new RepoError('Not çok uzun.');
  if (not) sonuc.not = not;
  if (g.onerilenGun) {
    if (!g.onerilenAralik) throw new RepoError('Sabah mı öğleden sonra mı, seçin.');
    sonuc.onerilenGun = g.onerilenGun;
    sonuc.onerilenAralik = g.onerilenAralik;
  }
  return sonuc;
}
