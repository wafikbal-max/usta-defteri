/**
 * Talep fotoğrafı ve videosu için tarayıcı yardımcıları.
 * Fotoğraf yüklenmeden önce uzun kenarı 1600 px JPEG'e küçültülür (Storage kotası ve mobil veri için).
 */

export const EN_UZUN_KENAR = 1600;
export const VIDEO_EN_UZUN_SANIYE = 30;

/** Oranı koruyarak hedef boyut; büyütmez, tam sayıya yuvarlar, en az 1 piksel */
export function hedefBoyut(genislik: number, yukseklik: number, enUzun = EN_UZUN_KENAR): { genislik: number; yukseklik: number } {
  const uzun = Math.max(genislik, yukseklik);
  if (uzun <= enUzun) return { genislik, yukseklik };
  const oran = enUzun / uzun;
  return { genislik: Math.max(1, Math.round(genislik * oran)), yukseklik: Math.max(1, Math.round(yukseklik * oran)) };
}

/** Fotoğrafı küçültüp JPEG (kalite 0.82) olarak döndürür */
export async function fotografiKucult(dosya: File): Promise<Blob> {
  const resim = await createImageBitmap(dosya);
  try {
    const { genislik, yukseklik } = hedefBoyut(resim.width, resim.height);
    const tuval = document.createElement('canvas');
    tuval.width = genislik;
    tuval.height = yukseklik;
    const ctx = tuval.getContext('2d');
    if (!ctx) throw new Error('Tuval açılamadı');
    ctx.drawImage(resim, 0, 0, genislik, yukseklik);
    return await new Promise<Blob>((coz, reddet) =>
      tuval.toBlob((b) => (b ? coz(b) : reddet(new Error('Fotoğraf hazırlanamadı'))), 'image/jpeg', 0.82),
    );
  } finally {
    resim.close();
  }
}

/** Video süresi (saniye); okunamazsa hata */
export function videoSuresi(dosya: File): Promise<number> {
  return new Promise((coz, reddet) => {
    const adres = URL.createObjectURL(dosya);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(adres);
      coz(video.duration);
    };
    video.onerror = () => {
      URL.revokeObjectURL(adres);
      reddet(new Error('Video okunamadı'));
    };
    video.src = adres;
  });
}
