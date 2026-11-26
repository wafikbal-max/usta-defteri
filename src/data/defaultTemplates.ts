import type { TemplateKey } from '../domain/types';

/**
 * Varsayılan WhatsApp şablonları. Usta Ayarlar'dan değiştirebilir.
 * Kullanılabilen alanlar: {musteri} {plaka} {tutar} {bakiye} {is_ozeti} {dukkan} {link}
 * {link}: iş emrinin müşteri takip bağlantısı (3. aşama).
 */
export const DEFAULT_TEMPLATES: { key: TemplateKey; title: string; body: string }[] = [
  {
    key: 'arac_hazir',
    title: 'Aracınız hazır',
    body:
      'Merhaba {musteri}, {plaka} plakalı aracınız hazır.\n' +
      'Yapılan iş: {is_ozeti}\n' +
      'Tutar: {tutar}\n' +
      'Servis fişi ve aracınızın durumu: {link}\n' +
      'Teslim almak için bekliyoruz.\n{dukkan}',
  },
  {
    key: 'durum_guncelleme',
    title: 'Durum bilgisi',
    body: 'Merhaba {musteri}, {plaka} plakalı aracınız üzerinde çalışmamız sürüyor.\nŞu ana kadar: {is_ozeti}\nBitince haber vereceğiz.\n{dukkan}',
  },
  {
    key: 'teklif_onay',
    title: 'Onay isteği',
    body:
      'Merhaba {musteri}, {plaka} plakalı aracınız için yapılması gerekenler:\n' +
      '{is_ozeti}\n' +
      'Toplam: {tutar} (KDV dahil)\n' +
      'Aşağıdaki bağlantıdan inceleyip tek dokunuşla onaylayabilirsiniz:\n' +
      '{link}\n{dukkan}',
  },
  {
    key: 'parca_geldi',
    title: 'Parça geldi',
    body: 'Merhaba {musteri}, {plaka} plakalı aracınız için beklediğimiz parça geldi. Aracınızı getirebilirsiniz.\n{dukkan}',
  },
  {
    key: 'bakim_hatirlatma',
    title: 'Bakım hatırlatma',
    body:
      'Merhaba {musteri}, {plaka} plakalı aracınızın bakım zamanı yaklaştı. ' +
      'Uygun olduğunuz günü yazarsanız sıranızı ayarlayalım.\n{dukkan}',
  },
  {
    key: 'borc_hatirlatma',
    title: 'Borç hatırlatma',
    body:
      'Merhaba {musteri}, {dukkan} olarak küçük bir hatırlatma: güncel hesabınız {bakiye}. ' +
      'Uygun olduğunuzda ödeme yapabilirsiniz. Teşekkür ederiz.',
  },
];

/** Şablon düzenleme ekranındaki canlı önizleme için örnek değerler */
export const SAMPLE_TEMPLATE_VARS = {
  musteri: 'Ahmet Yılmaz',
  plaka: '34 ABC 123',
  tutar: '4.620 ₺',
  bakiye: '7.200 ₺',
  is_ozeti: 'Motor yağı, yağ filtresi, hava filtresi',
  dukkan: 'Yıldız Oto Servis',
  link: 'https://usta-defteri.app/takip/ornek-baglanti',
};

/**
 * 1. ve 2. aşamadaki varsayılan metinler. Şema geçişinde (sürüm 3) usta
 * şablonu hiç değiştirmediyse (metin bunlarla birebir aynıysa) yeni
 * {link}'li metne güncellenir; değiştirdiyse dokunulmaz.
 */
export const LEGACY_TEMPLATE_BODIES: Partial<Record<TemplateKey, string>> = {
  arac_hazir:
    'Merhaba {musteri}, {plaka} plakalı aracınız hazır.\n' +
    'Yapılan iş: {is_ozeti}\n' +
    'Tutar: {tutar}\n' +
    'Teslim almak için bekliyoruz.\n{dukkan}',
  teklif_onay:
    'Merhaba {musteri}, {plaka} plakalı aracınız için yapılması gerekenler:\n' +
    '{is_ozeti}\n' +
    'Toplam: {tutar} (KDV dahil)\n' +
    'Onaylıyorsanız bu mesaja "EVET" yazmanız yeterli.\n{dukkan}',
};
