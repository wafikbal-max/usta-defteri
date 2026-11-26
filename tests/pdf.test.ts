/**
 * PDF üretimi: Türkçe karakterli veriyle hata vermeden, boş olmayan,
 * Barlow fontu gömülü bir PDF üretir.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { receiptFileName, type Receipt } from '../src/domain/receipt';
import { approvalLine, buildReceiptDocDefinition, renderReceiptPdf } from '../src/pdf/receiptPdf';

const loadFont = async (file: string) => readFileSync(resolve(__dirname, '../public/fonts', file)).toString('base64');

const receipt: Receipt = {
  shop: { name: 'Yıldız Oto Servis', address: 'Ostim Sanayi Sitesi, Yenimahalle / Ankara', phone: '905320000099', taxOffice: 'Ostim', taxNo: '1234567890' },
  no: '2026-0001',
  date: '2026-11-23T10:42:00.000Z',
  status: 'teslim',
  customer: { name: 'Çağrı Şükrü Işık Öztürk', phone: '905320000001' },
  vehicle: { plate: '34ABC123', brand: 'Fiat', model: 'Egea 1.3 Multijet', year: 2019, km: 128400 },
  complaint: 'Frenden ses geliyor, direksiyon titriyor (ğüşıöç İĞÜŞÖÇ)',
  lines: [
    { type: 'Parça', description: 'Ön balata takımı — Çağrı Şükrü Işık Öztürk', qty: 1, unitPrice: 95000, vatRate: 20, total: 95000 },
    { type: 'İşçilik', description: 'Fren işçiliği', qty: 1.5, unitPrice: 50000, vatRate: 20, total: 75000 },
  ],
  totals: { net: 170000, vat: 34000, gross: 204000, paid: 100000, remaining: 104000 },
  approval: { decidedAt: '2026-11-23T07:42:00.000Z', via: 'musteri_link' },
};

describe('servis fişi PDF', () => {
  it('Türkçe karakterli veriyle hata vermeden, boyutu 0 dan büyük PDF üretir ve fontu gömer', async () => {
    const bytes = await renderReceiptPdf(receipt, loadFont);
    expect(bytes.byteLength).toBeGreaterThan(1000);
    const head = Buffer.from(bytes.subarray(0, 5)).toString('latin1');
    expect(head).toBe('%PDF-');
    // Gömülü font adı PDF içinde geçmeli (standart Helvetica değil)
    const raw = Buffer.from(bytes).toString('latin1');
    expect(raw).toMatch(/Barlow/);
    expect(raw).not.toMatch(/\/BaseFont \/Helvetica/);
    // Gözle kontrol için: PDF_OUT=dosya.pdf npx vitest run tests/pdf.test.ts
    if (process.env.PDF_OUT) (await import('node:fs')).writeFileSync(process.env.PDF_OUT, bytes);
  });

  it('dosya adı ve onay satırı', () => {
    expect(receiptFileName(receipt)).toBe('servis-fisi-2026-0001-34ABC123.pdf');
    expect(approvalLine(receipt)).toMatch(/^Müşteri onayı: 23\.11\.2026 \d{2}:42 – müşteri bağlantısı üzerinden$/);
  });

  it('belge tanımında iç bilgi (alış fiyatı, kâr, maliyet) yok', () => {
    const def = buildReceiptDocDefinition(receipt);
    const json = JSON.stringify(def).toLocaleLowerCase('tr-TR');
    for (const word of ['alış', 'kâr', 'maliyet', 'purchase', 'profit', 'cost']) expect(json).not.toContain(word);
    expect(json).toContain('servis fişi'); // "SERVİS FİŞİ" başlığı
    // Dip not sayfa altlığında (fonksiyon olduğu için JSON'a girmez, çağırıp bakıyoruz)
    const footer = (def.footer as (p: number, n: number) => unknown)(1, 1);
    expect(JSON.stringify(footer)).toContain('Bu belge fatura yerine geçmez.');
  });
});
