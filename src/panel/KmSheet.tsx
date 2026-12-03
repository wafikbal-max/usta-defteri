/** "Araç geldi" anı: iş emri açılmadan önce km sorulur (boş bırakılabilir) */
import { useState } from 'react';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { Field, TextInput } from '../ui/Fields';

export function KmSheet({ open, onClose, onOnay }: { open: boolean; onClose: () => void; onOnay: (km?: number) => void }) {
  const [km, setKm] = useState('');
  const sayi = km.trim() ? Number(km.replace(/\D/g, '')) : undefined;
  return (
    <BottomSheet
      open={open}
      title="İş emri aç"
      onClose={onClose}
      onSubmit={() => onOnay(sayi)}
      footer={
        <Button type="submit" variant="primary" block>
          İş emrini aç
        </Button>
      }
    >
      <Field label="Araç kilometresi (isteğe bağlı)">
        <TextInput inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value.replace(/[^\d.]/g, ''))} placeholder="Örn. 128.000" />
      </Field>
    </BottomSheet>
  );
}
