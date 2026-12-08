/**
 * Eski programın dökümünü satır satır metne çevirir: CSV (UTF-8 ya da Windows-1254) ya da .xlsx (ilk sayfa).
 * Yeni bağımlılık eklemeden: .xlsx bir zip dosyasıdır; tarayıcının DecompressionStream'i ile açılır.
 * .xlsx'te satır tek hücredeyse (CSV yapıştırılmış) olduğu gibi alınır; birden çok sütunsa hücreler CSV satırına çevrilir.
 */

export class TabloHatasi extends Error {}

/** Dosya baytlarından satırlar (CSV satırları gibi) */
export async function dokumSatirlari(baytlar: Uint8Array): Promise<string[]> {
  if (baytlar[0] === 0x50 && baytlar[1] === 0x4b) return xlsxSatirlari(baytlar);
  return metniCoz(baytlar).split(/\r?\n/);
}

/** UTF-8 geçerliyse UTF-8, değilse Windows-1254 (Türkçe Windows) */
export function metniCoz(baytlar: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(baytlar).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('windows-1254').decode(baytlar);
  }
}

// ---------------------------------------------------------------------------
// Zip (yalnız okuma: depolanmış ya da deflate)
// ---------------------------------------------------------------------------

async function inflate(veri: Uint8Array): Promise<Uint8Array> {
  const akis = new Blob([veri as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(akis).arrayBuffer());
}

/** Zip içindeki dosyalar: ad → baytları açan fonksiyon */
export function zipDizini(b: Uint8Array): Map<string, () => Promise<Uint8Array>> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  // Merkez dizin sonu kaydı (EOCD) sondan aranır
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new TabloHatasi('Dosya açılamadı. Excel\'de "CSV" olarak kaydedip tekrar deneyin.');
  const adet = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const dosyalar = new Map<string, () => Promise<Uint8Array>>();
  const ad = new TextDecoder();
  for (let n = 0; n < adet; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const yontem = v.getUint16(p + 10, true);
    const boyut = v.getUint32(p + 20, true);
    const adUz = v.getUint16(p + 28, true);
    const ekUz = v.getUint16(p + 30, true);
    const yorumUz = v.getUint16(p + 32, true);
    const yerel = v.getUint32(p + 42, true);
    const dosyaAdi = ad.decode(b.subarray(p + 46, p + 46 + adUz));
    dosyalar.set(dosyaAdi, async () => {
      const basla = yerel + 30 + v.getUint16(yerel + 26, true) + v.getUint16(yerel + 28, true);
      const veri = b.subarray(basla, basla + boyut);
      if (yontem === 0) return veri;
      if (yontem === 8) return inflate(veri);
      throw new TabloHatasi('Dosya açılamadı. Excel\'de "CSV" olarak kaydedip tekrar deneyin.');
    });
    p += 46 + adUz + ekUz + yorumUz;
  }
  return dosyalar;
}

// ---------------------------------------------------------------------------
// .xlsx
// ---------------------------------------------------------------------------

const XML_VARLIK: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function xmlCoz(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, k: string) =>
    k[0] === '#' ? String.fromCodePoint(k[1] === 'x' || k[1] === 'X' ? parseInt(k.slice(2), 16) : +k.slice(1)) : XML_VARLIK[k],
  );
}

/** <si> içindeki tüm <t> metinleri */
function metinler(xml: string): string {
  let s = '';
  for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g)) s += m[1] ?? '';
  return xmlCoz(s);
}

/** "AB12" → 27 (0'dan) */
function sutunNo(ref: string): number {
  let n = 0;
  for (const c of ref.replace(/\d+$/, '')) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}

function csvAlani(s: string): string {
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function xlsxSatirlari(baytlar: Uint8Array): Promise<string[]> {
  const z = zipDizini(baytlar);
  const oku = async (ad: string) => {
    const f = z.get(ad);
    return f ? new TextDecoder().decode(await f()) : null;
  };
  // İlk sayfa: workbook'taki ilk sayfanın ilişki hedefi; bulunamazsa sheet1
  let sayfaYolu = 'xl/worksheets/sheet1.xml';
  const wb = await oku('xl/workbook.xml');
  const rels = await oku('xl/_rels/workbook.xml.rels');
  const ilkId = wb && /<sheet\b[^>]*\br:id="([^"]+)"/.exec(wb)?.[1];
  if (ilkId && rels) {
    const hedef = new RegExp(`<Relationship\\b[^>]*Id="${ilkId}"[^>]*Target="([^"]+)"`).exec(rels)?.[1] ??
      new RegExp(`<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${ilkId}"`).exec(rels)?.[1];
    if (hedef) sayfaYolu = hedef.startsWith('/') ? hedef.slice(1) : `xl/${hedef}`;
  }
  const sayfa = await oku(sayfaYolu);
  if (!sayfa) throw new TabloHatasi('Dosyada sayfa bulunamadı.');
  const ssXml = (await oku('xl/sharedStrings.xml')) ?? '';
  const ortak = [...ssXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => metinler(m[1]));

  const satirlar: string[] = [];
  for (const r of sayfa.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>|<row\b[^>]*\/>/g)) {
    const hucreler: string[] = [];
    for (const c of (r[1] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const nit = c[1];
      const ic = c[2] ?? '';
      const ref = /\br="([A-Z]+\d+)"/.exec(nit)?.[1];
      const tur = /\bt="([^"]+)"/.exec(nit)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(ic)?.[1];
      let deger = '';
      if (tur === 's' && v !== undefined) deger = ortak[+v] ?? '';
      else if (tur === 'inlineStr') deger = metinler(ic);
      else if (v !== undefined) deger = xmlCoz(v);
      hucreler[ref ? sutunNo(ref) : hucreler.length] = deger;
    }
    const dolu = Array.from(hucreler, (h) => h ?? '');
    satirlar.push(dolu.length <= 1 ? (dolu[0] ?? '') : dolu.map(csvAlani).join(','));
  }
  return satirlar;
}
