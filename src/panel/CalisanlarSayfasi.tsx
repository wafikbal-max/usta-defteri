import { useState } from 'react';
import { genelAdres } from '../lib/genelAdres';
import { hesapRepo, type Calisan, type UretilenDavet } from '../data/repo';
import { useOturum } from '../giris/oturum';
import { useYetki } from '../giris/yetki';
import { useQuery } from '../hooks/useQuery';
import { calisanDavetMesaji, katilLinki } from '../lib/davetMesaji';
import { formatShortDate } from '../lib/format';
import { normalizePhone } from '../lib/phone';
import { whatsappLink } from '../lib/whatsapp';
import { BottomSheet } from '../ui/BottomSheet';
import { Button, WhatsAppIcon } from '../ui/Button';
import { useAction, useConfirm, useToast } from '../ui/feedback';
import { CheckRow, Field, TextInput } from '../ui/Fields';
import { EmptyState, Loading, Screen, Section } from '../ui/Layout';
import s from './panel.module.css';

/** Ayarlar → Çalışanlar: yalnız dükkân sahibi; çalışan davet eder, kasa yetkisini verir/geri alır, çıkarır. */
export function CalisanlarSayfasi() {
  const yetki = useYetki();
  if (!hesapRepo || yetki.demo) {
    return (
      <Screen title="Çalışanlar" back>
        <EmptyState title="Bu sayfa yalnız canlı sürümde çalışır." />
      </Screen>
    );
  }
  if (yetki.rol !== 'sahip') {
    return (
      <Screen title="Çalışanlar" back>
        <EmptyState title="Bu sayfayı yalnız dükkân sahibi görür." />
      </Screen>
    );
  }
  return <CalisanYonetimi />;
}

function CalisanYonetimi() {
  const h = hesapRepo!;
  const run = useAction();
  const confirm = useConfirm();
  const [surum, setSurum] = useState(0);
  const yenile = () => setSurum((n) => n + 1);
  const { data: uyeler, loading } = useQuery(() => h.calisanlariListele(), [surum]);
  const { data: davetler = [] } = useQuery(() => h.calisanDavetleri(), [surum]);
  const [davetAcik, setDavetAcik] = useState(false);

  const guncelle = async (c: Calisan, p: { kasaGorur?: boolean; aktif?: boolean }) => {
    if (await run(() => h.calisanGuncelle(c.kullaniciId, p))) yenile();
  };
  const cikar = async (c: Calisan) => {
    const evet = await confirm({
      title: 'Çalışan çıkarılsın mı?',
      message: `${c.ad} artık dükkâna giremeyecek. Emin misiniz?`,
      confirmText: 'Çıkar',
      danger: true,
    });
    if (evet) await guncelle(c, { aktif: false });
  };
  const iptal = async (id: string) => {
    if (await run(() => h.calisanDavetiniIptalEt(id), 'Davet iptal edildi')) yenile();
  };

  return (
    <Screen
      title="Çalışanlar"
      back
      action={
        <Button variant="primary" onClick={() => setDavetAcik(true)}>
          + Çalışan davet et
        </Button>
      }
    >
      {loading && !uyeler ? (
        <Loading />
      ) : (
        <table className={s.tablo}>
          <thead>
            <tr>
              <th>Ad</th>
              <th>E-posta</th>
              <th>Rol</th>
              <th>Kasayı görsün</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {(uyeler ?? []).map((c) => (
              <tr key={c.kullaniciId} className={c.aktif ? undefined : s.soluk}>
                <td>
                  <strong>{c.ad}</strong>
                  {!c.aktif && <div className={s.soluk}>Çıkarıldı</div>}
                </td>
                <td className={s.soluk}>{c.eposta}</td>
                <td>{c.rol === 'sahip' ? 'Sahip' : 'Çalışan'}</td>
                <td>
                  {c.rol === 'calisan' && c.aktif && (
                    <label className={s.anahtar}>
                      <input type="checkbox" checked={c.kasaGorur} onChange={(e) => void guncelle(c, { kasaGorur: e.target.checked })} />
                      {c.kasaGorur ? 'Evet' : 'Hayır'}
                    </label>
                  )}
                </td>
                <td className={s.sag}>
                  {c.rol === 'calisan' &&
                    (c.aktif ? (
                      <Button small variant="ghost" onClick={() => void cikar(c)}>
                        Çıkar
                      </Button>
                    ) : (
                      <Button small variant="ghost" onClick={() => void guncelle(c, { aktif: true })}>
                        Geri al
                      </Button>
                    ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {davetler.length > 0 && (
        <Section title="Bekleyen davetler">
          <table className={s.tablo}>
            <tbody>
              {davetler.map((d) => (
                <tr key={d.id}>
                  <td>
                    <strong>{d.ad}</strong>
                  </td>
                  <td className={s.soluk}>{d.eposta}</td>
                  <td className={s.soluk}>{formatShortDate(d.sonKullanma)} tarihine kadar</td>
                  <td className={s.sag}>
                    <Button small variant="ghost" onClick={() => void iptal(d.id)}>
                      İptal et
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      <DavetFormu
        open={davetAcik}
        onClose={() => {
          setDavetAcik(false);
          yenile();
        }}
      />
    </Screen>
  );
}

function DavetFormu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const h = hesapRepo!;
  const run = useAction();
  const toast = useToast();
  const oturum = useOturum();
  const dukkanAdi = oturum.tur === 'usta' ? oturum.uyelik.dukkanAdi : '';
  const [ad, setAd] = useState('');
  const [eposta, setEposta] = useState('');
  const [kasa, setKasa] = useState(false);
  const [tel, setTel] = useState('');
  const [sonuc, setSonuc] = useState<UretilenDavet | null>(null);

  const kapat = () => {
    setAd('');
    setEposta('');
    setKasa(false);
    setTel('');
    setSonuc(null);
    onClose();
  };
  const gonder = () =>
    void run(async () => setSonuc(await h.calisanDavetEt({ ad: ad.trim(), eposta: eposta.trim(), kasaGorur: kasa })));

  if (sonuc) {
    const mesaj = calisanDavetMesaji({ dukkanAdi, ad: ad.trim(), kod: sonuc.kod, katilLinki: katilLinki(genelAdres()), sonKullanma: sonuc.sonKullanma });
    const telNo = normalizePhone(tel);
    return (
      <BottomSheet
        open={open}
        title="Davet hazır"
        onClose={kapat}
        footer={
          <Button variant="primary" block onClick={kapat}>
            Tamam
          </Button>
        }
      >
        <p className={s.soluk}>
          {ad.trim()} bu kodla {katilLinki(genelAdres())} adresinden katılır.
        </p>
        <div className={`num ${s.davetKod}`} aria-label="Davet kodu">
          {sonuc.kod.slice(0, 3)} {sonuc.kod.slice(3)}
        </div>
        <p className={s.soluk}>{formatShortDate(sonuc.sonKullanma)} tarihine kadar geçerli. Kapatınca tekrar gösterilmez.</p>
        <Field label="WhatsApp numarası">
          <TextInput type="tel" inputMode="tel" placeholder="05XX XXX XX XX" value={tel} onChange={(e) => setTel(e.target.value)} />
        </Field>
        <div className={s.dugmeler}>
          <Button
            variant="whatsapp"
            icon={<WhatsAppIcon />}
            onClick={() => {
              if (!telNo) return toast('Telefon numarasını yazın.', 'error');
              window.open(whatsappLink(telNo, mesaj), '_blank', 'noopener');
            }}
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
      </BottomSheet>
    );
  }

  return (
    <BottomSheet
      open={open}
      title="Çalışan davet et"
      onClose={kapat}
      onSubmit={gonder}
      footer={
        <Button type="submit" variant="primary" block disabled={!ad.trim() || !eposta.trim()}>
          Kod üret
        </Button>
      }
    >
      <Field label="Ad">
        <TextInput value={ad} onChange={(e) => setAd(e.target.value)} required />
      </Field>
      <Field label="E-posta" hint="Çalışan bu e-postayla giriş yapar.">
        <TextInput type="email" inputMode="email" autoComplete="off" value={eposta} onChange={(e) => setEposta(e.target.value)} required />
      </Field>
      <CheckRow checked={kasa} onChange={setKasa}>
        Kasayı görsün (kasa, gün sonu, kâr, alış fiyatları)
      </CheckRow>
    </BottomSheet>
  );
}
