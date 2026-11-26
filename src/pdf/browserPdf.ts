/**
 * Tarayıcıya özel PDF yardımcıları: fontu ağdan/önbellekten yükleme,
 * indirme ve telefonun paylaşım menüsüyle (Web Share API) paylaşma.
 */
import { receiptFileName, type Receipt } from '../domain/receipt';
import { renderReceiptPdf, type PdfFontFile } from './receiptPdf';

/** ArrayBuffer → base64 (büyük dosyada yığın taşmasın diye parça parça) */
function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}

async function loadFont(file: PdfFontFile): Promise<string> {
  const res = await fetch(`/fonts/${file}`);
  if (!res.ok) throw new Error(`Font yüklenemedi: ${file}`);
  return toBase64(await res.arrayBuffer());
}

export async function createReceiptPdfFile(r: Receipt): Promise<File> {
  const bytes = await renderReceiptPdf(r, loadFont);
  return new File([bytes as BlobPart], receiptFileName(r), { type: 'application/pdf' });
}

export function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Tarayıcı PDF dosyasını paylaşım menüsüne verebiliyor mu? */
export function canShareFile(file: File): boolean {
  return typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [file] });
}

/**
 * Dosyayı telefonun paylaşım menüsüne verir (usta oradan WhatsApp'ı seçer).
 * 'shared' | 'cancelled' (kullanıcı vazgeçti) döner.
 */
export async function shareFile(file: File, text: string): Promise<'shared' | 'cancelled'> {
  try {
    await navigator.share({ files: [file], title: file.name, text });
    return 'shared';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
    throw err;
  }
}
