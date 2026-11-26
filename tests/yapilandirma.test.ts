import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const oku = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

describe('yazı tipi yapılandırması', () => {
  it("PWA önbelleğinde Google Fonts girdisi yok (Manrope uygulamayla gelir)", () => {
    expect(oku('vite.config.ts')).not.toMatch(/googleapis|gstatic|google-fonts/);
  });
  it('plaka yazı tipi yalnız kalın (700) dosyası olarak tanımlı', () => {
    const blok = oku('src/styles/tokens.css').match(/@font-face\s*{[^}]*Barlow Condensed[^}]*}/)?.[0] ?? '';
    expect(blok).toMatch(/font-weight:\s*700;/);
  });
});
