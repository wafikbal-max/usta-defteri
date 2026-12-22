import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { hesapRepo, repo, talepRepo, type ShopPatch } from '../../data/repo';
import { MEDYA_ALANI_MB, medyaAlaniOzeti } from '../../domain/talep';
import { SAMPLE_TEMPLATE_VARS } from '../../data/defaultTemplates';
import type { MessageTemplate } from '../../domain/types';
import { useQuery } from '../../hooks/useQuery';
import { fillTemplate, TEMPLATE_VARIABLES } from '../../lib/template';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { useAction, useConfirm } from '../../ui/feedback';
import { Field, Row, Segmented, TextArea, TextInput } from '../../ui/Fields';
import { Card, Screen, Section } from '../../ui/Layout';
import { useOturum } from '../../giris/oturum';
import { usePlatformYoneticisi } from '../../giris/platform';
import { getTheme, setTheme, type ThemeChoice } from '../../theme';
import s from '../screens.module.css';

export function SettingsScreen() {
  const run = useAction();
  const confirm = useConfirm();
  const oturum = useOturum();
  const platformYoneticisi = usePlatformYoneticisi();
  const navigate = useNavigate();
  const { data: templates = [] } = useQuery(() => repo.listTemplates(), []);
  const [editing, setEditing] = useState<MessageTemplate | null>(null);
  const [theme, setThemeState] = useState<ThemeChoice>(getTheme());

  const loadSeed = async () => {
    const yes = await confirm({
      title: 'Örnek veriler yüklensin mi?',
      message: 'Şu anki bütün kayıtlar silinip yerine örnek dükkan, müşteri ve iş emirleri gelecek.',
      confirmText: 'Yükle',
    });
    if (yes) await run(() => repo.loadSeed(), 'Örnek veriler yüklendi');
  };

  const reset = async () => {
    const yes = await confirm({
      title: 'Bütün veriler silinsin mi?',
      message: 'Araçlar, müşteriler, iş emirleri ve ödemeler kalıcı olarak silinir. Bu işlem geri alınamaz.',
      confirmText: 'Hepsini sil',
      danger: true,
    });
    if (yes) await run(() => repo.resetAll(), 'Bütün veriler silindi');
  };

  return (
    <Screen title="Ayarlar">
      <ShopForm />

      <Section title="WhatsApp mesajları">
        <Card>
          {templates.map((t) => (
            <button key={t.id} type="button" className={s.item} onClick={() => setEditing(t)}>
              <span className={s.grow}>
                <span className={s.itemDesc}>{t.title}</span>
                <br />
                <span className={`${s.small} ${s.ellipsis}`} style={{ display: 'block' }}>
                  {t.body.replace(/\n/g, ' ')}
                </span>
              </span>
              <span className={s.muted} aria-hidden="true">
                ›
              </span>
            </button>
          ))}
        </Card>
      </Section>

      <Section title="Görünüm">
        <Segmented
          label="Tema"
          value={theme}
          onChange={(v) => {
            setTheme(v);
            setThemeState(v);
          }}
          options={[
            { value: 'system', label: 'Otomatik' },
            { value: 'light', label: 'Açık' },
            { value: 'dark', label: 'Koyu' },
          ]}
        />
      </Section>

      {oturum.tur === 'demo' ? (
        <Section title="Veriler">
          <Card className={s.dangerZone}>
            <div className={s.stack}>
              <div className={s.small}>Veriler sadece bu telefonda saklanıyor.</div>
              <Button block onClick={loadSeed}>
                Örnek verileri yükle
              </Button>
              <Button block variant="danger" onClick={reset}>
                Tüm verileri sıfırla
              </Button>
            </div>
          </Card>
        </Section>
      ) : (
        <Section title="Hesap">
          {oturum.tur === 'usta' && oturum.uyelik.rol === 'sahip' && hesapRepo && (
            <Button block onClick={() => navigate('/ayarlar/calisanlar')}>
              Çalışanlar
            </Button>
          )}
          {oturum.tur === 'usta' && oturum.uyelik.rol === 'sahip' && talepRepo && (
            <>
              <Button block onClick={() => navigate('/ayarlar/randevu')}>
                Randevu ayarları
              </Button>
              <MedyaAlani />
            </>
          )}
          {platformYoneticisi && (
            <Button block onClick={() => navigate('/demo-talepleri')}>
              Demo talepleri
            </Button>
          )}
          <Button block onClick={() => void run(() => oturum.cikis())}>
            Çıkış yap
          </Button>
        </Section>
      )}

      <TemplateSheet template={editing} onClose={() => setEditing(null)} />
    </Screen>
  );
}

function ShopForm() {
  const run = useAction();
  const { data: shop } = useQuery(() => repo.getShop(), []);
  const [form, setForm] = useState<Required<ShopPatch>>({ name: '', address: '', phone: '', taxOffice: '', taxNo: '' });

  // Dükkan kaydı gelince (ya da veri sıfırlanınca) formu doldur
  useEffect(() => {
    if (shop) setForm({ name: shop.name, address: shop.address, phone: shop.phone, taxOffice: shop.taxOffice, taxNo: shop.taxNo });
  }, [shop]);

  const set = (k: keyof ShopPatch) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const dirty = !!shop && (Object.keys(form) as (keyof ShopPatch)[]).some((k) => form[k] !== shop[k]);

  return (
    <Section title="Dükkan bilgileri">
      <Card>
        <form
          className={s.stack}
          onSubmit={(e) => {
            e.preventDefault();
            run(() => repo.updateShop(form), 'Dükkan bilgileri kaydedildi');
          }}
        >
          <Field label="Dükkan adı">
            <TextInput value={form.name} onChange={set('name')} />
          </Field>
          <Field label="Adres">
            <TextArea value={form.address} onChange={set('address')} style={{ minHeight: 70 }} />
          </Field>
          <Field label="Telefon">
            <TextInput value={form.phone} onChange={set('phone')} inputMode="tel" />
          </Field>
          <Row>
            <Field label="Vergi dairesi">
              <TextInput value={form.taxOffice} onChange={set('taxOffice')} />
            </Field>
            <Field label="Vergi no">
              <TextInput value={form.taxNo} onChange={set('taxNo')} inputMode="numeric" />
            </Field>
          </Row>
          <Button type="submit" variant="primary" block disabled={!dirty}>
            Kaydet
          </Button>
        </form>
      </Card>
    </Section>
  );
}

/** Şablon düzenleme: değişken düğmeleri + canlı önizleme */
function TemplateSheet({ template, onClose }: { template: MessageTemplate | null; onClose: () => void }) {
  const run = useAction();
  const { data: shop } = useQuery(() => repo.getShop(), []);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (template) {
      setTitle(template.title);
      setBody(template.body);
    }
  }, [template]);

  /** Değişkeni imlecin olduğu yere ekler */
  const insert = (key: string) => {
    const el = bodyRef.current;
    const token = `{${key}}`;
    if (!el) return setBody((b) => b + token);
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const next = body.slice(0, start) + token + body.slice(end);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const submit = async () => {
    if (!template) return;
    if (await run(() => repo.updateTemplate(template.key, { title, body }), 'Mesaj kaydedildi')) onClose();
  };

  const vars = { ...SAMPLE_TEMPLATE_VARS, dukkan: shop?.name || SAMPLE_TEMPLATE_VARS.dukkan };

  return (
    <BottomSheet
      open={!!template}
      onClose={onClose}
      title="Mesajı düzenle"
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="primary">
            Kaydet
          </Button>
        </>
      }
    >
      <Field label="Başlık">
        <TextInput value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label="Mesaj">
        <TextArea ref={bodyRef} value={body} onChange={(e) => setBody(e.target.value)} style={{ minHeight: 140 }} />
      </Field>
      <div>
        <div className={s.small} style={{ marginBottom: 6 }}>
          Eklemek için dokunun:
        </div>
        <div className={s.chips}>
          {TEMPLATE_VARIABLES.map((v) => (
            <button key={v.key} type="button" className={s.chipBtn} onClick={() => insert(v.key)}>
              {v.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className={s.small} style={{ marginBottom: 6 }}>
          Önizleme (örnek bilgilerle):
        </div>
        <div className={s.preview}>{fillTemplate(body, vars)}</div>
      </div>
    </BottomSheet>
  );
}

/** Talep fotoğraf/videolarının kapladığı yer (yalnız sahip; ücretsiz kota 1 GB) */
function MedyaAlani() {
  const { data } = useQuery(() => talepRepo!.medyaKullanimi(), []);
  if (!data) return null;
  const o = medyaAlaniOzeti(data.bayt);
  return (
    <div className={o.uyari ? s.medyaUyari : s.small}>
      Fotoğraf/video alanı: {o.mb} / {MEDYA_ALANI_MB} MB
      {o.uyari && ' — dolmak üzere'}
    </div>
  );
}
