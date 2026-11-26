import { describe, expect, it, vi } from 'vitest';
import { RepoError } from '../src/data/types';
import { sqlHatasiniCevir, supabaseRpc } from '../src/data/supabase/rpc';

describe('sqlHatasiniCevir', () => {
  it.each([
    ['yetki_yok', 'Bu işlem için yetkiniz yok.'],
    ['abonelik_pasif', 'Aboneliğiniz pasif. Kayıtları görebilirsiniz ama değiştiremezsiniz.'],
    ['is_emri_kilitli', 'Teslim edilmiş iş emri değiştirilemez.'],
    ['kasa_yetkisi_yok', 'Kasa yetkiniz yok.'],
    ['plaka_kayitli', 'Bu plaka zaten kayıtlı.'],
    ['telefon_kayitli', 'Bu telefon numarası başka bir müşteride kayıtlı.'],
    ['arac_bulunamadi', 'Araç bulunamadı.'],
    ['musteri_bulunamadi', 'Müşteri bulunamadı.'],
    ['ayni_sahip', 'Araç zaten bu müşteride.'],
    ['gecersiz_bilgi', 'Bilgiler eksik ya da hatalı.'],
    ['is_emri_bulunamadi', 'İş emri bulunamadı.'],
    ['bekleyen_teklif_var', 'Önce bekleyen teklif için müşterinin cevabını işleyin.'],
    ['tutar_gecersiz', 'Tutar sıfırdan büyük olmalı.'],
    ['durum_gecilemez', 'Bu duruma buradan geçilemez.'],
    ['teslim_icin_teslim_et', 'Teslim için "Teslim et" düğmesini kullanın.'],
    ['dogrudan_is_emri_yok', 'İş emri yalnız uygulamadan açılabilir.'],
  ])('%s anahtarını Türkçe metne çevirir', (anahtar, metin) => {
    const e = sqlHatasiniCevir(`ERROR: ${anahtar}`);
    expect(e).toBeInstanceOf(RepoError);
    expect(e.message).toBe(metin);
    expect(sqlHatasiniCevir(anahtar).message).toBe(metin);
  });

  it('süresi dolmuş oturumu ve ağ hatasını çevirir', () => {
    expect(sqlHatasiniCevir('JWT expired').message).toBe('Oturumunuzun süresi doldu. Yeniden giriş yapın.');
    expect(sqlHatasiniCevir('TypeError: Failed to fetch').message).toBe('Bağlantı yok. İnternet gelince tekrar deneyin.');
    expect(sqlHatasiniCevir('NetworkError when attempting to fetch resource.').message).toBe(
      'Bağlantı yok. İnternet gelince tekrar deneyin.',
    );
  });

  it('bilinmeyen hatada ham mesaj kullanıcıya geçmez, konsola yazılır', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const e = sqlHatasiniCevir('ERROR: relation "gizli_tablo" does not exist');
    expect(e.message).toBe('Beklenmeyen bir hata oluştu.');
    expect(e.message).not.toContain('gizli_tablo');
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('anahtar kelime olarak aranır, başka bir kelimenin parçası eşleşmez', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(sqlHatasiniCevir('abonelik_pasif_degil').message).toBe('Beklenmeyen bir hata oluştu.');
    log.mockRestore();
  });
});

describe('supabaseRpc', () => {
  it('sonucu döndürür, hatada Türkçe RepoError fırlatır', async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({ data: 42, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'abonelik_pasif' } });
    const ist = supabaseRpc({ rpc } as never);
    expect(await ist.cagir<number>('f', { a: 1 })).toBe(42);
    expect(rpc).toHaveBeenCalledWith('f', { a: 1 });
    await expect(ist.cagir('f')).rejects.toThrow('Aboneliğiniz pasif');
  });
});
