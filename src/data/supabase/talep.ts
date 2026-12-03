/** TalepRepo'nun Supabase uygulaması: talep.sql / islemler.sql fonksiyonları ve `talep-medya` Storage bucket'ı. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { fotografiKucult, VIDEO_EN_UZUN_SANIYE, videoSuresi } from '../../lib/resimKucult';
import { cevapGirdisiniDogrula } from '../ortak/dogrulama';
import type { TalepRepo } from '../talep';
import { RepoError } from '../types';
import { sqlHatasiniCevir, sunucuReddettiMi, type RpcIstemcisi } from './rpc';

export const MEDYA_KOVASI = 'talep-medya';
export const IMZALI_ADRES_SANIYE = 3600;

/** Storage portu: üretimde supabase-js, testte sahte */
export interface DepolamaIstemcisi {
  yukle(yol: string, veri: Blob, icerikTuru: string): Promise<void>;
  sil(yol: string): Promise<void>;
  imzaliAdresler(yollar: string[], saniye: number): Promise<Record<string, string>>;
}

/** Yüklemeye hazır medya: tür, veri, içerik türü, uzantı */
export interface HazirMedya {
  tur: 'foto' | 'video';
  veri: Blob;
  icerikTuru: string;
  uzanti: string;
}

const VIDEO_UZANTILARI: Record<string, string> = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' };

/** Tarayıcıda: fotoğrafı 1600 px JPEG'e küçültür, videonun süresini denetler */
export async function medyaHazirla(dosya: File): Promise<HazirMedya> {
  if (dosya.type.startsWith('image/')) {
    return { tur: 'foto', veri: await fotografiKucult(dosya), icerikTuru: 'image/jpeg', uzanti: 'jpg' };
  }
  const uzanti = VIDEO_UZANTILARI[dosya.type];
  if (!uzanti) throw new RepoError('Yalnız fotoğraf ya da video eklenebilir.');
  if ((await videoSuresi(dosya)) > VIDEO_EN_UZUN_SANIYE + 0.5) throw new RepoError('Video en çok 30 saniye olabilir.');
  return { tur: 'video', veri: dosya, icerikTuru: dosya.type, uzanti };
}

export function supabaseDepolama(client: SupabaseClient): DepolamaIstemcisi {
  const kova = () => client.storage.from(MEDYA_KOVASI);
  return {
    async yukle(yol, veri, icerikTuru) {
      const { error } = await kova().upload(yol, veri, { contentType: icerikTuru, upsert: false });
      if (error) throw sqlHatasiniCevir(error.message);
    },
    async sil(yol) {
      await kova().remove([yol]);
    },
    async imzaliAdresler(yollar, saniye) {
      if (yollar.length === 0) return {};
      const { data, error } = await kova().createSignedUrls(yollar, saniye);
      if (error) throw sqlHatasiniCevir(error.message);
      const sonuc: Record<string, string> = {};
      for (const s of data ?? []) if (s.path && s.signedUrl) sonuc[s.path] = s.signedUrl;
      return sonuc;
    },
  };
}

export function createTalepRepo(
  rpc: RpcIstemcisi,
  depolama: DepolamaIstemcisi,
  dukkanId: string,
  hazirla: (dosya: File) => Promise<HazirMedya> = medyaHazirla,
): TalepRepo {
  const bos = async (fn: string, args: Record<string, unknown>) => {
    await rpc.cagir(fn, args);
  };
  return {
    talepSayilari: () => rpc.cagir('talep_sayilari', { p_dukkan: dukkanId }),
    talepleriListele: (q) => rpc.cagir('talepleri_listele', { p_dukkan: dukkanId, p_sorgu: q }),
    talepDetayi: (talepId) => rpc.cagir('talep_detay', { p_talep: talepId }),
    talepOkundu: (talepId) => bos('talep_okundu', { p_talep: talepId }),
    async talepCevapla(talepId, g) {
      const c = cevapGirdisiniDogrula(g);
      await rpc.cagir('talep_cevapla', {
        p_talep: talepId,
        p_tur: c.tur,
        p_tutar: c.tutar ?? null,
        p_alt: c.altTutar ?? null,
        p_ust: c.ustTutar ?? null,
        p_not: c.not ?? null,
        p_gun: c.onerilenGun ?? null,
        p_aralik: c.onerilenAralik ?? null,
      });
    },
    async talepMesajYaz(talepId, metin) {
      const m = metin.trim();
      if (!m) throw new RepoError('Mesaj metni boş olamaz.');
      if (m.length > 2000) throw new RepoError('Mesaj çok uzun.');
      await rpc.cagir('talep_mesaj_yaz', { p_talep: talepId, p_metin: m });
    },
    talepKapat: (talepId) => bos('talep_kapat', { p_talep: talepId }),
    talepIptal: (talepId) => bos('talep_iptal', { p_talep: talepId }),
    talepAcDukkan: (g) =>
      rpc.cagir('talep_ac_dukkan', {
        p_dukkan: dukkanId,
        p_musteri: g.musteriId,
        p_arac: g.aracId,
        p_tur: g.tur,
        p_aciklama: g.aciklama.trim(),
      }),
    talepIsEmrineCevir: (talepId, km) => rpc.cagir('talepten_is_emri_ac', { p_talep: talepId, p_km: km ?? null }),
    medyaAdresleri: (yollar) => depolama.imzaliAdresler(yollar, IMZALI_ADRES_SANIYE),
    async medyaYukle(talepId, dosya) {
      const m = await hazirla(dosya);
      const yol = `${dukkanId}/${talepId}/${crypto.randomUUID()}.${m.uzanti}`;
      await depolama.yukle(yol, m.veri, m.icerikTuru);
      try {
        await rpc.cagir('talep_medya_ekle', { p_talep: talepId, p_tur: m.tur, p_yol: yol });
      } catch (e) {
        // Kayıt reddedildi (sınır, yetki): yetim dosya kalmasın. Bağlantı hatasında kayıt sunucuda yazılmış olabilir:
        // dosya silinmez (en kötü ihtimalle kayıtsız bir dosya kalır; kayıt dosyasız kalmaz).
        if (sunucuReddettiMi(e)) await depolama.sil(yol).catch(() => undefined);
        throw e;
      }
    },
    medyaKullanimi: () => rpc.cagir('medya_kullanimi', { p_dukkan: dukkanId }),

    randevuSayilari: () => rpc.cagir('randevu_sayilari', { p_dukkan: dukkanId }),
    bekleyenRandevuIstekleri: () => rpc.cagir('bekleyen_randevu_istekleri', { p_dukkan: dukkanId }),
    randevulariListele: (baslangic, bitis) =>
      rpc.cagir('randevulari_listele', { p_dukkan: dukkanId, p_baslangic: baslangic, p_bitis: bitis }),
    randevuDoluluk: (baslangic, bitis) =>
      rpc.cagir('randevu_doluluk_listesi', { p_dukkan: dukkanId, p_baslangic: baslangic, p_bitis: bitis }),
    randevuOnayla: (id) => bos('randevu_onayla', { p_randevu: id }),
    randevuBaskaZamanOner: (id, gun, aralik) => bos('randevu_baska_zaman_oner', { p_randevu: id, p_gun: gun, p_aralik: aralik }),
    randevuGelmedi: (id) => bos('randevu_gelmedi', { p_randevu: id }),
    randevuIptal: (id) => bos('randevu_iptal', { p_randevu: id }),
    randevudanIsEmriAc: (id, km) => rpc.cagir('randevudan_is_emri_ac', { p_randevu: id, p_km: km ?? null }),
    randevuOlusturDukkan: (g) =>
      rpc.cagir('randevu_olustur_dukkan', {
        p_dukkan: dukkanId,
        p_musteri: g.musteriId,
        p_arac: g.aracId,
        p_gun: g.gun,
        p_aralik: g.aralik,
        p_talep: g.talepId ?? null,
        p_not: g.not?.trim() || null,
      }),
    randevuAyarlari: () => rpc.cagir('randevu_ayarlari', { p_dukkan: dukkanId }),
    randevuAyarlariniGuncelle: (a) => bos('randevu_ayarlarini_guncelle', { p_dukkan: dukkanId, p_bilgi: a }),
  };
}
