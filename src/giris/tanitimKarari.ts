export function tanitimGosterilsinMi(d: {
  yerelUygulama: boolean;
  yol: string;
  oturumVar?: boolean;
  uyari?: string;
}): boolean {
  return !d.yerelUygulama && d.yol === '/' && !d.oturumVar && !d.uyari;
}
