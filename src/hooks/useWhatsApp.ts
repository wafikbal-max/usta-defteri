import { useCallback } from 'react';
import { repo } from '../data/repo';
import type { Totals } from '../domain/money';
import { workSummary } from '../domain/rules';
import type { Customer, Kurus, Shop, TemplateKey, Vehicle, WorkOrderItem } from '../domain/types';
import { formatMoney } from '../lib/format';
import { formatPlate } from '../lib/plate';
import { fillTemplate, type TemplateVars } from '../lib/template';
import { trackingUrl } from '../lib/trackingUrl';
import { whatsappLink } from '../lib/whatsapp';
import { useConfirm, useToast } from '../ui/feedback';

/** Şablon değişkenlerini kayıtlardan üretir */
export function buildTemplateVars(ctx: {
  shop?: Shop;
  customer?: Customer;
  vehicle?: Vehicle;
  totals?: Totals;
  balance?: Kurus;
  items?: WorkOrderItem[];
  complaint?: string;
  summary?: string;
}): TemplateVars {
  return {
    musteri: ctx.customer?.name,
    plaka: ctx.vehicle ? formatPlate(ctx.vehicle.plate) : undefined,
    tutar: ctx.totals ? formatMoney(ctx.totals.gross) : undefined,
    bakiye: ctx.balance !== undefined ? formatMoney(ctx.balance) : undefined,
    is_ozeti: ctx.summary ?? (ctx.items ? workSummary(ctx.items, ctx.complaint) : ctx.complaint),
    dukkan: ctx.shop?.name,
    link: '', // müşteri portalı gelince dolacak
  };
}

/**
 * WhatsApp mesajı gönderme akışı:
 *  1. Şablonu doldurur
 *  2. Müşteri izin vermediyse sorar
 *  3. Şablonda {link} varsa iş emrinin takip bağlantısını üretip doldurur
 *  4. WhatsApp'ı açar ve mesajı MessageLog'a yazar
 * Gönderildiyse true döner.
 */
export function useWhatsApp() {
  const confirm = useConfirm();
  const toast = useToast();

  return useCallback(
    async (opts: { templateKey: TemplateKey; customer: Customer; workOrderId?: string; vars: TemplateVars }) => {
      const template = await repo.getTemplate(opts.templateKey);
      if (!template) {
        toast('Mesaj şablonu bulunamadı.', 'error');
        return false;
      }
      if (!opts.customer.whatsappConsent) {
        const ok = await confirm({
          title: 'WhatsApp izni yok',
          message: `${opts.customer.name} WhatsApp'tan mesaj almaya izin vermemiş. Yine de gönderilsin mi?`,
          confirmText: 'Yine de gönder',
        });
        if (!ok) return false;
      }
      let vars = opts.vars;
      if (opts.workOrderId && template.body.includes('{link}') && !vars.link) {
        vars = { ...vars, link: trackingUrl(await repo.getOrCreateTrackingLink(opts.workOrderId)) };
      }
      const text = fillTemplate(template.body, vars);
      openExternal(whatsappLink(opts.customer.phone, text));
      await repo.logMessage({
        customerId: opts.customer.id,
        workOrderId: opts.workOrderId,
        templateKey: opts.templateKey,
        text,
      });
      return true;
    },
    [confirm, toast],
  );
}

/**
 * Dış bağlantıyı yeni sekmede açar. Tarayıcı açılır pencereyi engellerse
 * (bazı tarayıcılar beklemeden sonra açılan pencereyi engeller) aynı sekmede açar.
 * Not: 'noopener' verilirse window.open her zaman null döner ve engellendiği
 * anlaşılamaz; bu yüzden opener'ı elle kesiyoruz.
 */
export function openExternal(url: string) {
  const w = window.open(url, '_blank');
  if (w) w.opener = null;
  else window.location.href = url;
}
