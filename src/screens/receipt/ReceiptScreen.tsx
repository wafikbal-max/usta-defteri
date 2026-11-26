import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { repo } from '../../data/repo';
import { useQuery } from '../../hooks/useQuery';
import { buildTemplateVars, openExternal } from '../../hooks/useWhatsApp';
import { fillTemplate } from '../../lib/template';
import { trackingUrl } from '../../lib/trackingUrl';
import { whatsappLink } from '../../lib/whatsapp';
import { canShareFile, createReceiptPdfFile, downloadFile, shareFile } from '../../pdf/browserPdf';
import { Button, WhatsAppIcon } from '../../ui/Button';
import { useConfirm, useToast } from '../../ui/feedback';
import { EmptyState, Loading } from '../../ui/Layout';
import s from './receipt.module.css';
import { ReceiptView } from './ReceiptView';

/**
 * Fiş önizleme: Yazdır, PDF indir, WhatsApp'tan gönder.
 * Uygulama kabuğunun dışında (alt sekme çubuğu yok) ki yazdırırken temiz çıksın.
 */
export function ReceiptScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { data: receipt, loading } = useQuery(() => repo.getReceipt(id), [id]);
  const { data: detail } = useQuery(() => repo.getWorkOrderDetail(id), [id]);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  // PDF'i sayfa açılınca hazırla: paylaşım menüsü kullanıcının dokunuşundan
  // hemen sonra açılmalı, uzun beklerse tarayıcı izin vermeyebilir.
  useEffect(() => {
    if (!receipt) return;
    let alive = true;
    setFile(null);
    createReceiptPdfFile(receipt)
      .then((f) => alive && setFile(f))
      .catch((e) => {
        console.error(e);
        toast('PDF hazırlanamadı.', 'error');
      });
    return () => {
      alive = false;
    };
  }, [receipt, toast]);

  const ensureFile = async () => file ?? (receipt ? await createReceiptPdfFile(receipt) : null);

  const download = async () => {
    setBusy(true);
    try {
      const f = await ensureFile();
      if (f) {
        downloadFile(f);
        toast('PDF indirildi');
      }
    } finally {
      setBusy(false);
    }
  };

  const sendWhatsApp = async () => {
    if (!detail || !receipt) return;
    const { customer } = detail;
    if (!customer.whatsappConsent) {
      const ok = await confirm({
        title: 'WhatsApp izni yok',
        message: `${customer.name} WhatsApp'tan mesaj almaya izin vermemiş. Yine de gönderilsin mi?`,
        confirmText: 'Yine de gönder',
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const f = await ensureFile();
      if (!f) return;
      const template = await repo.getTemplate('arac_hazir');
      const link = trackingUrl(await repo.getOrCreateTrackingLink(detail.workOrder.id));
      const vars = buildTemplateVars({
        shop: detail.shop,
        customer,
        vehicle: detail.vehicle,
        totals: detail.totals,
        items: detail.items.filter((i) => i.approved),
        complaint: detail.workOrder.complaint,
      });
      const text = fillTemplate(template?.body ?? '{link}', { ...vars, link });

      if (canShareFile(f)) {
        // Telefon: PDF'i paylaşım menüsüne ver, usta WhatsApp'ı seçip müşteriye yollar
        const result = await shareFile(f, text);
        if (result === 'cancelled') return;
        await repo.logMessage({ customerId: customer.id, workOrderId: detail.workOrder.id, templateKey: 'arac_hazir', text: `${text}\n[Ek: ${f.name}]` });
        toast('Paylaşıldı');
      } else {
        // Masaüstü: PDF'i indir, WhatsApp'ı takip linkli mesajla aç (usta PDF'i sohbete sürükler)
        downloadFile(f);
        openExternal(whatsappLink(customer.phone, text));
        await repo.logMessage({ customerId: customer.id, workOrderId: detail.workOrder.id, templateKey: 'arac_hazir', text });
        toast('PDF indirildi, WhatsApp açıldı');
      }
    } catch (e) {
      console.error(e);
      toast('Gönderilemedi, tekrar deneyin.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={s.page}>
      <div className={s.toolbar}>
        <div className={s.toolbarTop}>
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(`/is-emri/${id}`))}
            aria-label="Geri"
            style={{ width: 48, height: 48, border: 0, background: 'transparent', color: 'var(--text)', display: 'grid', placeItems: 'center' }}
          >
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <div className={s.toolbarTitle}>Servis fişi</div>
        </div>
        {receipt && (
          <div className={s.actions}>
            <Button onClick={() => window.print()}>Yazdır</Button>
            <Button onClick={download} disabled={busy}>
              PDF indir
            </Button>
            <Button variant="whatsapp" icon={<WhatsAppIcon />} onClick={sendWhatsApp} disabled={busy || !detail}>
              WhatsApp'tan gönder
            </Button>
          </div>
        )}
      </div>
      <div className={s.wrap}>
        {loading && !receipt ? <Loading /> : receipt ? <ReceiptView r={receipt} /> : <EmptyState title="İş emri bulunamadı" />}
      </div>
    </div>
  );
}
