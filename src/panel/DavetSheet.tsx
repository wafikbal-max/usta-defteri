import { useMemo, useState } from 'react';
import { hesapRepo, type UretilenDavet } from '../data/repo';
import type { Customer } from '../domain/types';
import { useOturum } from '../giris/oturum';
import { musteriDavetMesaji } from '../lib/davetMesaji';
import { formatShortDate } from '../lib/format';
import { musteriQrMetni, qrSvg } from '../lib/qr';
import { whatsappLink } from '../lib/whatsapp';
import { BottomSheet } from '../ui/BottomSheet';
import { Button, WhatsAppIcon } from '../ui/Button';
import { useAction, useToast } from '../ui/feedback';
import s from './panel.module.css';

const UYGULAMA_LINKI = ((import.meta.env.VITE_UYGULAMA_LINKI as string | undefined) ?? '').trim() || null;

/** "Uygulamaya davet et" düğmesi + sheet. Yalnız bulutta (hesapRepo varken) çizilir. */
export function DavetDugmesi({ customer, block }: { customer: Customer; block?: boolean }) {
  const [acik, setAcik] = useState(false);
  if (!hesapRepo) return null;
  return (
    <>
      <Button block={block} onClick={() => setAcik(true)}>
        Uygulamaya davet et
      </Button>
      <DavetSheet open={acik} customer={customer} onClose={() => setAcik(false)} />
    </>
  );
}

/**
 * Müşteriye uygulama davet kodu üretir; WhatsApp, kopyala ve (uygulama linki tanımlıysa) QR.
 * Kod yalnız bu açılışta görünür ve mesaj kaydına yazılmaz (gizli kalır).
 */
export function DavetSheet({ open, customer, onClose }: { open: boolean; customer: Customer; onClose: () => void }) {
  const run = useAction();
  const toast = useToast();
  const oturum = useOturum();
  const dukkanAdi = oturum.tur === 'usta' ? oturum.uyelik.dukkanAdi : '';
  const [davet, setDavet] = useState<UretilenDavet | null>(null);

  const kapat = () => {
    setDavet(null);
    onClose();
  };
  const uret = () => void run(async () => setDavet(await hesapRepo!.musteriDavetiOlustur(customer.id)));
  const mesaj = davet ? musteriDavetMesaji({ dukkanAdi, kod: davet.kod, indirmeLinki: UYGULAMA_LINKI, sonKullanma: davet.sonKullanma }) : '';
  const qr = useMemo(() => (davet && UYGULAMA_LINKI ? qrSvg(musteriQrMetni(UYGULAMA_LINKI, davet.kod)) : null), [davet]);

  return (
    <BottomSheet
      open={open}
      title="Uygulamaya davet"
      onClose={kapat}
      footer={
        davet ? (
          <Button variant="primary" block onClick={kapat}>
            Tamam
          </Button>
        ) : (
          <Button variant="primary" block onClick={uret}>
            Kod üret
          </Button>
        )
      }
    >
      {!davet ? (
        <p className={s.soluk}>
          {customer.name} için 6 haneli giriş kodu üretilir. Yeni kod eskisini geçersiz kılar.
        </p>
      ) : (
        <>
          <div className={`num ${s.davetKod}`} aria-label="Davet kodu">
            {davet.kod.slice(0, 3)} {davet.kod.slice(3)}
          </div>
          <p className={s.soluk}>{formatShortDate(davet.sonKullanma)} tarihine kadar geçerli. Kapatınca tekrar gösterilmez.</p>
          <div className={s.dugmeler}>
            <Button
              variant="whatsapp"
              icon={<WhatsAppIcon />}
              onClick={() => window.open(whatsappLink(customer.phone, mesaj), '_blank', 'noopener')}
            >
              WhatsApp ile gönder
            </Button>
            <Button
              onClick={() =>
                void navigator.clipboard?.writeText(mesaj).then(
                  () => toast('Kopyalandı'),
                  () => toast('Kopyalanamadı.', 'error'),
                )
              }
            >
              Kopyala
            </Button>
          </div>
          {qr ? (
            <div className={s.qrKart} aria-label="Davet QR kodu" dangerouslySetInnerHTML={{ __html: qr }} />
          ) : (
            <p className={s.soluk}>QR için uygulama linki henüz tanımlı değil.</p>
          )}
        </>
      )}
    </BottomSheet>
  );
}
