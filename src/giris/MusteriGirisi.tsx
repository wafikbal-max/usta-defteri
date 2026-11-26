import { useState, type FormEvent } from 'react';
import { EN_AZ_SIFRE, musteriEpostasi, telefonuNormallestir } from '../../supabase/functions/davet-kullan/mantik';
import { Button } from '../ui/Button';
import { Field, Segmented, TextInput } from '../ui/Fields';
import { supabase } from './istemci';
import { musteriHatasiniCevir } from './oturum';
import s from './giris.module.css';

type Sekme = 'ilk' | 'giris';

const HESAP_HAZIR = 'Hesabınız hazır. "Giriş" sekmesinden telefon ve şifrenizle girin.';

/** Müşteri girişi: "İlk giriş" (telefon + davet kodu + yeni şifre) ya da "Giriş" (telefon + şifre). */
export function MusteriGirisi({ geri }: { geri: () => void }) {
  const [sekme, setSekme] = useState<Sekme>('ilk');
  return (
    <div className={s.sayfa}>
      <h1 className={s.baslik}>Müşteri girişi</h1>
      <Segmented<Sekme>
        label="Giriş türü"
        value={sekme}
        onChange={setSekme}
        options={[
          { value: 'ilk', label: 'İlk giriş' },
          { value: 'giris', label: 'Giriş' },
        ]}
      />
      {sekme === 'ilk' ? <IlkGirisFormu /> : <GirisFormu />}
      <Button variant="ghost" block onClick={geri}>
        Geri
      </Button>
    </div>
  );
}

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

function IlkGirisFormu() {
  const [telefon, setTelefon] = useState('');
  const [kod, setKod] = useState('');
  const [sifre, setSifre] = useState('');
  const [sifre2, setSifre2] = useState('');
  const [hata, setHata] = useState<string | null>(null);
  const [bekle, setBekle] = useState(false);
  // Bu numarayla hesap zaten var (sifre_yanlis): yeni şifre değil, tek alanda mevcut şifre istenir
  const [mevcutHesap, setMevcutHesap] = useState(false);

  const gonder = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase || bekle) return;
    const tel = telefonuNormallestir(telefon);
    if (!tel) return setHata(musteriHatasiniCevir('telefon_gecersiz'));
    if (!/^[0-9]{6}$/.test(kod)) return setHata('Davet kodu 6 rakam olmalı.');
    if (sifre.length < EN_AZ_SIFRE) return setHata(musteriHatasiniCevir('sifre_kisa'));
    if (!mevcutHesap && sifre !== sifre2) return setHata('Şifreler aynı değil.');
    setBekle(true);
    setHata(null);
    try {
      const { data, error } = await supabase.functions.invoke<{ eposta?: string }>('davet-kullan', {
        body: { telefon: tel, kod, sifre },
      });
      if (error) {
        const anahtar = await hataAnahtari(error);
        if (anahtar === 'sifre_yanlis' && !mevcutHesap) {
          setMevcutHesap(true);
          setSifre('');
          setSifre2('');
        }
        return setHata(musteriHatasiniCevir(anahtar));
      }
      // Davet kullanıldı (kod artık geçersiz): giriş burada olmazsa "Giriş" sekmesine yönlendir
      const giris = await supabase.auth
        .signInWithPassword({ email: data?.eposta ?? musteriEpostasi(tel), password: sifre })
        .catch(() => ({ error: true }));
      if (giris.error) setHata(HESAP_HAZIR);
    } catch (err) {
      setHata(musteriHatasiniCevir(err instanceof Error ? err.message : ''));
    } finally {
      setBekle(false);
    }
  };

  return (
    <form className={s.kart} onSubmit={gonder}>
      <p className={s.alt}>Ustanızın verdiği 6 haneli kodu girin ve kendinize bir şifre belirleyin.</p>
      <Field label="Telefon">
        <TextInput type="tel" inputMode="tel" autoComplete="tel" placeholder="05XX XXX XX XX" value={telefon} onChange={(e) => setTelefon(e.target.value)} required />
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
          <Field label="Yeni şifre" hint={`En az ${EN_AZ_SIFRE} karakter`}>
            <TextInput type="password" autoComplete="new-password" value={sifre} onChange={(e) => setSifre(e.target.value)} required />
          </Field>
          <Field label="Yeni şifre (tekrar)">
            <TextInput type="password" autoComplete="new-password" value={sifre2} onChange={(e) => setSifre2(e.target.value)} required />
          </Field>
        </>
      )}
      {hata && (
        <div className={s.hata} role="alert">
          {hata}
        </div>
      )}
      <Button type="submit" variant="primary" block disabled={bekle || !telefon || !kod || !sifre || (!mevcutHesap && !sifre2)}>
        {mevcutHesap ? 'Hesabıma bağla' : 'Hesabımı aç'}
      </Button>
    </form>
  );
}

function GirisFormu() {
  const [telefon, setTelefon] = useState('');
  const [sifre, setSifre] = useState('');
  const [hata, setHata] = useState<string | null>(null);
  const [bekle, setBekle] = useState(false);

  const gonder = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase || bekle) return;
    const tel = telefonuNormallestir(telefon);
    if (!tel) return setHata(musteriHatasiniCevir('telefon_gecersiz'));
    setBekle(true);
    setHata(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: musteriEpostasi(tel), password: sifre });
      if (error) setHata(musteriHatasiniCevir(error.message));
    } catch (err) {
      setHata(musteriHatasiniCevir(err instanceof Error ? err.message : ''));
    } finally {
      setBekle(false);
    }
  };

  return (
    <form className={s.kart} onSubmit={gonder}>
      <Field label="Telefon">
        <TextInput type="tel" inputMode="tel" autoComplete="username" placeholder="05XX XXX XX XX" value={telefon} onChange={(e) => setTelefon(e.target.value)} required />
      </Field>
      <Field label="Şifre" hint="Şifrenizi unuttuysanız ustanızdan yeni davet kodu isteyin.">
        <TextInput type="password" autoComplete="current-password" value={sifre} onChange={(e) => setSifre(e.target.value)} required />
      </Field>
      {hata && (
        <div className={s.hata} role="alert">
          {hata}
        </div>
      )}
      <Button type="submit" variant="primary" block disabled={bekle || !telefon || !sifre}>
        Giriş yap
      </Button>
    </form>
  );
}
