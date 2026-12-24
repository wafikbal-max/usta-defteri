import { describe, expect, it, vi } from 'vitest';
import { RepoError } from '../src/data/types';
import { sqlHatasiniCevir, supabaseRpc } from '../src/data/supabase/rpc';

describe('sqlHatasiniCevir', () => {
  it.each([
    ['yetki_yok', 'Bu işlem için yetkiniz yok.'],
    ['abonelik_pasif', 'Aboneliğiniz pasif ya da deneme süreniz bitti. Kayıtları görebilirsiniz ama değiştiremezsiniz.'],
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
    ['dogrudan_degisiklik_yok', 'Bu bilgi yalnız uygulamadan değiştirilebilir.'],
    ['aciklama_gerekli', 'Açıklama yazın.'],
    ['adet_gecersiz', 'Adet sıfırdan büyük olmalı.'],
    ['fiyat_gecersiz', 'Fiyat hatalı.'],
    ['kdv_gecersiz', 'KDV oranı hatalı.'],
    ['stok_secilmeli', 'Stoktan bir parça seçin.'],
    ['alis_fiyati_gecersiz', 'Alış fiyatı hatalı.'],
    ['alis_fiyati_gerekli', 'Alış fiyatını yazın.'],
    ['parcaci_gerekli', 'Borçlanmak için parçacı seçin.'],
    ['parcaci_bulunamadi', 'Parçacı bulunamadı.'],
    ['stok_karti_bulunamadi', 'Stok kalemi bulunamadı.'],
    ['kalem_bulunamadi', 'Kalem bulunamadı.'],
    ['kalem_teklifte', 'Bu kalem onay bekleyen teklifte. Önce teklifi sonuçlandırın.'],
    ['teklif_bos', 'Teklif için en az bir kalem seçin.'],
    ['teklif_var', 'Bu iş emrinde zaten onay bekleyen bir teklif var.'],
    ['teklif_bulunamadi', 'Teklif bulunamadı.'],
    ['teklif_sonuclanmis', 'Bu teklif zaten sonuçlanmış.'],
    ['teklif_kapali', 'Bu teklif için zaten karar verilmiş.'],
    ['takip_gecersiz', 'Bu bağlantının süresi dolmuş ya da geçersiz.'],
  ])('%s anahtarını Türkçe metne çevirir', (anahtar, metin) => {
    const e = sqlHatasiniCevir(`ERROR: ${anahtar}`);
    expect(e).toBeInstanceOf(RepoError);
    expect(e.message).toBe(metin);
    expect(sqlHatasiniCevir(anahtar).message).toBe(metin);
  });

  it('süresi dolmuş oturumu ve ağ hatasını çevirir', () => {
    expect(sqlHatasiniCevir('JWT expired').message).toBe('Oturumunuzun süresi doldu. Yeniden giriş yapın.');
    expect(sqlHatasiniCevir('TypeError: Failed to fetch').message).toBe('Bağlantı yok. İnternet gelince tekrar deneyin.');
    expect(sqlHatasiniCevir('TypeError: Load failed').message).toBe('Bağlantı yok. İnternet gelince tekrar deneyin.');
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
