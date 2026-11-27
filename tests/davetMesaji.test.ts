import { describe, expect, it } from 'vitest';
import { calisanDavetMesaji, katilLinki, musteriDavetMesaji } from '../src/lib/davetMesaji';

const SON = '2026-12-04T10:00:00Z';

describe('davet mesajları', () => {
  it('çalışan daveti tam metin', () => {
    expect(
      calisanDavetMesaji({ dukkanAdi: 'Örnek Servis', ad: 'Deneme', kod: '123456', katilLinki: 'https://panel.ornek/calisan-katil', sonKullanma: SON }),
    ).toBe(
      "Merhaba Deneme, Örnek Servis sizi Usta Defteri'ne ekledi.\nKatılmak için: https://panel.ornek/calisan-katil\nDavet kodu: 123456\nKod 04.12.2026 tarihine kadar geçerli.",
    );
  });

  it('müşteri daveti indirme linkiyle', () => {
    expect(musteriDavetMesaji({ dukkanAdi: 'Örnek Servis', kod: '654321', indirmeLinki: 'https://x.ornek/indir', sonKullanma: SON })).toBe(
      'Merhaba, Örnek Servis uygulamasına davetlisiniz.\nUygulamayı indirin: https://x.ornek/indir\nTelefon numaranız ve şu kodla girin: 654321\nKod 04.12.2026 tarihine kadar geçerli.',
    );
  });

  it('müşteri daveti indirme linki yoksa satır yok', () => {
    expect(musteriDavetMesaji({ dukkanAdi: 'Örnek Servis', kod: '654321', indirmeLinki: null, sonKullanma: SON })).toBe(
      'Merhaba, Örnek Servis uygulamasına davetlisiniz.\nTelefon numaranız ve şu kodla girin: 654321\nKod 04.12.2026 tarihine kadar geçerli.',
    );
  });

  it('katılma linki', () => {
    expect(katilLinki('https://panel.ornek')).toBe('https://panel.ornek/calisan-katil');
  });
});
