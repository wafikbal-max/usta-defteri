import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { repo } from '../../data/repo';
import { supabase } from '../../giris/istemci';
import { useQuery } from '../../hooks/useQuery';
import { formatPlate, isValidPlate, normalizePlate } from '../../lib/plate';
import { Button } from '../../ui/Button';
import { useAction } from '../../ui/feedback';
import { Card, EmptyState, Loading, Money, Screen } from '../../ui/Layout';
import { Plate, PlateInput } from '../../ui/Plate';
import { StatusChip } from '../../ui/Status';
import s from '../screens.module.css';
import { AddVehicleSheet } from './AddVehicleSheet';
import { useYaklasanSayisi } from '../yaklasanlar/YaklasanlarSayfasi';
import b from './bakim.module.css';

/** Araçlar: plaka/isim araması + araç listesi */
export function VehiclesScreen() {
  const navigate = useNavigate();
  const run = useAction();
  const [search, setSearch] = useState('');
  const [addPlate, setAddPlate] = useState<string | null>(null);
  const canli = supabase !== null;
  const yaklasan = useYaklasanSayisi();

  const { data: shop } = useQuery(() => repo.getShop(), []);
  const { data: vehicles, loading } = useQuery(() => repo.listVehicles(search), [search]);

  // Yazılan metin geçerli bir plakaysa ve birebir kayıtlı değilse "ekle" öner
  const typedPlate = normalizePlate(search);
  const showAdd =
    isValidPlate(typedPlate) && vehicles !== undefined && !vehicles.some((v) => v.vehicle.plate === typedPlate);

  return (
    <Screen
      title="Araçlar"
      subtitle={shop?.name}
      action={
        <Button variant="primary" small onClick={() => setAddPlate('')}>
          + Araç ekle
        </Button>
      }
    >
      <PlateInput
        value={search}
        onChange={setSearch}
        placeholder="Plaka ya da isim"
        aria-label="Plaka ya da müşteri adı ile ara"
      />

      {yaklasan.toplam > 0 && !search && (
        <button type="button" className={`${b.serit} ${yaklasan.gecti ? b.seritKirmizi : ''}`} onClick={() => navigate('/yaklasanlar')}>
          <span>
            <strong>{yaklasan.toplam} araçta</strong> muayene, sigorta ya da bakım yaklaşıyor
            {yaklasan.gecti > 0 && ` (${yaklasan.gecti} araçta süre geçmiş)`}
          </span>
          <span aria-hidden="true">›</span>
        </button>
      )}

      {showAdd && (
        <div className={s.addPlate}>
          <div>
            <strong>{formatPlate(typedPlate)}</strong> kayıtlı değil.
          </div>
          <Button variant="primary" block onClick={() => setAddPlate(formatPlate(typedPlate))}>
            Bu plakayı ekle
          </Button>
        </div>
      )}

      {loading && !vehicles ? (
        <Loading />
      ) : vehicles && vehicles.length > 0 ? (
        <div className={s.list}>
          {vehicles.map(({ vehicle, owner, openWorkOrder, balance }) => (
            <Card key={vehicle.id} onClick={() => navigate(`/arac/${vehicle.id}`)}>
              <div className={s.rowTop}>
                <Plate plate={vehicle.plate} size="md" />
                {openWorkOrder ? <StatusChip status={openWorkOrder.status} /> : <span className={s.small}>Açık iş yok</span>}
              </div>
              <div className={s.rowBottom}>
                <div className={s.grow}>
                  <div className={s.name}>{owner?.name ?? '—'}</div>
                  <div className={`${s.muted} ${s.ellipsis}`}>
                    {vehicle.brand} {vehicle.model}
                    {vehicle.year ? ` · ${vehicle.year}` : ''}
                  </div>
                </div>
                {balance > 0 && (
                  <div className={s.right}>
                    <div className={s.small}>Borç</div>
                    <Money value={balance} tone="debt" />
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      ) : search ? (
        !showAdd && <EmptyState title="Bulunamadı" text="Bu plaka ya da isimle kayıtlı araç yok." />
      ) : (
        <EmptyState
          title="Henüz araç yok"
          text={canli ? 'İlk aracı ekleyerek başlayın.' : 'İlk aracı ekleyin ya da uygulamayı denemek için örnek verileri yükleyin.'}
        >
          <Button variant="primary" onClick={() => setAddPlate('')}>
            Araç ekle
          </Button>
          {/* Örnek veri yalnız demo (cihaz içi) modda; canlı veride yüklenemez */}
          {!canli && <Button onClick={() => run(() => repo.loadSeed(), 'Örnek veriler yüklendi')}>Örnek verileri yükle</Button>}
        </EmptyState>
      )}

      <AddVehicleSheet
        open={addPlate !== null}
        initialPlate={addPlate ?? ''}
        onClose={() => setAddPlate(null)}
        onCreated={(id) => {
          setAddPlate(null);
          setSearch('');
          navigate(`/arac/${id}`);
        }}
      />
    </Screen>
  );
}
