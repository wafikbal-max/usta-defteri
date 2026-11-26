import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { repo } from '../../data/repo';
import { useQuery } from '../../hooks/useQuery';
import { formatMoney } from '../../lib/format';
import { Button } from '../../ui/Button';
import { TextInput } from '../../ui/Fields';
import { Card, EmptyState, Loading } from '../../ui/Layout';
import ss from '../screens.module.css';
import { StockQtyTag } from '../shared/PurchaseFields';
import { ShopLayout } from './ShopLayout';
import { StockItemSheet, StockPurchaseSheet } from './StockSheets';

/** Dükkan → Stok: arama, liste, parça ekleme, stok girişi */
export function StockScreen() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const { data: list, loading } = useQuery(() => repo.listStock(search), [search]);

  const critical = list?.filter((x) => x.item.active && x.level !== 'ok').length ?? 0;

  return (
    <ShopLayout>
      <div className={ss.actions}>
        <Button variant="primary" onClick={() => setPurchaseOpen(true)}>
          + Stok girişi
        </Button>
        <Button variant="secondary" onClick={() => setNewOpen(true)}>
          Yeni parça
        </Button>
      </div>
      <TextInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Parça adı, marka ya da parça no" aria-label="Stokta ara" />
      {critical > 0 && !search && (
        <div className={ss.small} style={{ color: 'var(--amber)', fontWeight: 600 }}>
          {critical} parça azaldı ya da bitti. Listenin başında.
        </div>
      )}

      {loading && !list ? (
        <Loading />
      ) : list && list.length > 0 ? (
        <div className={ss.list}>
          {list.map((x) => (
            <Card key={x.item.id} onClick={() => navigate(`/dukkan/stok/${x.item.id}`)} className={x.item.active ? undefined : ss.itemDim}>
              <div className={ss.rowTop}>
                <div className={ss.grow}>
                  <div className={ss.name}>{x.item.name}</div>
                  <div className={`${ss.small} ${ss.ellipsis}`}>
                    {[x.item.brand, x.item.partCode].filter(Boolean).join(' · ') || '—'}
                    {!x.item.active && ' · pasif'}
                  </div>
                </div>
                <div className={ss.right}>
                  <StockQtyTag summary={x} />
                  <div className="num" style={{ marginTop: 4, fontWeight: 600 }}>
                    {formatMoney(x.item.salePrice)}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : search ? (
        <EmptyState title="Bulunamadı" text="Bu isimde parça yok." />
      ) : (
        <EmptyState title="Stokta parça yok" text="Elinizde tuttuğunuz parçaları ekleyin; iş emrinde stoktan seçince miktar kendiliğinden düşer.">
          <Button variant="primary" onClick={() => setNewOpen(true)}>
            Yeni parça
          </Button>
        </EmptyState>
      )}

      <StockItemSheet open={newOpen} onClose={() => setNewOpen(false)} />
      <StockPurchaseSheet open={purchaseOpen} onClose={() => setPurchaseOpen(false)} />
    </ShopLayout>
  );
}
