/** Ücretsiz denemenin durumu; süresiz dükkânda (bitiş yok) null. Yazmayı sunucu kapatır, bu yalnız gösterim içindir. */
export function denemeDurumu(denemeBitis: string | null | undefined, simdi: Date): null | { bitti: boolean; kalanGun: number } {
  if (!denemeBitis) return null;
  const kalan = new Date(denemeBitis).getTime() - simdi.getTime();
  return kalan > 0 ? { bitti: false, kalanGun: Math.ceil(kalan / 86_400_000) } : { bitti: true, kalanGun: 0 };
}
