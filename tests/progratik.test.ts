import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  aktarimPlaniKur,
  aracMetniCoz,
  csvSatiriniBol,
  kartlariAyir,
  kodlamaDuzelt,
  parcala,
  sasiAyikla,
} from '../src/domain/progratik';
import { dokumSatirlari, metniCoz } from '../src/lib/tabloOku';

/** Uydurma kart satırı (42 alan, CariTipi yok). Gerçek kişi bilgisi içermez. */
function kart(p: { kod: string; adi?: string; soyadi?: string; unvani?: string; cep1?: string; cep2?: string; ek1?: string; il?: string; ilce?: string }): string {
  const f = Array<string>(42).fill('');
  f[0] = p.kod;
  f[1] = p.adi ?? '';
  f[2] = p.soyadi ?? '';
  f[3] = p.unvani ?? '';
  f[4] = '0';
  f[5] = '0';
  f[6] = '0';
  f[10] = p.cep1 ?? '';
  f[11] = p.cep2 ?? '';
  f[14] = p.ek1 ?? '';
  f[22] = p.il ?? '';
  f[23] = p.ilce ?? '';
  f[24] = 'Türkiye';
  f[39] = 'A';
  f[40] = 'Cari';
  return f.join(',');
}
const BASLIK = 'CariTipi,Kodu,Adi,Soyadi,Unvani,ToplamBorc,ToplamAlacak,ToplamBakiye';

describe('Progratik dökümü okuma', () => {
  it('bozuk Türkçe harfleri düzeltir', () => {
    expect(kodlamaDuzelt('Kullanýcý Þahin Daðcý ÝÞÐ')).toBe('Kullanıcı Şahin Dağcı İŞĞ');
  });

  it('tırnaklı alanı bölmez, çift tırnağı açar', () => {
    expect(csvSatiriniBol('a,"b,c",d')).toEqual(['a', 'b,c', 'd']);
    expect(csvSatiriniBol('"x ""y"" z",1')).toEqual(['x "y" z', '1']);
  });

  it('başlığı atlar; virgüllü kart adını birleştirir; bölünmüş satırı birleştirir', () => {
    const virgullu = kart({ kod: 'CR1', unvani: '42 ABC 123 HYUNDAİ ACCENT 1,5 CRDI' });
    expect(virgullu.split(',')).toHaveLength(43);
    // Kart adının içinde satır sonu: kart üç satıra bölünmüş
    const tam = kart({ kod: 'CR2', unvani: '42 DE 45 FİAT DOBLO', adi: 'AD', soyadi: 'SOYAD' });
    const [bas, son] = [tam.slice(0, tam.indexOf(' DOBLO')), tam.slice(tam.indexOf(' DOBLO') + 1)];
    const ikinciKes = son.indexOf(',0,0,') + 3;
    const { kartlar, alinamayan } = kartlariAyir([BASLIK, virgullu, bas, son.slice(0, ikinciKes), son.slice(ikinciKes)]);
    expect(alinamayan).toEqual([]);
    expect(kartlar).toHaveLength(2);
    expect(kartlar[0].alanlar[3]).toBe('42 ABC 123 HYUNDAİ ACCENT 1,5 CRDI');
    expect(kartlar[0].satir).toBe(2);
    expect(kartlar[1].alanlar[0]).toBe('CR2');
    expect(kartlar[1].alanlar).toHaveLength(42);
    expect(kartlar[1].alanlar[3]).toBe('42 DE 45 FİAT DOBLO');
    expect(kartlar[1].satir).toBe(3);
  });

  it('başında kapanmamış tırnak olan kart adı satırı yutmaz', () => {
    const satir = kart({ kod: 'CR3', unvani: '"42 A 1234 FORD', cep1: '5559990003' });
    const { kartlar } = kartlariAyir([satir, kart({ kod: 'CR4', cep1: '5559990004' })]);
    expect(kartlar.map((k) => k.alanlar[0])).toEqual(['CR3', 'CR4']);
  });

  it('eksik kalan satır "alınamadı" olur', () => {
    const { kartlar, alinamayan } = kartlariAyir(['a,b,c']);
    expect(kartlar).toEqual([]);
    expect(alinamayan).toEqual([{ satir: 1, neden: 'Satır eksik' }]);
  });
});

describe('aracMetniCoz', () => {
  it('plaka, marka, model, yıl, yakıt, renk', () => {
    expect(aracMetniCoz('42 ABC 123 HYUNDAİ ACCENT ERA 2012 MODEL DİZEL BEYAZ', 2026)).toEqual({
      plaka: '42ABC123',
      marka: 'Hyundai',
      model: 'ACCENT ERA',
      yil: 2012,
      yakit: 'dizel',
      renk: 'Beyaz',
    });
  });

  it('yanlış yazılmış marka düzelir; yalnız model yazılmışsa marka modelden bulunur', () => {
    expect(aracMetniCoz('06 AB 1234 WOLKSVAGEN PASSAT').marka).toBe('Volkswagen');
    expect(aracMetniCoz('06 AB 1234 FORT FOCUS').marka).toBe('Ford');
    const polo = aracMetniCoz('06 AB 1234 POLO 2010');
    expect(polo).toMatchObject({ marka: 'Volkswagen', model: 'POLO', yil: 2010 });
  });

  it('benzinli-LPG → lpg; gelecek yıl kabul edilmez', () => {
    const a = aracMetniCoz('42 K 9876 RENAULT CLİO BENZİNLİ-LPG 2031', 2026);
    expect(a.yakit).toBe('lpg');
    expect(a.yil).toBeNull();
    expect(a.model).toBe('CLİO 2031');
  });

  it('plakasız metin', () => {
    expect(aracMetniCoz('HYUNDAİ ACCENT').plaka).toBeNull();
    expect(aracMetniCoz('').plaka).toBeNull();
  });

  it('şasi no ayıklama', () => {
    expect(sasiAyikla('ŞASE: NLHBN51BAAZ000001')).toBe('NLHBN51BAAZ000001');
    expect(sasiAyikla('ŞASİ :nlhbn51baaz000001')).toBe('NLHBN51BAAZ000001');
    expect(sasiAyikla('NLHBN51BAAZ000001')).toBe('NLHBN51BAAZ000001');
    expect(sasiAyikla('ŞASE: KISA')).toBeNull();
  });
});

describe('aktarimPlaniKur', () => {
  const satirlar = [
    BASLIK,
    kart({ kod: 'CR10', adi: 'DENEME', soyadi: 'BİR', unvani: '42 AA 100 FİAT DOBLO 2015', cep1: '5559990010', il: 'KONYA', ilce: 'SELÇUKLU' }),
    kart({ kod: 'CR11', adi: 'DENEME', soyadi: 'BİR', unvani: '42 AA 101 OPEL ASTRA', cep1: '0555 999 00 10' }), // aynı telefon
    kart({ kod: 'CR12', adi: 'D.', soyadi: 'BİR', unvani: '42 AA 102 FORD', cep1: '905559990010' }), // aynı telefon, başka ad
    kart({ kod: 'CR13', unvani: '42 AA 103 KİA RİO', cep1: '5559990013' }), // adsız
    kart({ kod: 'CR14', adi: 'TELEFONSUZ', unvani: '42 AA 104 FİAT' }),
    kart({ kod: 'CR15', adi: 'İKİNCİ PLAKA', unvani: '42 AA 100 FİAT DOBLO', cep1: '5559990015' }), // plaka CR10'da var
    kart({ kod: 'CR16', adi: 'PLAKASIZ', unvani: 'TRAKTÖR', cep2: '5559990016' }), // ikinci cep
  ];
  const p = aktarimPlaniKur(satirlar);

  it('telefonu olmayan kart alınmaz ve sayılır', () => {
    expect(p.kartSayisi).toBe(7);
    expect(p.telefonsuz).toBe(1);
    expect(p.musteriler.map((m) => m.kod)).toEqual(['CR10', 'CR13', 'CR15', 'CR16']);
  });

  it('aynı telefon tek müşteri, araçları altında; en sık ad seçilir, diğeri nota', () => {
    const m = p.musteriler[0];
    expect(m).toMatchObject({ ad: 'Deneme Bir', telefon: '905559990010', il: 'Konya', ilce: 'Selçuklu', satirlar: [2, 3, 4] });
    expect(m.araclar.map((a) => a.plaka)).toEqual(['42AA100', '42AA101', '42AA102']);
    expect(m.not).toBe('Eski programdaki diğer adlar: D. Bir');
  });

  it('adsız müşteriye geçici ad verilir', () => {
    expect(p.musteriler[1].ad).toBe('Adsız müşteri – 42AA103');
  });

  it('aynı plaka ikinci kartta alınmaz, uyarı olur; plakasız araç nota yazılır', () => {
    expect(p.musteriler[2].araclar).toEqual([]);
    expect(p.uyarilar).toContainEqual({ satir: 7, neden: '42AA100 başka kartta da var: ilk kart alındı' });
    expect(p.musteriler[3].not).toBe('Eski programdaki araç: TRAKTÖR');
    expect(p.musteriler[3].telefon).toBe('905559990016');
  });

  it('parçalara böler', () => {
    expect(parcala([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});

/** En küçük .xlsx: tek sayfa, A sütununda ortak metinler (deflate ile sıkıştırılmış zip) */
function xlsxUret(hucreler: string[]): Uint8Array {
  const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const dosyalar: Record<string, string> = {
    'xl/workbook.xml': '<workbook><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/sharedStrings.xml': `<sst>${hucreler.map((h) => `<si><t xml:space="preserve">${xml(h)}</t></si>`).join('')}</sst>`,
    'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${hucreler
      .map((_, i) => `<row r="${i + 1}"><c r="A${i + 1}" t="s"><v>${i}</v></c></row>`)
      .join('')}</sheetData></worksheet>`,
  };
  const parcalar: Buffer[] = [];
  const merkez: Buffer[] = [];
  let ofset = 0;
  for (const [ad, icerik] of Object.entries(dosyalar)) {
    const adB = Buffer.from(ad);
    const veri = deflateRawSync(Buffer.from(icerik, 'utf8'));
    const yerel = Buffer.alloc(30);
    yerel.writeUInt32LE(0x04034b50, 0);
    yerel.writeUInt16LE(8, 8);
    yerel.writeUInt32LE(veri.length, 18);
    yerel.writeUInt16LE(adB.length, 26);
    const m = Buffer.alloc(46);
    m.writeUInt32LE(0x02014b50, 0);
    m.writeUInt16LE(8, 10);
    m.writeUInt32LE(veri.length, 20);
    m.writeUInt16LE(adB.length, 28);
    m.writeUInt32LE(ofset, 42);
    parcalar.push(yerel, adB, veri);
    merkez.push(m, adB);
    ofset += 30 + adB.length + veri.length;
  }
  const merkezB = Buffer.concat(merkez);
  const son = Buffer.alloc(22);
  son.writeUInt32LE(0x06054b50, 0);
  son.writeUInt16LE(Object.keys(dosyalar).length, 10);
  son.writeUInt32LE(merkezB.length, 12);
  son.writeUInt32LE(ofset, 16);
  return new Uint8Array(Buffer.concat([...parcalar, merkezB, son]));
}

describe('dokumSatirlari', () => {
  it('.xlsx (A sütununa yapıştırılmış CSV) satırları', async () => {
    const satirlar = [BASLIK, kart({ kod: 'CR20', adi: 'X & Y', cep1: '5559990020' })];
    expect(await dokumSatirlari(xlsxUret(satirlar))).toEqual(satirlar);
  });

  it('CSV: UTF-8 ve Windows-1254', async () => {
    expect(await dokumSatirlari(new TextEncoder().encode('a,ş\r\nb,ğ'))).toEqual(['a,ş', 'b,ğ']);
    // Windows-1254: ş = 0xFE, ı = 0xFD
    expect(metniCoz(new Uint8Array([0x61, 0xfe, 0xfd]))).toBe('aşı');
  });
});
