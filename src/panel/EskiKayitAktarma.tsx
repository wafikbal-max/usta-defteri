import { useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AKTARIM_PARCASI, hesapRepo, type AktarimSonucu } from '../data/repo';
import { aktarimPlaniKur, parcala, type AktarimPlani } from '../domain/progratik';
import { FUEL_LABELS, type Fuel } from '../domain/types';
import { useYetki } from '../giris/yetki';
import { dokumSatirlari, TabloHatasi } from '../lib/tabloOku';
import { formatPhone } from '../lib/phone';
import { Button } from '../ui/Button';
import { useConfirm } from '../ui/feedback';
import { EmptyState, Screen, Section } from '../ui/Layout';
import s from './panel.module.css';

/** Önizleme tablosunda en çok bu kadar satır (hepsi yine aktarılır) */
const GOSTERILEN = 100;

type Durum =
  | { tur: 'sec'; hata?: string }
  | { tur: 'okunuyor' }
  | { tur: 'onizleme'; plan: AktarimPlani; dosya: string }
  | { tur: 'aktariliyor'; plan: AktarimPlani; biten: number }
  | { tur: 'bitti'; plan: AktarimPlani; sonuc: AktarimSonucu; hata?: string };

/** Müşteriler → Eski kayıtları aktar: Progratik cari listesinden telefonu olan müşteriler ve araçları. Yalnız sahip. */
export function EskiKayitAktarma() {
  const yetki = useYetki();
  if (!hesapRepo || yetki.demo) {
    return (
      <Screen title="Eski kayıtları aktar" back>
        <EmptyState title="Bu sayfa yalnız canlı sürümde çalışır." />
      </Screen>
    );
  }
  if (yetki.rol !== 'sahip') {
    return (
      <Screen title="Eski kayıtları aktar" back>
        <EmptyState title="Bu sayfayı yalnız dükkân sahibi görür." />
      </Screen>
    );
  }
  return <Aktarma />;
}

function Aktarma() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [d, setD] = useState<Durum>({ tur: 'sec' });

  const dosyaSec = async (e: ChangeEvent<HTMLInputElement>) => {
    const dosya = e.target.files?.[0];
    e.target.value = '';
    if (!dosya) return;
    setD({ tur: 'okunuyor' });
    try {
      const satirlar = await dokumSatirlari(new Uint8Array(await dosya.arrayBuffer()));
      const plan = aktarimPlaniKur(satirlar);
      if (plan.kartSayisi === 0) return setD({ tur: 'sec', hata: 'Dosyada kart bulunamadı. Progratik cari listesini seçin.' });
      setD({ tur: 'onizleme', plan, dosya: dosya.name });
    } catch (err) {
      setD({ tur: 'sec', hata: err instanceof TabloHatasi ? err.message : 'Dosya okunamadı. Excel\'de "CSV" olarak kaydedip tekrar deneyin.' });
    }
  };

  const aktar = async (plan: AktarimPlani) => {
    const evet = await confirm({
      title: 'Aktarılsın mı?',
      message: `${plan.musteriler.length} müşteri ve araçları kaydedilecek. Aynı numarayla kayıtlı müşteri varsa yenisi açılmaz, araç ona eklenir.`,
      confirmText: 'Aktar',
    });
    if (!evet) return;
    const toplam: AktarimSonucu = { yeniMusteri: 0, mevcutMusteri: 0, yeniArac: 0, atlanan: [] };
    let biten = 0;
    setD({ tur: 'aktariliyor', plan, biten });
    try {
      for (const parca of parcala(plan.musteriler, AKTARIM_PARCASI)) {
        const r = await hesapRepo!.eskiKayitlariAktar(parca);
        toplam.yeniMusteri += r.yeniMusteri;
        toplam.mevcutMusteri += r.mevcutMusteri;
        toplam.yeniArac += r.yeniArac;
        toplam.atlanan.push(...r.atlanan);
        biten += parca.length;
        setD({ tur: 'aktariliyor', plan, biten });
      }
      setD({ tur: 'bitti', plan, sonuc: toplam });
    } catch (err) {
      const mesaj = err instanceof Error && err.message ? err.message : 'Bağlantı kesildi.';
      setD({ tur: 'bitti', plan, sonuc: toplam, hata: `${mesaj} Kalanlar için dosyayı tekrar yükleyin: aktarılanlar ikinci kez eklenmez.` });
    }
  };

  return (
    <Screen title="Eski kayıtları aktar" subtitle="Progratik cari listesinden, telefonu olan müşteriler" back>
      {(d.tur === 'sec' || d.tur === 'okunuyor') && (
        <Section>
          <div className={s.aciklama}>
            <p>Progratik'ten aldığınız cari listesini (CSV ya da Excel) seçin. Önce önizleme gelir; onaylamadan hiçbir şey kaydedilmez.</p>
            <p className={s.soluk}>Bu turda telefonu olmayan kartlar alınmaz. Bakiye, TC no ve servis geçmişi aktarılmaz.</p>
          </div>
          {d.tur === 'sec' && d.hata && (
            <p className={s.uyari} role="alert">
              {d.hata}
            </p>
          )}
          <label className={s.dosyaSec}>
            <input type="file" accept=".csv,.txt,.xlsx" onChange={(e) => void dosyaSec(e)} disabled={d.tur === 'okunuyor'} />
            <span>{d.tur === 'okunuyor' ? 'Okunuyor…' : 'Dosya seç'}</span>
          </label>
        </Section>
      )}

      {d.tur === 'onizleme' && <Onizleme plan={d.plan} dosya={d.dosya} aktar={() => void aktar(d.plan)} vazgec={() => setD({ tur: 'sec' })} />}

      {d.tur === 'aktariliyor' && (
        <Section>
          <p className={s.aciklama} role="status" aria-live="polite">
            Aktarılıyor… {d.biten} / {d.plan.musteriler.length} müşteri
          </p>
          <progress className={s.ilerleme} max={d.plan.musteriler.length} value={d.biten} />
        </Section>
      )}

      {d.tur === 'bitti' && (
        <>
          {d.hata && (
            <p className={s.uyari} role="alert">
              {d.hata}
            </p>
          )}
          <div className={s.sayaclar}>
            <Sayac etiket="Yeni müşteri" sayi={d.sonuc.yeniMusteri} renk={s.sayacYesil} />
            <Sayac etiket="Zaten kayıtlıydı" sayi={d.sonuc.mevcutMusteri} renk={s.sayacMavi} />
            <Sayac etiket="Yeni araç" sayi={d.sonuc.yeniArac} renk={s.sayacYesil} />
            <Sayac etiket="Atlanan" sayi={d.sonuc.atlanan.length} renk={d.sonuc.atlanan.length ? s.sayacAmber : undefined} />
          </div>
          {d.sonuc.atlanan.length > 0 && (
            <Section title="Atlananlar">
              <table className={s.tablo}>
                <thead>
                  <tr>
                    <th>Kart kodu</th>
                    <th>Neden</th>
                  </tr>
                </thead>
                <tbody>
                  {d.sonuc.atlanan.map((a, i) => (
                    <tr key={i}>
                      <td className="num">{a.kod || '—'}</td>
                      <td>{a.neden}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>
          )}
          <div className={s.dugmeler}>
            <Button variant="primary" onClick={() => navigate('/musteriler')}>
              Müşterilere dön
            </Button>
            {d.hata && <Button onClick={() => setD({ tur: 'sec' })}>Tekrar yükle</Button>}
          </div>
        </>
      )}
    </Screen>
  );
}

function Sayac({ etiket, sayi, renk }: { etiket: string; sayi: number; renk?: string }) {
  return (
    <div className={`${s.sayac} ${renk ?? ''}`}>
      <span className={s.sayacSayi}>{sayi.toLocaleString('tr-TR')}</span>
      {etiket}
    </div>
  );
}

function aracOzeti(a: AktarimPlani['musteriler'][number]['araclar'][number]): string {
  const ek = [a.marka, a.model, a.yil, a.yakit ? FUEL_LABELS[a.yakit as Fuel] : null].filter(Boolean).join(' ');
  return ek ? `${a.plaka} · ${ek}` : a.plaka;
}

function Onizleme({ plan, dosya, aktar, vazgec }: { plan: AktarimPlani; dosya: string; aktar: () => void; vazgec: () => void }) {
  const aracSayisi = plan.musteriler.reduce((n, m) => n + m.araclar.length, 0);
  const sorunlu = [...plan.alinamayan, ...plan.uyarilar].sort((a, b) => a.satir - b.satir);
  return (
    <>
      <p className={s.soluk}>
        {dosya} · {plan.kartSayisi.toLocaleString('tr-TR')} kart okundu
      </p>
      <div className={s.sayaclar}>
        <Sayac etiket="Müşteri alınacak" sayi={plan.musteriler.length} renk={s.sayacMavi} />
        <Sayac etiket="Araç alınacak" sayi={aracSayisi} renk={s.sayacMavi} />
        <Sayac etiket="Telefonu yok, atlanacak" sayi={plan.telefonsuz} />
        <Sayac etiket="Dikkat" sayi={sorunlu.length} renk={sorunlu.length ? s.sayacAmber : undefined} />
      </div>
      <div className={s.dugmeler}>
        <Button variant="primary" onClick={aktar} disabled={plan.musteriler.length === 0}>
          {plan.musteriler.length.toLocaleString('tr-TR')} müşteriyi aktar
        </Button>
        <Button onClick={vazgec}>Başka dosya seç</Button>
      </div>

      <Section title={plan.musteriler.length > GOSTERILEN ? `Alınacaklar (ilk ${GOSTERILEN})` : 'Alınacaklar'}>
        <table className={s.tablo}>
          <thead>
            <tr>
              <th>Ad</th>
              <th>Telefon</th>
              <th>Araçlar</th>
              <th>Not</th>
            </tr>
          </thead>
          <tbody className={s.duzTablo}>
            {plan.musteriler.slice(0, GOSTERILEN).map((m) => (
              <tr key={m.telefon}>
                <td>
                  <strong>{m.ad}</strong>
                  {m.il && <div className={s.soluk}>{[m.ilce, m.il].filter(Boolean).join(' / ')}</div>}
                </td>
                <td className="num">{formatPhone(m.telefon)}</td>
                <td className={s.soluk}>
                  {m.araclar.length ? m.araclar.map((a) => <div key={a.plaka}>{aracOzeti(a)}</div>) : '—'}
                </td>
                <td className={s.soluk}>{m.not ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      {sorunlu.length > 0 && (
        <Section title="Dikkat">
          <table className={s.tablo}>
            <thead>
              <tr>
                <th>Dosyada satır</th>
                <th>Ne oldu</th>
              </tr>
            </thead>
            <tbody className={s.duzTablo}>
              {sorunlu.map((u, i) => (
                <tr key={i}>
                  <td className="num">{u.satir}</td>
                  <td>{u.neden}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}
    </>
  );
}
