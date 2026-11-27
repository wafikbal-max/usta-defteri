/** Davet mesajları (WhatsApp ile gönderilir). Tarih İstanbul saatine göre gg.aa.yyyy. */

function tarih(iso: string): string {
  return new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric' }).format(
    new Date(iso),
  );
}

export function calisanDavetMesaji(g: { dukkanAdi: string; ad: string; kod: string; katilLinki: string; sonKullanma: string }): string {
  return (
    `Merhaba ${g.ad}, ${g.dukkanAdi} sizi Usta Defteri'ne ekledi.\n` +
    `Katılmak için: ${g.katilLinki}\n` +
    `Davet kodu: ${g.kod}\n` +
    `Kod ${tarih(g.sonKullanma)} tarihine kadar geçerli.`
  );
}

export function musteriDavetMesaji(g: { dukkanAdi: string; kod: string; indirmeLinki: string | null; sonKullanma: string }): string {
  return (
    `Merhaba, ${g.dukkanAdi} uygulamasına davetlisiniz.\n` +
    (g.indirmeLinki ? `Uygulamayı indirin: ${g.indirmeLinki}\n` : '') +
    `Telefon numaranız ve şu kodla girin: ${g.kod}\n` +
    `Kod ${tarih(g.sonKullanma)} tarihine kadar geçerli.`
  );
}

export function katilLinki(origin: string): string {
  return `${origin}/calisan-katil`;
}
