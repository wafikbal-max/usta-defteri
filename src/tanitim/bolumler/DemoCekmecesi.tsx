import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CALISAN_SAYILARI, EN_UZUN_NOT, MESLEKLER } from '../../../supabase/functions/demo-talebi/mantik';
import { CheckRow, Field, Select, TextArea, TextInput } from '../../ui/Fields';
import { BOS_FORM, demoIste, type DemoFormu } from '../demoTalebi';
import t from '../tanitim.module.css';
import s from './demo.module.css';

/**
 * "Demo isteyin" çekmecesi. Tarayıcının kendi <dialog>'u: odak içeride kalır, Esc kapatır, kapanınca odak düğmeye döner.
 * Form hep DOM'dadır; yanlışlıkla kapatan ziyaretçinin yazdıkları silinmez.
 */
export function DemoCekmecesi({ acik, kapat }: { acik: boolean; kapat: () => void }) {
  const pencere = useRef<HTMLDialogElement>(null);
  const baslik = useRef<HTMLHeadingElement>(null);
  const bitti = useRef<HTMLParagraphElement>(null);
  const [form, setForm] = useState<DemoFormu>(BOS_FORM);
  const [durum, setDurum] = useState<'bos' | 'gidiyor' | 'gitti'>('bos');
  const [hata, setHata] = useState<{ anahtar: string; mesaj: string } | null>(null);

  useEffect(() => {
    const d = pencere.current;
    if (!d) return;
    if (!acik) {
      if (d.open) d.close();
      return;
    }
    d.showModal();
    // İlk alana değil başlığa: telefonda klavye açılıp formu örtmesin
    baslik.current?.focus();
    const once = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = once;
    };
  }, [acik]);

  // Form kalkınca odak boşa düşmesin
  useEffect(() => {
    if (durum === 'gitti') bitti.current?.focus();
  }, [durum]);

  const yaz = (alan: keyof DemoFormu) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [alan]: e.target.value }));
    setHata(null);
  };

  const gonder = async (e: FormEvent) => {
    e.preventDefault();
    if (durum === 'gidiyor') return;
    setHata(null);
    setDurum('gidiyor');
    const c = await demoIste(form);
    if (c.tamam) {
      setForm(BOS_FORM);
      setDurum('gitti');
    } else {
      setHata(c);
      setDurum('bos');
    }
  };

  const kapandi = () => {
    if (durum === 'gitti') setDurum('bos');
    kapat();
  };

  return (
    <dialog
      ref={pencere}
      className={s.cekmece}
      aria-labelledby="demo-baslik"
      onClose={kapandi}
      onMouseDown={(e) => e.target === e.currentTarget && pencere.current?.close()}
    >
      <div className={s.govde}>
        <header className={s.ust}>
          <h2 id="demo-baslik" ref={baslik} tabIndex={-1}>Demo isteyin</h2>
          <button type="button" className={s.kapat} aria-label="Kapat" onClick={() => pencere.current?.close()}>×</button>
        </header>

        {durum === 'gitti' ? (
          <div className={s.sonuc}>
            <p ref={bitti} tabIndex={-1} role="status">
              <strong>Talebiniz bize ulaştı.</strong> Yazdığınız numaradan sizi arayacağız.
            </p>
            <button type="button" className={`${t.dugme} ${t.lacivert}`} onClick={() => pencere.current?.close()}>Tamam</button>
          </div>
        ) : (
          <form className={s.form} onSubmit={gonder}>
            <p className={s.aciklama}>Numaranızı bırakın, sizi arayıp programı gösterelim.</p>
            <Field label="Adınız soyadınız">
              <TextInput autoComplete="name" required minLength={2} maxLength={100} value={form.adSoyad} onChange={yaz('adSoyad')} />
            </Field>
            <Field label="Dükkânın adı">
              <TextInput autoComplete="organization" required minLength={2} maxLength={100} value={form.dukkanAdi} onChange={yaz('dukkanAdi')} />
            </Field>
            <Field label="Cep telefonu">
              <TextInput
                type="tel" inputMode="tel" autoComplete="tel" placeholder="05XX XXX XX XX" required maxLength={20}
                aria-invalid={hata?.anahtar === 'telefon_gecersiz'} value={form.telefon} onChange={yaz('telefon')}
              />
            </Field>
            <Field label="Şehir">
              <TextInput autoComplete="address-level1" required minLength={2} maxLength={100} value={form.sehir} onChange={yaz('sehir')} />
            </Field>
            <Field label="Ne iş yapıyorsunuz?">
              <Select required value={form.meslek} onChange={yaz('meslek')}>
                <option value="" disabled>Seçin</option>
                {Object.entries(MESLEKLER).map(([k, ad]) => <option key={k} value={k}>{ad}</option>)}
              </Select>
            </Field>
            <Field label="Kaç kişi çalışıyor? (isteğe bağlı)">
              <Select value={form.calisanSayisi} onChange={yaz('calisanSayisi')}>
                <option value="">Belirtmek istemiyorum</option>
                {CALISAN_SAYILARI.map((c) => <option key={c} value={c}>{c} kişi</option>)}
              </Select>
            </Field>
            <Field label="Notunuz (isteğe bağlı)">
              <TextArea rows={3} maxLength={EN_UZUN_NOT} value={form.not} onChange={yaz('not')} />
            </Field>
            <input hidden aria-hidden="true" tabIndex={-1} autoComplete="off" name="webSitesi" value={form.webSitesi} onChange={yaz('webSitesi')} />
            <CheckRow checked={form.kvkk} onChange={(kvkk) => { setForm((f) => ({ ...f, kvkk })); setHata(null); }}>
              <a href="/gizlilik" target="_blank" rel="noopener">Gizlilik metnini</a> okudum. Demo talebim için bilgilerimin
              işlenmesine ve telefonla aranmaya açık rıza veriyorum.
            </CheckRow>
            {hata && <p className={s.hata} role="alert">{hata.mesaj}</p>}
            <button type="submit" className={`${t.dugme} ${t.lacivert}`} disabled={durum === 'gidiyor'}>
              {durum === 'gidiyor' ? 'Gönderiliyor…' : 'Demo iste'}
            </button>
          </form>
        )}
      </div>
    </dialog>
  );
}
