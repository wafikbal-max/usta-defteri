/**
 * Müşteri takip bağlantısı. Buradaki okuma/karar fonksiyonları Supabase'e
 * geçince sunucu fonksiyonu (RPC) olacak; asıl kurallar src/domain/tracking.ts
 * içinde saf fonksiyon olarak duruyor, burada sadece kayıtlar toplanıyor.
 */
import { buildPublicView, checkQuoteDecision, generateToken, isLinkActive, linkExpiry } from '../../domain/tracking';
import type { TrackingLink } from '../../domain/types';
import { nowISO } from '../../lib/id';
import { RepoError, type Repo } from '../types';
import type { Ctx } from './context';
import { applyQuoteDecision } from './workOrderRepo';

export function trackingRepo(
  ctx: Ctx,
): Pick<Repo, 'getOrCreateTrackingLink' | 'revokeTrackingLink' | 'getPublicWorkOrderView' | 'decideQuoteViaLink'> {
  const { db, write, rw, base, mustGet } = ctx;

  return {
    getOrCreateTrackingLink: (workOrderId) =>
      write(async () =>
        rw(async () => {
          const wo = await mustGet(db.workOrders.get(workOrderId), 'İş emri');
          const existing = (await db.trackingLinks.where('workOrderId').equals(workOrderId).toArray()).find((l) => !l.revokedAt);
          if (existing) return existing.token;
          const link: TrackingLink = {
            ...base(wo.shopId),
            token: generateToken(),
            workOrderId,
            expiresAt: linkExpiry(wo.deliveredAt),
            revokedAt: null,
          };
          await db.trackingLinks.add(link);
          return link.token;
        }),
      ),

    revokeTrackingLink: (workOrderId) =>
      write(async () => {
        const at = nowISO();
        await db.trackingLinks
          .where('workOrderId')
          .equals(workOrderId)
          .modify((l) => {
            if (!l.revokedAt) {
              l.revokedAt = at;
              l.updatedAt = at;
            }
          });
      }),

    async getPublicWorkOrderView(token) {
      if (!token) return null;
      const link = await db.trackingLinks.where('token').equals(token).first();
      if (!link || !isLinkActive(link, new Date())) return null;
      const workOrder = await db.workOrders.get(link.workOrderId);
      if (!workOrder) return null;
      const [shop, vehicle, customer, items, quotes, ledger, logs] = await Promise.all([
        ctx.ensureShop(),
        db.vehicles.get(workOrder.vehicleId),
        db.customers.get(workOrder.customerId),
        db.workOrderItems.where('workOrderId').equals(workOrder.id).toArray(),
        db.quotes.where('workOrderId').equals(workOrder.id).toArray(),
        db.ledger.where('workOrderId').equals(workOrder.id).toArray(),
        db.statusLogs.where('workOrderId').equals(workOrder.id).toArray(),
      ]);
      if (!vehicle || !customer) return null;
      return buildPublicView({ link, now: new Date(), shop, workOrder, vehicle, customer, items, quotes, ledger, logs });
    },

    decideQuoteViaLink: (token, quoteId, decision, meta) =>
      write(async () =>
        rw(async () => {
          const link = (await db.trackingLinks.where('token').equals(token).first()) ?? null;
          const quote = await db.quotes.get(quoteId);
          const error = checkQuoteDecision({ link, now: new Date(), quote, workOrderId: link?.workOrderId });
          if (error) throw new RepoError(error);
          return applyQuoteDecision(ctx, quote!, decision, 'musteri_link', meta?.userAgent ?? '');
        }),
      ),
  };
}
