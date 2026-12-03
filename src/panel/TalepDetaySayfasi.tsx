/** Talep detayı: talep kartı, fotoğraf/video, cevaplar ve cevap formu, mesajlaşma, eylemler */
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { talepRepo } from '../data/repo';
import type { TalepMedyasi } from '../data/talep';
import { ARALIK_ETIKETLERI, cevapOzeti, gecerliCevap, TALEP_DURUM_ETIKETLERI, talepEylemleri } from '../domain/talep';
import { formatDayKey } from '../lib/date';
import { openExternal } from '../hooks/useWhatsApp';
import { useQuery } from '../hooks/useQuery';
import { formatDateTime } from '../lib/format';
import { formatPhone } from '../lib/phone';
import { whatsappLink } from '../lib/whatsapp';
import { Button, WhatsAppIcon } from '../ui/Button';
import { useAction, useConfirm } from '../ui/feedback';
import { Card, EmptyState, Loading, Screen, Section } from '../ui/Layout';
import { Plate } from '../ui/Plate';
import { KmSheet } from './KmSheet';
import { RandevuFormu } from './RandevuFormu';
import p from './panel.module.css';
import s from './talep.module.css';
import { TalepCevapFormu } from './TalepCevapFormu';
import { TalepMesajlari } from './TalepMesajlari';
import { DurumEtiketi, useTazele, YalnizBulutta } from './talepOrtak';

export function TalepDetaySayfasi() {
  const t = talepRepo;
  if (!t) return <YalnizBulutta baslik="Talep" />;
  return <Detay />;
}

function Detay() {
  const t = talepRepo!;
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const run = useAction();
  const confirm = useConfirm();
  const [anahtar, tazele] = useTazele();
  const { data: d, loading } = useQuery(() => t.talepDetayi(id), [id, anahtar]);
  const [kmAcik, setKmAcik] = useState(false);
  const [randevuAcik, setRandevuAcik] = useState(false);

  // Açılınca "okundu" işareti (hata kullanıcıyı ilgilendirmez)
  useEffect(() => {
    t.talepOkundu(id).catch(() => undefined);
  }, [id, t]);

  if (loading && !d) return <Screen title="Talep" back><Loading /></Screen>;
  if (!d) return <Screen title="Talep" back><EmptyState title="Talep bulunamadı" /></Screen>;

  const eylem = talepEylemleri(d.talep);
  const gecerli = gecerliCevap(d.cevaplar);

  const isEmrineCevir = async (km?: number) => {
    setKmAcik(false);
    let ieId = '';
    const ok = await run(async () => {
      ieId = await t.talepIsEmrineCevir(d.talep.id, km);
    }, 'İş emri açıldı');
    if (ok) navigate(`/is-emri/${ieId}`);
  };
  const kapat = async () => {
    if (await confirm({ title: 'Talep kapatılsın mı?', message: 'Müşteri ile iş tamamlanmadan kapatılır.', confirmText: 'Kapat' }))
      if (await run(() => t.talepKapat(d.talep.id), 'Talep kapatıldı')) tazele();
  };
  const iptal = async () => {
    if (await confirm({ title: 'Talep iptal edilsin mi?', confirmText: 'İptal et', danger: true }))
      if (await run(() => t.talepIptal(d.talep.id), 'Talep iptal edildi')) tazele();
  };

  return (
    <Screen title="Talep" subtitle={d.arac ? `${d.arac.marka} ${d.arac.model}` : 'Genel soru'} back>
      <div className={p.detay}>
        <div className={p.kart}>
          <Card>
            <div className={s.satir}>
              {d.arac ? <Plate plate={d.arac.plaka} size="sm" /> : <span className={s.genelSoru}>Genel soru</span>}
              <span />
              <DurumEtiketi durum={d.talep.durum} etiket={TALEP_DURUM_ETIKETLERI[d.talep.durum]} />
            </div>
            <p className={s.aciklama}>{d.talep.aciklama}</p>
            <div className={s.etiketler}>
              <span className={s.soluk}>{formatDateTime(d.talep.olusturma)}</span>
              {d.talep.kaynak === 'dukkan' && <span className={s.genelSoru}>Telefonla kaydedildi</span>}
            </div>
          </Card>
          <Card>
            <strong>{d.musteri.ad}</strong>
            <div className={s.soluk}>{formatPhone(d.musteri.telefon)}</div>
            <div className={p.dugmeler}>
              <Button onClick={() => navigate(`/musteri/${d.musteri.id}`)}>Müşteri kaydı</Button>
              <Button onClick={() => (window.location.href = `tel:+${d.musteri.telefon}`)}>Ara</Button>
              {d.musteri.whatsapp && (
                <Button variant="whatsapp" icon={<WhatsAppIcon />} onClick={() => openExternal(whatsappLink(d.musteri.telefon, ''))}>
                  WhatsApp
                </Button>
              )}
            </div>
          </Card>
          <Card>
            <div className={s.liste}>
              {d.talep.isEmriId && (
                <Button variant="primary" onClick={() => navigate(`/is-emri/${d.talep.isEmriId}`)}>
                  İş emrini aç
                </Button>
              )}
              {eylem.isEmrineCevir && (
                <Button variant="primary" onClick={() => setKmAcik(true)}>
                  İş emrine çevir
                </Button>
              )}
              {eylem.isEmrineCevir && d.arac && <Button onClick={() => setRandevuAcik(true)}>Randevu ver</Button>}
              {eylem.kapat && <Button onClick={kapat}>Kapat</Button>}
              {eylem.iptal && (
                <Button variant="ghost" onClick={iptal}>
                  İptal et
                </Button>
              )}
              {!d.talep.isEmriId && !eylem.isEmrineCevir && !eylem.kapat && !eylem.iptal && <span className={s.soluk}>Bu talep kapandı.</span>}
            </div>
          </Card>
        </div>

        <div className={p.sekmeAlani}>
          {d.medya.length > 0 && (
            <Section title="Fotoğraf ve video">
              <MedyaIzgarasi medya={d.medya} />
            </Section>
          )}
          {(d.cevaplar.length > 0 || eylem.cevapla) && (
            <Section title="Cevap">
              <div className={s.liste}>
                {d.cevaplar.map((c) => (
                  <div key={c.id} className={`${s.cevap} ${c === gecerli ? s.cevapGecerli : s.cevapEski}`}>
                    <span className={s.cevapTutar}>{cevapOzeti(c)}</span>
                    {c.not && <span>{c.not}</span>}
                    {c.onerilenGun && (
                      <span className={s.soluk}>
                        Önerilen gün: {formatDayKey(c.onerilenGun)} {c.onerilenAralik ? ARALIK_ETIKETLERI[c.onerilenAralik].toLocaleLowerCase('tr-TR') : ''}
                      </span>
                    )}
                    <span className={s.soluk}>
                      {formatDateTime(c.olusturma)}
                      {c === gecerli ? ' · Geçerli cevap' : ' · Eski cevap'}
                    </span>
                    {c.kabulTarihi && <span className={s.kabul}>Müşteri kabul etti — {formatDateTime(c.kabulTarihi)}</span>}
                  </div>
                ))}
                {eylem.cevapla && (
                  <Card>
                    <TalepCevapFormu talepId={d.talep.id} onGonderildi={tazele} />
                  </Card>
                )}
              </div>
            </Section>
          )}
          <Section title="Mesajlar">
            <Card>
              <TalepMesajlari talepId={d.talep.id} mesajlar={d.mesajlar} onGonderildi={tazele} kapali={d.talep.durum === 'iptal'} />
            </Card>
          </Section>
        </div>
      </div>
      <KmSheet open={kmAcik} onClose={() => setKmAcik(false)} onOnay={isEmrineCevir} />
      {d.arac && (
        <RandevuFormu
          open={randevuAcik}
          onClose={() => setRandevuAcik(false)}
          onKaydedildi={() => {
            setRandevuAcik(false);
            tazele();
          }}
          sabit={{ musteriId: d.musteri.id, musteriAd: d.musteri.ad, aracId: d.arac.id, plaka: d.arac.plaka, talepId: d.talep.id }}
        />
      )}
    </Screen>
  );
}

/** Küçük resimler; dokununca tam ekran. İmzalı adresler 1 saat geçerli. */
function MedyaIzgarasi({ medya }: { medya: TalepMedyasi[] }) {
  const yollar = medya.map((m) => m.yol);
  const { data: adresler } = useQuery(() => talepRepo!.medyaAdresleri(yollar), [yollar.join('|')]);
  const [buyuk, setBuyuk] = useState<TalepMedyasi | null>(null);
  if (!adresler) return <Loading />;
  return (
    <>
      <div className={s.medya}>
        {medya.map((m) => (
          <button key={m.id} type="button" className={s.medyaOge} onClick={() => setBuyuk(m)} aria-label={m.tur === 'foto' ? 'Fotoğrafı büyüt' : 'Videoyu aç'}>
            {m.tur === 'foto' ? <img src={adresler[m.yol]} alt="" loading="lazy" /> : <video src={adresler[m.yol]} muted preload="metadata" />}
          </button>
        ))}
      </div>
      {buyuk && (
        <button type="button" className={s.tamEkran} onClick={() => setBuyuk(null)} aria-label="Kapat">
          {buyuk.tur === 'foto' ? <img src={adresler[buyuk.yol]} alt="Talep fotoğrafı" /> : <video src={adresler[buyuk.yol]} controls autoPlay onClick={(e) => e.stopPropagation()} />}
        </button>
      )}
    </>
  );
}
