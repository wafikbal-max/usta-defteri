/** Şablonlarda kullanılabilen değişkenler */
export const TEMPLATE_VARIABLES = [
  { key: 'musteri', label: 'Müşteri adı' },
  { key: 'plaka', label: 'Plaka' },
  { key: 'tutar', label: 'İş tutarı' },
  { key: 'bakiye', label: 'Toplam borç' },
  { key: 'is_ozeti', label: 'Yapılan iş' },
  { key: 'dukkan', label: 'Dükkan adı' },
  { key: 'link', label: 'Bağlantı' },
] as const;

export type TemplateVarKey = (typeof TEMPLATE_VARIABLES)[number]['key'];
export type TemplateVars = Partial<Record<TemplateVarKey, string>>;

/**
 * Şablondaki {musteri}, {plaka} ... alanlarını doldurur.
 * Değeri verilmeyen bilinen alanlar boş metinle değiştirilir.
 * Tanınmayan {xyz} alanlarına dokunulmaz (usta yanlış yazdıysa görsün diye).
 */
export function fillTemplate(body: string, vars: TemplateVars): string {
  const known = new Set<string>(TEMPLATE_VARIABLES.map((v) => v.key));
  return body.replace(/\{([a-z_]+)\}/g, (match, key: string) => {
    if (!known.has(key)) return match;
    return vars[key as TemplateVarKey] ?? '';
  });
}
