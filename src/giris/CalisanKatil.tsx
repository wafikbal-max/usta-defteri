import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { EN_AZ_SIFRE, epostayiNormallestir } from '../../supabase/functions/calisan-katil/mantik';
import { Button } from '../ui/Button';
import { Field, TextInput } from '../ui/Fields';
import { supabase } from './istemci';
import { calisanHatasiniCevir } from './oturum';
import s from './giris.module.css';

/** Edge Function hata gövdesinden hata anahtarını okur (ör. davet_gecersiz) */
async function hataAnahtari(error: unknown): Promise<string> {
  const yanit = (error as { context?: unknown } | null)?.context;
  if (yanit instanceof Response) {
    try {
      const govde = (await yanit.json()) as { hata?: unknown };
      if (typeof govde?.hata === 'string') return govde.hata;
    } catch {
      /* gövde JSON değil */
    }
  }
  return error instanceof Error ? `${error.name} ${error.message}` : '';
}

/** Girişsiz /calisan-katil: dükkân sahibinin verdiği kodla çalışan hesabı açılır ya da mevcut hesap dükkâna bağlanır. */
export function CalisanKatil() {
  const navigate = useNavigate();
  const [eposta, setEposta] = useState('');
  const [kod, setKod] = useState('');
  const [sifre, setSifre] = useState('');
  const [sifre2, setSifre2] = useState('');
  const [hata, setHata] = useState<string | null>(null);
  const [bekle, setBekle] = useState(false);
  // Bu e-postayla hesap zaten var: yeni şifre değil, mevcut şifre istenir (şifre değişmez)
  const [mevcutHesap, setMevcutHesap] = useState(false);

  if (!supabase) {
    return (
      <div className={s.sayfa}>
        <h1 className={s.baslik}>Çalışan girişi</h1>
        <p className={s.alt}>Bu sayfa yalnız canlı sürümde çalışır.</p>
      </div>
    );
  }
  const istemci = supabase;

  const gonder = async (e: FormEvent) => {
    e.preventDefault();
    if (bekle) return;
    const ep = epostayiNormallestir(eposta);
    if (!ep) return setHata(calisanHatasiniCevir('eposta_gecersiz'));
    if (!/^[0-9]{6}$/.test(kod)) return setHata('Davet kodu 6 rakam olmalı.');
    if (sifre.length < EN_AZ_SIFRE) return setHata(calisanHatasiniCevir('sifre_kisa'));
    if (!mevcutHesap && sifre !== sifre2) return setHata('Şifreler aynı değil.');
    setBekle(true);
    setHata(null);
    try {
      const { error } = await istemci.functions.invoke('calisan-katil', { body: { eposta: ep, kod, sifre } });
      if (error) {
        const anahtar = await hataAnahtari(error);
        if (anahtar === 'sifre_yanlis' && !mevcutHesap) {
          setMevcutHesap(true);
          setSifre('');
          setSifre2('');
        }
        return setHata(calisanHatasiniCevir(anahtar));
      }
      const giris = await istemci.auth.signInWithPassword({ email: ep, password: sifre }).catch(() => ({ error: true }));
      if (giris.error) return setHata('Hesabınız hazır. Giriş ekranından e-posta ve şifrenizle girin.');
      navigate('/', { replace: true });
    } catch (err) {
      setHata(calisanHatasiniCevir(err instanceof Error ? err.message : ''));
    } finally {
      setBekle(false);
    }
  };

  return (
    <div className={s.sayfa}>
      <h1 className={s.baslik}>Çalışan girişi</h1>
      <form className={s.kart} onSubmit={gonder}>
        <p className={s.alt}>Dükkân sahibinin verdiği 6 haneli kodu girin.</p>
        <Field label="E-posta">
          <TextInput type="email" inputMode="email" autoComplete="username" value={eposta} onChange={(e) => setEposta(e.target.value)} required />
        </Field>
        <Field label="Davet kodu">
          <TextInput
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={kod}
            onChange={(e) => setKod(e.target.value.replace(/\D/g, '').slice(0, 6))}
            required
          />
        </Field>
        {mevcutHesap ? (
          <Field label="Mevcut şifreniz" hint="Şifreniz değişmez.">
            <TextInput type="password" autoComplete="current-password" value={sifre} onChange={(e) => setSifre(e.target.value)} required />
          </Field>
        ) : (
          <>
            <Field label="Şifre" hint={`En az ${EN_AZ_SIFRE} karakter. Hesabınız varsa mevcut şifreniz.`}>
              <TextInput type="password" autoComplete="new-password" value={sifre} onChange={(e) => setSifre(e.target.value)} required />
            </Field>
            <Field label="Şifre (tekrar)">
              <TextInput type="password" autoComplete="new-password" value={sifre2} onChange={(e) => setSifre2(e.target.value)} required />
            </Field>
          </>
        )}
        {hata && (
          <div className={s.hata} role="alert">
            {hata}
          </div>
        )}
        <Button type="submit" variant="primary" block disabled={bekle || !eposta || !kod || !sifre || (!mevcutHesap && !sifre2)}>
          Katıl
        </Button>
      </form>
    </div>
  );
}
