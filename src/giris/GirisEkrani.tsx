import { Capacitor } from '@capacitor/core';
import { useState, type FormEvent } from 'react';
import { Button } from '../ui/Button';
import { Field, TextInput } from '../ui/Fields';
import { supabase } from './istemci';
import { girisHatasiniCevir, useOturum } from './oturum';
import s from './giris.module.css';

/** Giriş: Capacitor'da önce "Müşteriyim / Ustayım"; web'de doğrudan usta girişi. */
export function GirisEkrani({ uyari, oturumVar }: { uyari?: string; oturumVar?: boolean }) {
  const { yeniden, cikis } = useOturum();
  const uygulamaMi = Capacitor.isNativePlatform();
  const [secim, setSecim] = useState<'usta' | 'musteri' | null>(uygulamaMi ? null : 'usta');

  // Oturum açık ama yüklenemedi ya da hesap dükkâna bağlı değil: tekrar dene ya da çıkış yap
  if (oturumVar) {
    return (
      <div className={s.sayfa}>
        <h1 className={s.baslik}>Usta Defteri</h1>
        {uyari && <div className={s.uyari}>{uyari}</div>}
        <Button variant="primary" block onClick={() => void yeniden()}>
          Tekrar dene
        </Button>
        <Button block onClick={() => void cikis()}>
          Çıkış yap
        </Button>
      </div>
    );
  }

  if (secim === null) {
    return (
      <div className={s.sayfa}>
        <h1 className={s.baslik}>Usta Defteri</h1>
        <div className={s.liste}>
          <Button variant="primary" block onClick={() => setSecim('musteri')}>
            Müşteriyim
          </Button>
          <Button variant="secondary" block onClick={() => setSecim('usta')}>
            Ustayım
          </Button>
        </div>
      </div>
    );
  }

  if (secim === 'musteri') {
    // Müşteri girişi (davet kodu) Task 9'da gelir
    return (
      <div className={s.sayfa}>
        <h1 className={s.baslik}>Müşteri girişi</h1>
        <p className={s.alt}>Çok yakında.</p>
        <Button block onClick={() => setSecim(null)}>
          Geri
        </Button>
      </div>
    );
  }

  return (
    <div className={s.sayfa}>
      <h1 className={s.baslik}>Usta girişi</h1>
      {uyari && <div className={s.uyari}>{uyari}</div>}
      <UstaFormu />
      {uygulamaMi ? (
        <Button variant="ghost" block onClick={() => setSecim(null)}>
          Geri
        </Button>
      ) : (
        <p className={s.alt}>Müşteri misiniz? Uygulamayı indirin.</p>
      )}
    </div>
  );
}

function UstaFormu() {
  const [eposta, setEposta] = useState('');
  const [sifre, setSifre] = useState('');
  const [hata, setHata] = useState<string | null>(null);
  const [bekle, setBekle] = useState(false);

  const gonder = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase || bekle) return;
    setBekle(true);
    setHata(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: eposta.trim(), password: sifre });
      if (error) setHata(girisHatasiniCevir(error.message));
    } catch (err) {
      setHata(girisHatasiniCevir(err instanceof Error ? err.message : ''));
    } finally {
      setBekle(false);
    }
  };

  return (
    <form className={s.kart} onSubmit={gonder}>
      <Field label="E-posta">
        <TextInput type="email" autoComplete="username" value={eposta} onChange={(e) => setEposta(e.target.value)} required />
      </Field>
      <Field label="Şifre">
        <TextInput type="password" autoComplete="current-password" value={sifre} onChange={(e) => setSifre(e.target.value)} required />
      </Field>
      {hata && (
        <div className={s.hata} role="alert">
          {hata}
        </div>
      )}
      <Button type="submit" variant="primary" block disabled={bekle || !eposta || !sifre}>
        Giriş yap
      </Button>
    </form>
  );
}
