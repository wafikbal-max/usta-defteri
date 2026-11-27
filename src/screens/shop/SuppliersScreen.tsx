import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { repo } from '../../data/repo';
import type { Supplier } from '../../domain/types';
import { useQuery } from '../../hooks/useQuery';
import { formatMoney } from '../../lib/format';
import { formatPhone } from '../../lib/phone';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { useAction } from '../../ui/feedback';
import { Field, TextArea, TextInput } from '../../ui/Fields';
import { Card, EmptyState, Loading, Money } from '../../ui/Layout';
import ss from '../screens.module.css';
import { ShopLayout } from './ShopLayout';
import s from './shop.module.css';

/** Dükkan → Parçacılar: liste ve her birine olan borç */
export function SuppliersScreen() {
  const navigate = useNavigate();
  const [newOpen, setNewOpen] = useState(false);
  const { data: list, loading } = useQuery(() => repo.listSuppliers(), []);
  const total = list?.reduce((sum, x) => sum + Math.max(0, x.balance ?? 0), 0) ?? 0;
  // Kasa yetkisi yoksa bakiyeler gelmez (null): toplam kartı ve bakiye sütunu çizilmez
  const bakiyeGorunur = !!list && list.every((x) => x.balance !== null);

  return (
    <ShopLayout>
      {bakiyeGorunur && (
        <div className={s.cards}>
          <div className={`${s.statCard} ${s.cardWide}`}>
            <span className={s.statLabel}>Parçacılara toplam borç</span>
            <span className={`${s.statValue} ${total ? s.amber : ''}`}>{formatMoney(total)}</span>
          </div>
        </div>
      )}
      <Button variant="secondary" block onClick={() => setNewOpen(true)}>
        + Parçacı ekle
      </Button>

      {loading && !list ? (
        <Loading />
      ) : list && list.length > 0 ? (
        <div className={ss.list}>
          {list.map(({ supplier, balance }) => (
            <Card key={supplier.id} onClick={() => navigate(`/dukkan/parcaci/${supplier.id}`)}>
              <div className={ss.rowTop}>
                <div className={ss.grow}>
                  <div className={ss.name}>{supplier.name}</div>
                  <div className={ss.small}>{supplier.phone ? formatPhone(supplier.phone) : 'Telefon yok'}</div>
                </div>
                <div className={ss.right}>
                  {balance === null ? null : balance > 0 ? (
                    <>
                      <div className={ss.small}>Borcumuz</div>
                      <Money value={balance} tone="debt" />
                    </>
                  ) : (
                    <span className={`${ss.tag} ${ss.tagGreen}`}>{balance < 0 ? `${formatMoney(-balance)} alacak` : 'Borç yok'}</span>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState title="Parçacı yok" text="Parça aldığınız yerleri ekleyin; veresiye aldıklarınız burada takip edilir." />
      )}

      <SupplierSheet open={newOpen} onClose={() => setNewOpen(false)} />
    </ShopLayout>
  );
}

export function SupplierSheet({ open, onClose, supplier }: { open: boolean; onClose: () => void; supplier?: Supplier | null }) {
  const run = useAction();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (open) {
      setName(supplier?.name ?? '');
      setPhone(supplier?.phone ? formatPhone(supplier.phone) : '');
      setNote(supplier?.note ?? '');
    }
  }, [open, supplier]);

  const submit = async () => {
    if (await run(() => repo.saveSupplier({ name, phone, note }, supplier?.id), supplier ? 'Parçacı güncellendi' : 'Parçacı eklendi'))
      onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={supplier ? 'Parçacıyı düzenle' : 'Yeni parçacı'}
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
      <Field label="Adı">
        <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Örn. Başkent Oto Yedek Parça" data-autofocus />
      </Field>
      <Field label="Telefon (isteğe bağlı)" hint="WhatsApp mesajı için gerekli.">
        <TextInput value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" type="tel" />
      </Field>
      <Field label="Not">
        <TextArea value={note} onChange={(e) => setNote(e.target.value)} style={{ minHeight: 70 }} placeholder="Örn. Ay sonu öder" />
      </Field>
    </BottomSheet>
  );
}
