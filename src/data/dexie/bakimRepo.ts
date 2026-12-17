/**
 * Dexie repo bölümü: bakım kayıtları, "Yaklaşanlar" listesi ve hatırlatma kaydı.
 * Durum ve liste hesabı src/domain/bakim.ts'te; burada yalnız veri toplanır.
 */
import { bakimGirdisiHatasi, yaklasanlariKur, yaklasanSiniri, type Bakim, type KmNoktasi, type YaklasanKaynagi } from '../../domain/bakim';
import type { ID } from '../../domain/types';
import { dayKey } from '../../lib/date';
import { nowISO } from '../../lib/id';
import { RepoError, type Repo } from '../types';
import type { Ctx } from './context';

const KONU = /^(muayene|sigorta|kasko|bakim:[a-z_]+)$/;

export function bakimRepo(
  ctx: Ctx,
): Pick<Repo, 'listBakimlar' | 'bakimIsle' | 'bakimSil' | 'listYaklasanlar' | 'hatirlatmaKaydet'> {
  const { db, write, rw, ensureShop, base, mustGet } = ctx;

  const yeniYukari = (a: Bakim, b: Bakim) => b.yapilanTarih.localeCompare(a.yapilanTarih) || b.createdAt.localeCompare(a.createdAt);

  return {
    async listBakimlar(aracId) {
      const list = await db.bakimlar.where('aracId').equals(aracId).toArray();
      return list.sort(yeniYukari);
    },

    bakimIsle: (input) =>
      write(() =>
        rw(async () => {
          const hata = bakimGirdisiHatasi(input, dayKey());
          if (hata) throw new RepoError(hata);
          const shop = await ensureShop();
          const arac = await mustGet(db.vehicles.get(input.aracId), 'Araç');
          const at = nowISO();
          const not = input.not?.trim() || undefined;
          await db.bakimlar.bulkAdd(
            input.kalemler.map((k) => {
              const b: Bakim = {
                ...base(shop.id, at),
                aracId: arac.id,
                tur: k.tur,
                yapilanTarih: input.yapilanTarih,
              };
              if (k.tur === 'diger') b.ad = k.ad!.trim();
              if (input.yapilanKm !== undefined) b.yapilanKm = input.yapilanKm;
              if (k.sonrakiKm !== undefined) b.sonrakiKm = k.sonrakiKm;
              if (k.sonrakiTarih) b.sonrakiTarih = k.sonrakiTarih;
              if (not) b.not = not;
              return b;
            }),
          );
          // Araç km'si geri gitmez: yalnız daha büyükse güncellenir
          if (input.yapilanKm !== undefined && (arac.km ?? -1) < input.yapilanKm) {
            await db.vehicles.update(arac.id, { km: input.yapilanKm, updatedAt: at });
          }
        }),
      ),

    bakimSil: (bakimId) =>
      write(async () => {
        // Demo tek kullanıcılıdır ve sahip sayılır; canlıda silme yalnız dükkân sahibine açık (bakim.sql)
        await mustGet(db.bakimlar.get(bakimId), 'Bakım kaydı');
        await db.bakimlar.delete(bakimId);
      }),

    async listYaklasanlar(bugun) {
      await ensureShop();
      const sinir = yaklasanSiniri(bugun);
      const [araclar, musteriler, bakimlar, isEmirleri, hatirlatmalar] = await Promise.all([
        db.vehicles.toArray(),
        db.customers.toArray(),
        db.bakimlar.toArray(),
        db.workOrders.toArray(),
        db.hatirlatmalar.toArray(),
      ]);
      const musteri = new Map(musteriler.map((c) => [c.id, c]));
      const grupla = <T extends { aracId?: ID; vehicleId?: ID }>(list: T[], anahtar: (x: T) => ID) => {
        const m = new Map<ID, T[]>();
        for (const x of list) m.set(anahtar(x), [...(m.get(anahtar(x)) ?? []), x]);
        return m;
      };
      const aracBakimlari = grupla(bakimlar, (b) => b.aracId);
      const aracIsleri = grupla(isEmirleri, (w) => w.vehicleId);
      const aracHatirlatmalari = grupla(hatirlatmalar, (h) => h.aracId);

      const kaynaklar: YaklasanKaynagi[] = [];
      for (const v of araclar) {
        const bk = aracBakimlari.get(v.id) ?? [];
        const belgeVar = [v.inspectionUntil, v.insuranceUntil, v.cascoUntil].some((t) => t && t <= sinir);
        if (!belgeVar && !bk.some((b) => b.sonrakiTarih || b.sonrakiKm !== undefined)) continue;
        const kmNoktalari: KmNoktasi[] = [
          ...(aracIsleri.get(v.id) ?? []).filter((w) => typeof w.km === 'number').map((w) => ({ tarih: dayKey(w.createdAt), km: w.km as number })),
          ...bk.filter((b) => typeof b.yapilanKm === 'number').map((b) => ({ tarih: b.yapilanTarih, km: b.yapilanKm as number })),
        ];
        const sahip = musteri.get(v.currentOwnerId);
        kaynaklar.push({
          arac: v,
          sahip: sahip ? { id: sahip.id, name: sahip.name, phone: sahip.phone, whatsappConsent: sahip.whatsappConsent } : null,
          bakimlar: bk,
          kmNoktalari,
          // Araç kaydındaki km'nin ölçüldüğü gün bilinmez: yalnız alt sınır
          kmAltSinir: v.km,
          hatirlatmalar: aracHatirlatmalari.get(v.id) ?? [],
        });
      }
      return yaklasanlariKur(kaynaklar, bugun);
    },

    hatirlatmaKaydet: ({ aracId, konu, hedef }) =>
      write(() =>
        rw(async () => {
          if (!KONU.test(konu) || !hedef || hedef.length > 64) throw new RepoError('Hatırlatma bilgisi hatalı.');
          const shop = await ensureShop();
          await mustGet(db.vehicles.get(aracId), 'Araç');
          const at = nowISO();
          const eski = await db.hatirlatmalar.where('[aracId+konu+hedef]').equals([aracId, konu, hedef]).first();
          if (eski) await db.hatirlatmalar.update(eski.id, { createdAt: at, updatedAt: at });
          else await db.hatirlatmalar.add({ ...base(shop.id, at), aracId, konu, hedef });
        }),
      ),
  };
}
