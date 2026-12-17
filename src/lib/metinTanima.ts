import { Directory, Filesystem } from '@capacitor/filesystem';
import { Script, TextRecognition } from '@capacitor-mlkit/text-recognition';
import type { OcrSonucu } from '../domain/ruhsat';

export interface MetinTanima { tani(resim: Blob): Promise<OcrSonucu> }

function base64Oku(resim: Blob): Promise<string> {
  return new Promise((tamam, hata) => {
    const okuyucu = new FileReader();
    okuyucu.onload = () => tamam(String(okuyucu.result).split(',')[1]);
    okuyucu.onerror = okuyucu.onabort = () => hata(new Error('Kare okunamadı'));
    okuyucu.readAsDataURL(resim);
  });
}

/**
 * Önceki okumalardan kalmış ruhsat fotoğraflarını siler (uygulama okuma sırasında kapatılırsa `finally` çalışmaz).
 * Yalnız bu tarayıcının `ruhsat-*.jpg` dosyalarına dokunur; hata okumayı engellemez.
 */
async function eskiGeciciDosyalariSil(): Promise<void> {
  try {
    const { files } = await Filesystem.readdir({ directory: Directory.Cache, path: '' });
    await Promise.all(
      files
        .filter((f) => /^ruhsat-[0-9a-f-]+\.jpg$/.test(f.name))
        .map((f) => Filesystem.deleteFile({ directory: Directory.Cache, path: f.name }).catch(() => undefined)),
    );
  } catch {
    // Klasör okunamazsa sessiz geç: işletim sistemi önbelleği zamanla zaten temizler
  }
}

export function mlKitMetinTanima(): MetinTanima {
  return {
    async tani(resim) {
      await eskiGeciciDosyalariSil();
      const dosya = { directory: Directory.Cache, path: 'ruhsat-' + crypto.randomUUID() + '.jpg' };
      const data = await base64Oku(resim);
      try {
        const { uri } = await Filesystem.writeFile({ ...dosya, data });
        const sonuc = await TextRecognition.processImage({ path: uri, script: Script.Latin });
        return {
          metin: sonuc.text,
          satirlar: sonuc.blocks.flatMap(blok => blok.lines.map(({ text, boundingBox: k }) => ({
            metin: text,
            kutu: { sol: k?.left ?? 0, ust: k?.top ?? 0, sag: k?.right ?? 0, alt: k?.bottom ?? 0 },
          }))),
        };
      } finally {
        await Filesystem.deleteFile(dosya);
      }
    },
  };
}
