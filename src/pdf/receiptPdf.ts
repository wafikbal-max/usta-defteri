/**
 * Servis fişi PDF'i (pdfmake). Tarayıcıda ve Node'da (testlerde) aynı kod çalışır.
 *
 * Türkçe karakterler: pdfmake'in standart fontları ğ, ş, ı, İ harflerini
 * bozar. Bu yüzden Barlow TTF fontlarını PDF'e gömüyoruz (public/fonts).
 * Fontu nereden okuyacağımızı çağıran söyler (tarayıcı: fetch, Node: dosya).
 *
 * Sadece Receipt tipini kullanır; alış fiyatı/kâr gibi iç bilgiler bu tipte yok.
 */
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { APPROVAL_VIA_TEXT, type Receipt } from '../domain/receipt';
import { formatMoney } from '../lib/format';
import { formatPhone } from '../lib/phone';
import { formatPlate } from '../lib/plate';

export const PDF_FONT_FILES = ['Barlow-Regular.ttf', 'Barlow-SemiBold.ttf', 'BarlowCondensed-Bold.ttf'] as const;
export type PdfFontFile = (typeof PDF_FONT_FILES)[number];

/** Font dosyasını base64 olarak döndüren fonksiyon */
export type FontLoader = (file: PdfFontFile) => Promise<string>;

const PLATE_BLUE = '#1f4fb4';
const MUTED = '#5b626e';
const LINE = '#c9ced6';

const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso));
const fmtDateTime = (iso: string) =>
  new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(
    new Date(iso),
  );
const fmtQty = (n: number) => String(n).replace('.', ',');

/** "Müşteri onayı: 23.11.2026 10:42 – müşteri bağlantısı üzerinden" */
export function approvalLine(r: Receipt): string | null {
  if (!r.approval) return null;
  return `Müşteri onayı: ${fmtDateTime(r.approval.decidedAt)} – ${APPROVAL_VIA_TEXT[r.approval.via]}`;
}

/** Plaka kutusu: solda mavi TR şeridi, beyaz zemin, siyah kenar */
function plateBlock(plate: string): Content {
  return {
    table: {
      widths: [16, 'auto'],
      body: [
        [
          { text: 'TR', color: '#ffffff', fillColor: PLATE_BLUE, bold: true, fontSize: 7, alignment: 'center', margin: [0, 7, 0, 0] },
          { text: formatPlate(plate), font: 'BarlowCondensed', fontSize: 17, margin: [6, 1, 8, 0] },
        ],
      ],
    },
    layout: {
      hLineWidth: () => 1.5,
      vLineWidth: (i: number) => (i === 1 ? 0 : 1.5),
      hLineColor: () => '#000000',
      vLineColor: () => '#000000',
      paddingLeft: () => 0,
      paddingRight: () => 0,
      paddingTop: () => 0,
      paddingBottom: () => 0,
    },
  };
}

const thinLines = {
  hLineWidth: (i: number, node: { table: { body: unknown[] } }) => (i === 0 || i === 1 || i === node.table.body.length ? 0.8 : 0.4),
  vLineWidth: () => 0,
  hLineColor: () => LINE,
  paddingTop: () => 4,
  paddingBottom: () => 4,
};

/** pdfmake belge tanımı (saf fonksiyon) */
export function buildReceiptDocDefinition(r: Receipt): TDocumentDefinitions {
  const mm = (v: number) => (v * 72) / 25.4;
  const shopInfo = [
    r.shop.address,
    r.shop.phone ? `Tel: ${formatPhone(r.shop.phone)}` : '',
    r.shop.taxOffice || r.shop.taxNo ? `Vergi dairesi: ${r.shop.taxOffice}  ·  Vergi no: ${r.shop.taxNo}` : '',
  ].filter(Boolean);

  const vehicleInfo = [
    `${r.vehicle.brand} ${r.vehicle.model}`.trim(),
    [r.vehicle.year ? `Model yılı: ${r.vehicle.year}` : '', r.vehicle.km ? `Km: ${r.vehicle.km.toLocaleString('tr-TR')}` : '']
      .filter(Boolean)
      .join('  ·  '),
  ].filter(Boolean);

  const right = (text: string, extra: object = {}) => ({ text, alignment: 'right' as const, ...extra });
  const approval = approvalLine(r);

  return {
    pageSize: 'A4',
    pageMargins: [mm(12), mm(12), mm(12), mm(18)],
    info: { title: `Servis Fişi ${r.no}`, author: r.shop.name },
    defaultStyle: { font: 'Barlow', fontSize: 9.5, lineHeight: 1.15 },
    footer: (currentPage: number, pageCount: number) => ({
      columns: [
        { text: 'Bu belge fatura yerine geçmez.', color: MUTED, fontSize: 8 },
        { text: pageCount > 1 ? `${currentPage} / ${pageCount}` : '', alignment: 'right', color: MUTED, fontSize: 8 },
      ],
      margin: [mm(12), mm(6), mm(12), 0],
    }),
    content: [
      // Üst kısım: dükkan + başlık
      {
        columns: [
          {
            width: '*',
            stack: [{ text: r.shop.name, font: 'BarlowCondensed', fontSize: 20 }, ...shopInfo.map((t) => ({ text: t, color: MUTED }))],
          },
          {
            width: 'auto',
            stack: [
              right('SERVİS FİŞİ', { font: 'BarlowCondensed', fontSize: 22, color: PLATE_BLUE }),
              right(`Fiş no: ${r.no}`, { bold: true }),
              right(`Tarih: ${fmtDate(r.date)}`),
            ],
          },
        ],
      },
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 595.28 - 2 * mm(12), y2: 0, lineWidth: 1, lineColor: '#000000' }], margin: [0, 8, 0, 10] },

      // Müşteri ve araç
      {
        columns: [
          {
            width: '*',
            stack: [
              { text: 'MÜŞTERİ', color: MUTED, fontSize: 8, bold: true },
              { text: r.customer.name, bold: true, fontSize: 11 },
              { text: formatPhone(r.customer.phone) },
            ],
          },
          {
            width: '*',
            stack: [
              { text: 'ARAÇ', color: MUTED, fontSize: 8, bold: true, margin: [0, 0, 0, 2] },
              plateBlock(r.vehicle.plate),
              ...vehicleInfo.map((t) => ({ text: t, margin: [0, 2, 0, 0] as [number, number, number, number] })),
            ],
          },
        ],
        columnGap: 16,
      },

      // Şikayet
      ...(r.complaint
        ? [
            { text: 'MÜŞTERİ ŞİKAYETİ', color: MUTED, fontSize: 8, bold: true, margin: [0, 12, 0, 1] as [number, number, number, number] },
            { text: r.complaint },
          ]
        : []),

      // Kalemler
      {
        margin: [0, 14, 0, 0],
        table: {
          headerRows: 1,
          widths: [42, '*', 34, 64, 32, 70],
          body: [
            [
              { text: 'Tür', bold: true },
              { text: 'Açıklama', bold: true },
              right('Adet', { bold: true }),
              right('Birim fiyat', { bold: true }),
              right('KDV %', { bold: true }),
              right('Tutar', { bold: true }),
            ],
            ...(r.lines.length
              ? r.lines.map((l) => [
                  { text: l.type },
                  { text: l.description },
                  right(fmtQty(l.qty)),
                  right(formatMoney(l.unitPrice)),
                  right(`%${l.vatRate}`),
                  right(formatMoney(l.total)),
                ])
              : [[{ text: 'Kalem yok', colSpan: 6, color: MUTED }, {}, {}, {}, {}, {}]]),
          ],
        },
        layout: thinLines,
      },

      // Toplamlar
      {
        margin: [0, 8, 0, 0],
        columns: [
          { width: '*', text: '' },
          {
            width: 210,
            table: {
              widths: ['*', 90],
              body: [
                ['Ara toplam (KDV hariç)', right(formatMoney(r.totals.net))],
                ['KDV', right(formatMoney(r.totals.vat))],
                [
                  { text: 'Genel toplam', bold: true, fontSize: 11 },
                  right(formatMoney(r.totals.gross), { bold: true, fontSize: 11 }),
                ],
                ['Ödenen', right(formatMoney(r.totals.paid))],
                [{ text: 'Kalan', bold: true }, right(formatMoney(r.totals.remaining), { bold: true })],
              ],
            },
            layout: {
              hLineWidth: (i: number) => (i === 2 || i === 3 ? 0.8 : 0),
              vLineWidth: () => 0,
              hLineColor: () => LINE,
              paddingTop: () => 2,
              paddingBottom: () => 2,
            },
          },
        ],
      },

      ...(approval ? [{ text: approval, margin: [0, 10, 0, 0] as [number, number, number, number], color: MUTED }] : []),

      // İmzalar
      {
        margin: [0, 40, 0, 0],
        columns: [
          {
            stack: [
              { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 200, y2: 0, lineWidth: 0.8, lineColor: '#000000' }] },
              { text: 'Teslim eden', margin: [0, 4, 0, 0] },
            ],
          },
          {
            stack: [
              { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 200, y2: 0, lineWidth: 0.8, lineColor: '#000000' }] },
              { text: 'Teslim alan', margin: [0, 4, 0, 0] },
            ],
            alignment: 'right',
          },
        ],
        columnGap: 40,
      },
    ],
  } as TDocumentDefinitions;
}

interface PdfMakeLike {
  setFonts(fonts: Record<string, Record<string, string>>): void;
  setUrlAccessPolicy?(cb: (url: string) => boolean): void;
  sharedVirtualfs: { writeFileSync(name: string, data: string, encoding: string): void };
  createPdf(def: TDocumentDefinitions): { getBuffer(): Promise<Uint8Array> };
}

let pdfmakePromise: Promise<PdfMakeLike> | null = null;

/** pdfmake'i ilk ihtiyaçta yükler (ana sayfa paketi büyümesin diye ayrı parça) */
async function getPdfMake(loadFont: FontLoader): Promise<PdfMakeLike> {
  pdfmakePromise ??= (async () => {
    const mod = (await import('pdfmake')) as unknown as { default?: PdfMakeLike } & PdfMakeLike;
    const pdfmake = mod.default ?? mod;
    for (const file of PDF_FONT_FILES) pdfmake.sharedVirtualfs.writeFileSync(file, await loadFont(file), 'base64');
    pdfmake.setFonts({
      Barlow: {
        normal: 'Barlow-Regular.ttf',
        bold: 'Barlow-SemiBold.ttf',
        italics: 'Barlow-Regular.ttf',
        bolditalics: 'Barlow-SemiBold.ttf',
      },
      BarlowCondensed: {
        normal: 'BarlowCondensed-Bold.ttf',
        bold: 'BarlowCondensed-Bold.ttf',
        italics: 'BarlowCondensed-Bold.ttf',
        bolditalics: 'BarlowCondensed-Bold.ttf',
      },
    });
    // Belge dışarıdan hiçbir adres (resim, font) indirmesin
    pdfmake.setUrlAccessPolicy?.(() => false);
    return pdfmake;
  })();
  return pdfmakePromise;
}

/** Fişi PDF baytlarına çevirir */
export async function renderReceiptPdf(r: Receipt, loadFont: FontLoader): Promise<Uint8Array> {
  const pdfmake = await getPdfMake(loadFont);
  const buf = await pdfmake.createPdf(buildReceiptDocDefinition(r)).getBuffer();
  return new Uint8Array(buf);
}
