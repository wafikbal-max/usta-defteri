import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { repo, type Debtor } from '../../data/repo';
import { useQuery } from '../../hooks/useQuery';
import { buildTemplateVars, useWhatsApp } from '../../hooks/useWhatsApp';
import { formatMoney } from '../../lib/format';
import { Button, WhatsAppIcon } from '../../ui/Button';
import { Card, EmptyState, Loading, Money, Screen } from '../../ui/Layout';
import { Plate } from '../../ui/Plate';
import s from '../screens.module.css';
import { PaymentSheet } from '../shared/PaymentSheet';

/** "ort. 18 günde ödüyor" metni */
function collectionText(days: number | null): string {
  if (days === null) return 'Henüz tamamen kapanan borcu yok';
  const d = Math.round(days);
  if (d === 0) return 'Genelde aynı gün ödüyor';
  return `ort. ${d} günde ödüyor`;
}

/** Veresiye: borçlu müşteriler, bakiyeye göre sıralı */
export function CreditScreen() {
  const navigate = useNavigate();
  const sendWhatsApp = useWhatsApp();
  const { data: debtors, loading } = useQuery(() => repo.listDebtors(), []);
  const { data: shop } = useQuery(() => repo.getShop(), []);
  const [paying, setPaying] = useState<Debtor | null>(null);

  if (loading && !debtors) return <Screen title="Veresiye"><Loading /></Screen>;
  const list = debtors ?? [];
  const total = list.reduce((sum, d) => sum + d.balance, 0);

  const remind = (d: Debtor) =>
    sendWhatsApp({
      templateKey: 'borc_hatirlatma',
      customer: d.customer,
      vars: buildTemplateVars({ shop, customer: d.customer, vehicle: d.vehicles[0], balance: d.balance }),
    });

  return (
    <Screen title="Veresiye" subtitle={`${list.length} müşteride alacak var`}>
      <div className={`${s.stat} ${s.statDebt}`}>
        <span className={s.statLabel}>Toplam alacak</span>
        <span className={`${s.statValue} num`}>{formatMoney(total)}</span>
      </div>

      {list.length === 0 ? (
        <EmptyState title="Alacak yok" text="Bütün müşteriler borçlarını kapatmış." />
      ) : (
        <div className={s.list}>
          {list.map((d) => {
            const days = d.avgCollectionDays;
            const slow = days !== null && days >= 30;
            return (
              <Card key={d.customer.id}>
                <div className={s.rowTop}>
                  <div className={s.grow}>
                    <div className={s.name}><Link to={`/musteri/${d.customer.id}`}>{d.customer.name}</Link></div>
                    <div className={s.small} style={{ color: slow ? 'var(--red)' : undefined, fontWeight: slow ? 600 : 400 }}>
                      {collectionText(days)}
                    </div>
                  </div>
                  <Money value={d.balance} tone="debt" className={s.name} />
                </div>
                {d.vehicles.length > 0 && (
                  <div className={s.chips} style={{ marginTop: 10 }}>
                    {d.vehicles.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => navigate(`/arac/${v.id}`)}
                        style={{ border: 0, background: 'none', padding: 0, minHeight: 44 }}
                        aria-label="Araç detayına git"
                      >
                        <Plate plate={v.plate} size="sm" />
                      </button>
                    ))}
                  </div>
                )}
                <div className={s.actions} style={{ marginTop: 10 }}>
                  <Button variant="whatsapp" small icon={<WhatsAppIcon />} onClick={() => remind(d)}>
                    Hatırlat
                  </Button>
                  <Button variant="secondary" small onClick={() => setPaying(d)}>
                    Ödeme al
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {paying && (
        <PaymentSheet
          open
          onClose={() => setPaying(null)}
          customer={paying.customer}
          suggested={paying.balance}
          balance={paying.balance}
        />
      )}
    </Screen>
  );
}
