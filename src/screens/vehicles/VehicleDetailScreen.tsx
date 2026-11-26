import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { repo } from '../../data/repo';
import type { Vehicle } from '../../domain/types';
import { useQuery } from '../../hooks/useQuery';
import { formatDate, formatShortDate } from '../../lib/format';
import { formatPhone } from '../../lib/phone';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { useAction, useToast } from '../../ui/feedback';
import { Field, TextArea, TextInput } from '../../ui/Fields';
import { Card, EmptyState, Loading, Money, Screen, Section } from '../../ui/Layout';
import { Plate } from '../../ui/Plate';
import { StatusChip } from '../../ui/Status';
import s from '../screens.module.css';
import { CustomerFields, emptyCustomerForm, toCustomerRef, type CustomerFormState } from '../shared/CustomerFields';

/** Araç detayı: büyük plaka, müşteri, geçmiş iş emirleri */
export function VehicleDetailScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data, loading } = useQuery(() => repo.getVehicleDetail(id), [id]);
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [ownerOpen, setOwnerOpen] = useState(false);

  if (loading && !data) return <Screen title="Araç" back><Loading /></Screen>;
  if (!data) return <Screen title="Araç" back><EmptyState title="Araç bulunamadı" /></Screen>;

  const { vehicle, owner, workOrders, ownerBalance, ownerHistory } = data;
  const openOrder = workOrders.find((w) => w.workOrder.status !== 'teslim');
  const previousOwners = ownerHistory.filter((h) => h.to !== null);

  return (
    <Screen title={`${vehicle.brand} ${vehicle.model}`} back>
      <div className={s.hero}>
        <Plate plate={vehicle.plate} size="lg" />
        <div className={s.muted}>
          {[vehicle.year, vehicle.km ? `${vehicle.km.toLocaleString('tr-TR')} km` : null].filter(Boolean).join(' · ')}
          {vehicle.vin ? ` · Şasi: ${vehicle.vin}` : ''}
        </div>
      </div>

      {openOrder ? (
        <Button variant="primary" block onClick={() => navigate(`/is-emri/${openOrder.workOrder.id}`)}>
          Açık iş emrine git ({openOrder.workOrder.no})
        </Button>
      ) : (
        <Button variant="primary" block onClick={() => setNewOrderOpen(true)}>
          + Yeni iş emri aç
        </Button>
      )}

      <Section title="Müşteri">
        <Card>
          <div className={s.rowTop}>
            <div className={s.grow}>
              <div className={s.name}>{owner?.name}</div>
              {owner && (
                <a className={s.muted} href={`tel:+${owner.phone}`}>
                  {formatPhone(owner.phone)}
                </a>
              )}
            </div>
            <div className={s.right}>
              <div className={s.small}>Bakiye</div>
              <Money value={ownerBalance} tone="debt" />
            </div>
          </div>
          <div className={s.small} style={{ marginTop: 8 }}>
            {owner?.whatsappConsent ? 'WhatsApp izni var' : 'WhatsApp izni yok'}
          </div>
          <div className={s.divider} />
          <Button variant="ghost" block onClick={() => setOwnerOpen(true)}>
            Araç satıldı / sahibi değişti
          </Button>
        </Card>
        {previousOwners.length > 0 && (
          <div className={s.small}>
            Önceki sahipler:{' '}
            {previousOwners
              .map((h) => `${h.customer?.name ?? '?'} (${formatShortDate(h.from)} – ${formatShortDate(h.to!)})`)
              .join(', ')}
          </div>
        )}
      </Section>

      <Section title="İş emirleri" action={openOrder && <Button variant="ghost" small onClick={() => setNewOrderOpen(true)}>+ Yeni</Button>}>
        {workOrders.length === 0 ? (
          <EmptyState title="Henüz iş emri yok" />
        ) : (
          <div className={s.list}>
            {workOrders.map(({ workOrder, customer, totals }) => (
              <Card key={workOrder.id} onClick={() => navigate(`/is-emri/${workOrder.id}`)}>
                <div className={s.rowTop}>
                  <div className={s.grow}>
                    <div className={s.name}>{workOrder.complaint || 'Şikayet yazılmamış'}</div>
                    <div className={s.small}>
                      {workOrder.no} · {formatDate(workOrder.createdAt)}
                      {customer.id !== owner?.id ? ` · ${customer.name}` : ''}
                    </div>
                  </div>
                  <StatusChip status={workOrder.status} />
                </div>
                <div className={s.rowBottom}>
                  <span className={s.small}>Tutar</span>
                  <Money value={totals.gross} />
                </div>
              </Card>
            ))}
          </div>
        )}
      </Section>

      <NewWorkOrderSheet
        open={newOrderOpen}
        vehicle={vehicle}
        onClose={() => setNewOrderOpen(false)}
        onCreated={(woId) => navigate(`/is-emri/${woId}`)}
      />
      <ChangeOwnerSheet open={ownerOpen} vehicle={vehicle} onClose={() => setOwnerOpen(false)} />
    </Screen>
  );
}

function NewWorkOrderSheet({
  open,
  vehicle,
  onClose,
  onCreated,
}: {
  open: boolean;
  vehicle: Vehicle;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const run = useAction();
  const [complaint, setComplaint] = useState('');
  const [km, setKm] = useState('');

  useEffect(() => {
    if (open) {
      setComplaint('');
      setKm(vehicle.km ? String(vehicle.km) : '');
    }
  }, [open, vehicle.km]);

  const submit = async () => {
    let id = '';
    const ok = await run(async () => {
      const wo = await repo.openWorkOrder({ vehicleId: vehicle.id, complaint, km: km ? Number(km) : undefined });
      id = wo.id;
    }, 'İş emri açıldı');
    if (ok) onCreated(id);
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Yeni iş emri"
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="primary">
            İş emrini aç
          </Button>
        </>
      }
    >
      <Field label="Müşterinin şikayeti">
        <TextArea value={complaint} onChange={(e) => setComplaint(e.target.value)} placeholder="Örn. Fren yaparken ses geliyor" />
      </Field>
      <Field label="Araç km">
        <TextInput value={km} onChange={(e) => setKm(e.target.value.replace(/\D/g, ''))} inputMode="numeric" />
      </Field>
    </BottomSheet>
  );
}

function ChangeOwnerSheet({ open, vehicle, onClose }: { open: boolean; vehicle: Vehicle; onClose: () => void }) {
  const run = useAction();
  const toast = useToast();
  const { data: customers = [] } = useQuery(() => repo.listCustomers(), []);
  const [form, setForm] = useState<CustomerFormState>(emptyCustomerForm());

  useEffect(() => {
    if (open) setForm(emptyCustomerForm());
  }, [open]);

  const submit = async () => {
    const ref = toCustomerRef(form);
    if (!ref) {
      toast('Listeden bir müşteri seçin.', 'error');
      return;
    }
    if (await run(() => repo.changeOwner(vehicle.id, ref), 'Yeni sahip kaydedildi')) onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Yeni sahibi"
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
      <p className={s.muted} style={{ margin: 0 }}>
        Eski sahibin borcu kendi hesabında kalır, yeni sahibe geçmez. Bundan sonraki işler yeni sahibe yazılır.
      </p>
      <CustomerFields value={form} onChange={setForm} customers={customers} excludeId={vehicle.currentOwnerId} />
    </BottomSheet>
  );
}
