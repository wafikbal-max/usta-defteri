import type { OcrSonucu } from '../../src/domain/ruhsat';

export function ornek(...metinler: string[]): OcrSonucu {
  return {
    metin: metinler.join('\n'),
    satirlar: metinler.map((metin, i) => ({
      metin, kutu: { sol: 0, ust: i * 20, sag: 150, alt: i * 20 + 16 },
    })),
  };
}

export const iyi = ornek('(A) PLAKA 34 abc 123', 'B 01.01.2022', 'D.1 MARKASI FIAT', 'D.2 TİPİ XY',
  'D.3 TİCARİ ADI', 'DENEME', 'D.4 MODEL YILI 2021', 'D.5 CİNSİ OTOMOBİL', 'E WVWZZZ1KZ8W000001',
  'P.5 MOTOR NO TEST456', 'P.1 1598 cm³', 'P.3 DİZEL', 'R BEYAZ', 'C.1.1 ÖRNEKSOY',
  'C.1.2 ÖRNEKAD', 'C.1.3 ÖRNEKADRES', 'Y.1 00000000000');
export const yamuk = { ...iyi, satirlar: [...iyi.satirlar].reverse() };
export const eksik = ornek('PLAKA 34 abc 123', 'ŞASE NO WVWZZZ1KZ8W0O0O01', 'RENGİ MAVİ', '???');
