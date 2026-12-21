/**
 * Tanıtım sayfasının bütün metni ve örnek verisi.
 *
 * Doğruluk kuralı (tests/tanitimIcerik.test.ts): yapılmamış özellik "yakinda" olarak işaretlenir ve hazır
 * diye anlatılmaz; sayı, yüzde, puan, yorum iddiası yoktur; örnek veri uydurmadır.
 */
import type { Kurus } from '../domain/types';

export type Durum = 'hazir' | 'yakinda';
/** Panoda örnek ekranıyla gösterilen özellikler; diğerleri kısa listede */
export type PanoParcasi = 'isEmri' | 'veresiye' | 'kasa' | 'stok' | 'randevu';

export const ACILIS = {
  baslik: ['Siz tamir edin,', 'müşteriniz telefondan izlesin.'],
  metin: 'wafmobil, oto tamir dükkânının defteridir. İş emri, veresiye, stok ve kasa tek yerde. Müşteriniz WhatsApp’tan gelen linkle aracını izler, teklifi onaylar.',
  not: 'Müşteriniz uygulama indirmez.',
};

export const OZELLIKLER: { baslik: string; metin: string; durum: Durum; parca?: PanoParcasi }[] = [
  { baslik: 'İş emri ve teklif', metin: 'Parçayı ve işçiliği yazın. KDV’yi ve toplamı o hesaplar.', durum: 'hazir', parca: 'isEmri' },
  { baslik: 'Link ile teklif onayı', metin: 'Müşteri fiyatları telefonda görür, onaylar ya da onaylamaz.', durum: 'hazir' },
  { baslik: 'Canlı takip linki', metin: 'Araç hangi aşamada, müşteri linkten bakar.', durum: 'hazir' },
  { baslik: 'Talep ve randevu', metin: 'Telefonla gelen işi yazın, gün verin.', durum: 'hazir', parca: 'randevu' },
  { baslik: 'Veresiye', metin: 'Kimin ne borcu var, ne zaman ödedi.', durum: 'hazir', parca: 'veresiye' },
  { baslik: 'Kasa özeti', metin: 'Bugün ne girdi, ne çıktı.', durum: 'hazir', parca: 'kasa' },
  { baslik: 'Stok ve parçacı', metin: 'Rafta ne kaldı, parçacıya ne borcunuz var.', durum: 'hazir', parca: 'stok' },
  { baslik: 'Fiş ve WhatsApp', metin: 'İş bitince fişi PDF olarak WhatsApp’tan paylaşın.', durum: 'hazir' },
  { baslik: 'Eski programdan aktarma', metin: 'Müşteri ve araç listenizi biz taşırız.', durum: 'hazir' },
  { baslik: 'Çalışan ve yetki', metin: 'Çalışanınız kasayı görsün mü, siz karar verin.', durum: 'hazir' },
  { baslik: 'Müşteri uygulaması', metin: 'Müşterinizin telefonunda araçları, geçmişi ve randevusu.', durum: 'yakinda' },
  { baslik: 'Kampanya ve puan', metin: 'Gelen müşteriye puan, ayda bir kampanya.', durum: 'yakinda' },
  { baslik: 'Bakım ve muayene hatırlatma', metin: 'Zamanı gelince müşteriye kendiliğinden haber gider.', durum: 'yakinda' },
  { baslik: 'Ruhsattan araç kaydı', metin: 'Ruhsatın fotoğrafından araç bilgileri dolar.', durum: 'yakinda' },
];

export const HIKAYE: { saat: string; adim: string; usta: string; musteri: string }[] = [
  { saat: '08:30', adim: 'Kabul', usta: 'Plakayı ve şikâyeti yazarsınız, iş emri açılır.', musteri: 'Aracını bırakır, işine gider.' },
  { saat: '10:05', adim: 'Teklif', usta: 'Parçayı ve işçiliği ekler, teklifi WhatsApp’tan yollarsınız.', musteri: 'Linke dokunur, her kalemi fiyatıyla görür.' },
  { saat: '10:20', adim: 'Onay', usta: 'Kararı iş emrinde görürsünüz, araç “Serviste” olur.', musteri: '“Onaylıyorum” düğmesine basar.' },
  { saat: '11:00', adim: 'Tamir', usta: 'İşinize bakarsınız.', musteri: 'Merak edince sizi aramaz, linke bakar.' },
  { saat: '16:40', adim: 'Hazır', usta: 'Durumu “Hazır” yapar, haber verirsiniz.', musteri: '“Aracınız hazır” mesajını alır, gelir.' },
  { saat: '17:15', adim: 'Tahsilat', usta: 'Parayı alır ya da veresiyeye yazarsınız.', musteri: 'Fişi telefonunda durur.' },
];

export const GECIS = {
  baslik: 'Eski programınızdan geçiş',
  metin: 'Baştan yazmayın, biz taşırız. Progratik’ten telefonu kayıtlı müşterileri ve araçlarını aktarabiliyoruz.',
  adimlar: [
    { baslik: 'Görüşelim', metin: 'Dükkânınıza gelir, nasıl çalıştığınızı dinleriz.' },
    { baslik: 'Taşıyalım', metin: 'Müşteri ve araç listenizi aktarırız.' },
    { baslik: 'Başlayın', metin: 'İlk iş emrini birlikte açarız.' },
  ],
};

export const SSS: { soru: string; cevap: string }[] = [
  { soru: 'Müşterim uygulama indirmek zorunda mı?', cevap: 'Hayır. Takip ve teklif linki telefonun tarayıcısında açılır.' },
  { soru: 'Eski programımdaki kayıtlar ne olacak?', cevap: 'Biz aktarırız. Progratik’ten telefonu kayıtlı müşterileri ve araçlarını taşıyabiliyoruz.' },
  { soru: 'Çalışanım kasayı görür mü?', cevap: 'Dükkân sahibi karar verir. Kasa yetkisi verilmeyen çalışan kasayı ve alış fiyatlarını görmez.' },
  { soru: 'Verilerim güvende mi?', cevap: 'Her dükkân yalnız kendi verisini görür. Veriler Avrupa’daki (Frankfurt) sunucularda durur.' },
  { soru: 'Hangi cihazda çalışır?', cevap: 'Bilgisayar, tablet ve telefonun tarayıcısında; ayrıca Android uygulaması var.' },
];

export const KAPANIS = {
  baslik: 'Dükkânınıza gelelim, birlikte kuralım.',
  /** İletişim bilgisi girilmemişse: ulaşılamayacak bir şeye çağırmayız */
  iletisimsizBaslik: 'Önce siz deneyin.',
};

export const ORNEK_ARAC = { plaka: '42 ABC 123', model: 'Fiat Egea', sikayet: 'Ön frenden ses' };

export const ORNEK_TEKLIF: { id: string; ad: string; qty: number; unitPrice: Kurus; vatRate: number }[] = [
  { id: 'balata', ad: 'Ön fren balatası', qty: 1, unitPrice: 138000, vatRate: 20 },
  { id: 'disk', ad: 'Ön fren diski (çift)', qty: 1, unitPrice: 245000, vatRate: 20 },
  { id: 'hidrolik', ad: 'Fren hidroliği', qty: 1, unitPrice: 32000, vatRate: 20 },
  { id: 'iscilik', ad: 'İşçilik', qty: 1, unitPrice: 150000, vatRate: 20 },
];

/** Panodaki örnek ekranların uydurma verisi */
export const ORNEK_PANO: {
  veresiye: { ad: string; tarih: string; borc: Kurus }[];
  kasa: { giren: Kurus; cikan: Kurus; kalan: Kurus };
  stok: { ad: string; adet: number; az?: boolean }[];
  randevu: { gun: string; ay: string; aralik: string; is: string };
} = {
  veresiye: [
    { ad: 'Örnek Nakliyat', tarih: '3 Aralık', borc: 720000 },
    { ad: 'Ali Örnek', tarih: '9 Aralık', borc: 245000 },
    { ad: 'Ayşe Örnek', tarih: '14 Aralık', borc: 90000 },
  ],
  kasa: { giren: 1845000, cikan: 620000, kalan: 1225000 },
  stok: [
    { ad: 'Yağ filtresi', adet: 14 },
    { ad: 'Ön balata', adet: 2, az: true },
    { ad: 'Buji', adet: 32 },
  ],
  randevu: { gun: '18', ay: 'Aralık', aralik: 'Sabah', is: 'Triger seti değişimi' },
};
