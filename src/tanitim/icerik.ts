/**
 * Tanıtım sayfasının bütün metni ve örnek verisi.
 *
 * Doğruluk kuralı (tests/tanitimIcerik.test.ts): yapılmamış özellik "yakinda" olarak işaretlenir ve hazır
 * diye anlatılmaz; sayı, yüzde, puan, yorum iddiası yoktur; örnek veri uydurmadır.
 */
import type { Kurus } from '../domain/types';

export type Durum = 'hazir' | 'yakinda';

export const OZELLIKLER: { baslik: string; metin: string; durum: Durum }[] = [
  { baslik: 'İş emri ve teklif', metin: 'Aracı kabul edin, parça ve işçiliği yazın; KDV ve toplam kendiliğinden çıkar.', durum: 'hazir' },
  { baslik: 'Link ile teklif onayı', metin: 'Müşteriniz teklifi telefonda açar, her kalemi fiyatıyla görür; onaylar ya da onaylamaz.', durum: 'hazir' },
  { baslik: 'Canlı takip linki', metin: 'Araç hangi aşamada, müşteriniz uygulama indirmeden görür.', durum: 'hazir' },
  { baslik: 'Talep ve randevu', metin: 'Telefonla gelen işi kaydedin, sabah ya da öğleden sonraya randevu verin.', durum: 'hazir' },
  { baslik: 'Veresiye', metin: 'Kimin ne kadar borcu var, ne zaman ödedi; defter kaybolmaz.', durum: 'hazir' },
  { baslik: 'Kasa özeti', metin: 'Günün, haftanın, ayın girişi ve çıkışı tek bakışta.', durum: 'hazir' },
  { baslik: 'Stok ve parçacı', metin: 'Raftaki parça ve parçacıya olan borcunuz hep güncel.', durum: 'hazir' },
  { baslik: 'Fiş ve WhatsApp', metin: 'İş bitince fişi PDF olarak hazırlayın, WhatsApp’tan müşterinizle paylaşın.', durum: 'hazir' },
  { baslik: 'Eski programdan aktarma', metin: 'Eski programınızdaki müşteri ve araçları biz taşırız.', durum: 'hazir' },
  { baslik: 'Çalışan ve yetki', metin: 'Çalışanınızı ekleyin; kasayı görüp görmeyeceğine siz karar verin.', durum: 'hazir' },
  { baslik: 'Müşteri uygulaması', metin: 'Dükkânınız müşterinizin telefonunda: araçları, geçmişi, randevusu ve bildirimleri.', durum: 'yakinda' },
  { baslik: 'Kampanya ve puan', metin: 'Gelen müşteriye puan, ayda bir kampanya; müşteri geri gelsin.', durum: 'yakinda' },
  { baslik: 'Bakım ve muayene hatırlatma', metin: 'Yağ bakımı, muayene ve sigorta zamanı gelince müşteriniz hatırlatılır.', durum: 'yakinda' },
  { baslik: 'Ruhsattan araç kaydı', metin: 'Ruhsatın fotoğrafını çekin, araç bilgileri kendiliğinden dolsun.', durum: 'yakinda' },
];

export const HIKAYE: { saat: string; adim: string; usta: string; musteri: string }[] = [
  { saat: '08:30', adim: 'Kabul', usta: 'Plakayı yazar, şikâyeti not eder. İş emri açılır.', musteri: 'WhatsApp’tan takip linki gelir: “Aracınız kabul edildi.”' },
  { saat: '10:05', adim: 'Teklif', usta: 'Parça ve işçiliği ekler, teklifi linkle gönderir.', musteri: 'Teklifi telefonda açar, her kalemi fiyatıyla görür.' },
  { saat: '10:20', adim: 'Onay', usta: 'Müşterinin kararı iş emrinde görünür, araç “Serviste” durumuna geçer.', musteri: 'Teklifi onaylar ya da onaylamaz; kararı ustaya hemen ulaşır.' },
  { saat: '11:00', adim: 'Tamir', usta: 'İşe başlar. Kimseye “ne durumda” diye açıklama yapmaz.', musteri: 'Linke baktığında aracın serviste olduğunu görür.' },
  { saat: '16:40', adim: 'Hazır', usta: 'İşi bitirir, durumu “Hazır” yapar.', musteri: '“Aracınız hazır” mesajıyla dükkâna gelir.' },
  { saat: '17:15', adim: 'Tahsilat', usta: 'Ödemeyi alır ya da veresiyeye yazar. Fiş WhatsApp’tan gider.', musteri: 'Fişi telefonunda saklar; ne yapıldığı kayıtlıdır.' },
];

export const KARSILASTIRMA: { defter: string; usta: string }[] = [
  { defter: 'Veresiye sayfası yırtılır, kimin ne borcu var unutulur.', usta: 'Her borç ve ödeme tarihiyle kayıtlı; toplam kendiliğinden hesaplanır.' },
  { defter: 'Geçen yıl gelen müşterinin aracına ne yapıldığını kimse hatırlamaz.', usta: 'Plakayı yazın, aracın bütün geçmişi önünüzde.' },
  { defter: 'Gün boyu “Arabam ne zaman hazır?” telefonu gelir.', usta: 'Müşteriniz takip linkinden kendisi bakar.' },
];

export const SSS: { soru: string; cevap: string }[] = [
  { soru: 'Müşterim uygulama indirmek zorunda mı?', cevap: 'Hayır. Takip ve teklif linki telefonun tarayıcısında açılır.' },
  { soru: 'Eski programımdaki kayıtlar ne olacak?', cevap: 'Biz aktarırız. Progratik’ten telefonu kayıtlı müşterileri ve araçlarını taşıyabiliyoruz.' },
  { soru: 'Çalışanım kasayı görür mü?', cevap: 'Dükkân sahibi karar verir. Kasa yetkisi verilmeyen çalışan kasayı ve alış fiyatlarını görmez.' },
  { soru: 'Verilerim güvende mi?', cevap: 'Her dükkân yalnız kendi verisini görür. Veriler Avrupa’daki (Frankfurt) sunucularda durur.' },
  { soru: 'Hangi cihazda çalışır?', cevap: 'Bilgisayar, tablet ve telefonun tarayıcısında; ayrıca Android uygulaması var.' },
];

export const KAPANIS = {
  baslik: 'Dükkânınıza gelelim, birlikte kuralım.',
  metin: 'Kayıtlarınıza birlikte bakalım, ilk iş emrini sizinle açalım.',
};

export const ORNEK_ARAC = { plaka: '42 ABC 123', model: 'Fiat Egea' };

export const ORNEK_TEKLIF: { id: string; ad: string; qty: number; unitPrice: Kurus; vatRate: number }[] = [
  { id: 'balata', ad: 'Ön fren balatası', qty: 1, unitPrice: 138000, vatRate: 20 },
  { id: 'disk', ad: 'Ön fren diski (çift)', qty: 1, unitPrice: 245000, vatRate: 20 },
  { id: 'hidrolik', ad: 'Fren hidroliği', qty: 1, unitPrice: 32000, vatRate: 20 },
  { id: 'iscilik', ad: 'İşçilik', qty: 1, unitPrice: 150000, vatRate: 20 },
];
