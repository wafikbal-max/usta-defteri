/**
 * Tarayıcının alert/confirm pencereleri yerine kendi onay penceremiz ve
 * kısa bildirimler (toast).
 *
 * Kullanım:
 *   const confirm = useConfirm();
 *   if (await confirm({ title: 'Silinsin mi?', confirmText: 'Sil', danger: true })) { ... }
 *
 *   const toast = useToast();
 *   toast('Kaydedildi');
 *   toast('Hata oldu', 'error');
 */
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { RepoError } from '../data/repo';
import { Button } from './Button';
import s from './feedback.module.css';

interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}

type ToastKind = 'ok' | 'error';

interface FeedbackApi {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  toast: (text: string, kind?: ToastKind) => void;
}

const Ctx = createContext<FeedbackApi | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const [toasts, setToasts] = useState<{ id: number; text: string; kind: ToastKind }[]>([]);
  const nextId = useRef(1);

  const confirm = useCallback(
    (opts: ConfirmOptions) => new Promise<boolean>((resolve) => setDialog({ ...opts, resolve })),
    [],
  );

  const toast = useCallback((text: string, kind: ToastKind = 'ok') => {
    const id = nextId.current++;
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 4500 : 2500);
  }, []);

  const close = (value: boolean) => {
    dialog?.resolve(value);
    setDialog(null);
  };

  return (
    <Ctx.Provider value={{ confirm, toast }}>
      {children}
      {dialog &&
        createPortal(
          <div className={s.dialogRoot} onKeyDown={(e) => e.key === 'Escape' && close(false)}>
            <div className={s.overlay} onClick={() => close(false)} />
            <div className={s.dialog} role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
              <h2 id="confirm-title" className={s.title}>
                {dialog.title}
              </h2>
              {dialog.message && <div className={s.message}>{dialog.message}</div>}
              <div className={s.actions}>
                <Button onClick={() => close(false)}>{dialog.cancelText ?? 'Vazgeç'}</Button>
                <Button variant={dialog.danger ? 'danger' : 'primary'} onClick={() => close(true)} autoFocus>
                  {dialog.confirmText ?? 'Tamam'}
                </Button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      {createPortal(
        <div className={s.toasts} aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`${s.toast} ${t.kind === 'error' ? s.error : ''}`}>
              {t.text}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </Ctx.Provider>
  );
}

function useFeedback() {
  const v = useContext(Ctx);
  if (!v) throw new Error('FeedbackProvider eksik');
  return v;
}

export const useConfirm = () => useFeedback().confirm;
export const useToast = () => useFeedback().toast;

/** Kullanıcıya gösterilecek hata metni: RepoError'un Türkçe mesajı, değilse genel metin (ham hata gösterilmez) */
export function hataMetni(err: unknown): string {
  return err instanceof RepoError ? err.message : 'Bir sorun oldu, tekrar deneyin.';
}

/**
 * Repo çağrısını çalıştırır; RepoError gelirse mesajını kullanıcıya gösterir.
 * Başarılıysa true döner.
 */
export function useAction() {
  const toast = useToast();
  return useCallback(
    async (fn: () => Promise<unknown>, okText?: string): Promise<boolean> => {
      try {
        await fn();
        if (okText) toast(okText);
        return true;
      } catch (err) {
        console.error(err);
        toast(hataMetni(err), 'error');
        return false;
      }
    },
    [toast],
  );
}
