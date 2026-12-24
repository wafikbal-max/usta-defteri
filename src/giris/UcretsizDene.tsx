import { useState, type FormEvent } from 'react';
import { Capacitor } from '@capacitor/core';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Button } from '../ui/Button';
import { CheckRow, Field, TextInput } from '../ui/Fields';
import { BOS_DENEME, denemeAc, type DenemeFormu } from './denemeKaydi';
import { supabase } from './istemci';
import { useOturum } from './oturum';
import s from './giris.module.css';

/** Girişsiz /ucretsiz-dene (yalnız web): usta kendi dükkânını açar, 14 gün ücretsiz kullanır. */
export function UcretsizDene() {
  const git = useNavigate();
  const oturum = useOturum();
  const [form, setForm] = useState<DenemeFormu>(BOS_DENEME);
  const [hata, setHata] = useState<string | null>(null);
  const [bekle, setBekle] = useState(false);
  // Dükkân açıldı ama otomatik giriş olmadı: form yeniden gönderilmesin
  const [acildi, setAcildi] = useState(false);

  const oturumAcik =
    oturum.tur === 'usta' || oturum.tur === 'musteri' || oturum.tur === 'dukkan_sec' || (oturum.tur === 'girissiz' && oturum.oturumVar);
  if (Capacitor.isNativePlatform() || oturumAcik) return <Navigate to="/" replace />;

  if (!supabase) {
    return (
      <div className={s.sayfa}>
        <h1 className={s.baslik}>14 gün ücretsiz deneyin</h1>
        <p className={s.alt}>Bu sayfa yalnız canlı sürümde çalışır.</p>
      </div>
    );
  }
  const istemci = supabase;

  if (acildi) {
    return (
      <div className={s.sayfa}>
        <h1 className={s.baslik}>Dükkânınız açıldı</h1>
        <p className={s.alt} role="status">
          E-posta ve şifrenizle <Link to="/giris">Giriş yapın</Link>.
        </p>
      </div>
    );
  }

  const yaz = (alan: keyof DenemeFormu) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [alan]: e.target.value }));
    setHata(null);
  };

  const gonder = async (e: FormEvent) => {
    e.preventDefault();
    if (bekle) return;
    setHata(null);
    setBekle(true);
    const c = await denemeAc(form);
    if (!c.tamam) {
      setHata(c.mesaj);
      setBekle(false);
      return;
    }
    const giris = await istemci.auth
      .signInWithPassword({ email: c.eposta, password: form.sifre })
      .catch(() => ({ error: true }));
    if (giris.error) setAcildi(true);
    else git('/', { replace: true });
  };

  return (
    <div className={s.sayfa}>
      <h1 className={s.baslik}>14 gün ücretsiz deneyin</h1>
      {/* noValidate: hata metinleri sade Türkçe ve tek yerde (denemeKaydi.ts) */}
      <form className={s.kart} onSubmit={gonder} noValidate>
        <p className={s.alt}>Dükkânınız hemen açılır. Kart bilgisi istenmez.</p>
        <Field label="Dükkânın adı">
          <TextInput autoComplete="organization" maxLength={100} required value={form.dukkanAdi} onChange={yaz('dukkanAdi')} />
        </Field>
        <Field label="Adınız soyadınız">
          <TextInput autoComplete="name" maxLength={100} required value={form.adSoyad} onChange={yaz('adSoyad')} />
        </Field>
        <Field label="Cep telefonu">
          <TextInput type="tel" inputMode="tel" autoComplete="tel" placeholder="05XX XXX XX XX" maxLength={20} required value={form.telefon} onChange={yaz('telefon')} />
        </Field>
        <Field label="İl">
          <TextInput autoComplete="address-level1" maxLength={100} required value={form.il} onChange={yaz('il')} />
        </Field>
        <Field label="E-posta">
          <TextInput type="email" inputMode="email" autoComplete="username" required value={form.eposta} onChange={yaz('eposta')} />
        </Field>
        <Field label="Şifre" hint="En az 8 karakter.">
          <TextInput type="password" autoComplete="new-password" required value={form.sifre} onChange={yaz('sifre')} />
        </Field>
        <input hidden aria-hidden="true" tabIndex={-1} autoComplete="off" name="webSitesi" value={form.webSitesi} onChange={yaz('webSitesi')} />
        <CheckRow checked={form.kvkk} onChange={(kvkk) => { setForm((f) => ({ ...f, kvkk })); setHata(null); }}>
          <a href="/gizlilik" target="_blank" rel="noopener">Gizlilik metnini</a> okudum. Deneme hesabım için bilgilerimin
          işlenmesine onay veriyorum.
        </CheckRow>
        {hata && <div className={s.hata} role="alert">{hata}</div>}
        <Button type="submit" variant="primary" block disabled={bekle}>
          {bekle ? 'Açılıyor…' : 'Denemeyi başlat'}
        </Button>
      </form>
      <p className={s.alt}>Hesabınız var mı? <Link to="/giris">Giriş yap</Link></p>
    </div>
  );
}
