/**
 * İki repo'nun (Dexie ve Supabase) ortak kullandığı girdi doğrulamaları.
 * Metinler kullanıcıya aynen gösterilir; iki repo aynı hatada aynı metni verir.
 * Supabase'de sunucu aynı kuralları ayrıca denetler (ikinci kapı).
 */
import type { PaymentMethod } from '../../domain/types';
import { RepoError, type ItemPatch, type NewItemInput } from '../types';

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
