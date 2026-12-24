-- Usta Defteri: en son çalışan izin dosyası. Sıra: sema → guvenlik → islemler → uygulama → giris → panel → talep → medya → kayit → aktarim → bakim → demo → deneme → izinler (hepsi).
-- anon hiçbir tabloya ve fonksiyona erişemez; yalnız aşağıda açıkça izin verilenler.
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon, public;
grant execute on all functions in schema public to authenticated, service_role;
-- Yalnız Edge Function (service_role) çağırır
revoke execute on function davet_kullan(text, text, uuid) from authenticated;
revoke execute on function kayit_birlestir_ek(uuid, uuid) from authenticated;
-- Girişsiz takip sayfası
grant execute on function takip_goruntule(text) to anon;
grant execute on function takip_teklif_karari(text, uuid, text, text) to anon;
revoke execute on function randevu_uye_kilitle(uuid) from authenticated;
revoke execute on function sonraki_is_emri_no(uuid) from authenticated;
revoke execute on function abonelik_yazma_denetimi() from authenticated;
revoke execute on function dukkan_degismez() from authenticated;
revoke execute on function aralik_dolu_mu(uuid, date, text, uuid) from authenticated;
revoke execute on function ayni_dukkan_denetimi() from authenticated;
revoke execute on function teklif_kalem_denetimi() from authenticated;
revoke execute on function teslim_kilidi() from authenticated;
revoke execute on function is_emri_teslim_kilidi() from authenticated;
revoke execute on function musteri_korunan_alanlar() from authenticated;
revoke execute on function is_emri_korunan_alanlar() from authenticated;
revoke execute on function dukkan_korunan_alanlar() from authenticated;
-- Uygulama SQL yardımcıları: yalnız diğer güvenli fonksiyonların içinden çağrılır
revoke execute on function musteri_coz(uuid, jsonb) from authenticated;
revoke execute on function musteri_bakiyesi(uuid) from authenticated;
revoke execute on function j_kalem(is_emri_kalemleri) from authenticated;
revoke execute on function dogrudan_is_emri_yok() from authenticated;
revoke execute on function is_emri_kilitle(uuid) from authenticated;
revoke execute on function j_stok_hareketi(stok_hareketleri) from authenticated;
-- Kalem ve teklif iç yardımcıları (Task 4): yalnız kalem_ekle / kalem_guncelle / kalem_sil / teklif fonksiyonlarının içinden
revoke execute on function kalem_normalize(jsonb) from authenticated;
revoke execute on function kalem_stok_esitle(uuid, uuid, uuid, uuid, numeric) from authenticated;
revoke execute on function kalem_teklifte_mi(uuid, uuid) from authenticated;
revoke execute on function kalem_stogunu_esitle(is_emri_kalemleri) from authenticated;
revoke execute on function teklif_onay_metni(uuid) from authenticated;
revoke execute on function teklif_karari_uygula(uuid, text, text, text) from authenticated;
revoke execute on function teklif_kalem_karari_uygula(uuid, uuid[], text, text) from authenticated;
revoke execute on function teklif_karar_metni(uuid, uuid[]) from authenticated;
revoke execute on function onay_tl(bigint) from authenticated;
-- Cari ve şablon iç yardımcıları (Task 5): yalnız odeme_ekle / is_emri_teslim_et / tetikleyici içinden
revoke execute on function tahsilat_yaz(uuid, bigint, text, uuid, timestamptz) from authenticated;
-- Plan 1 tahsilatı: tahsilat_yaz'ın denetimlerini (iş emri aynı müşteri, yöntem, kasa açıklaması) atlar; uygulama odeme_ekle kullanır
revoke execute on function tahsilat_kaydet(uuid, bigint, text, uuid, text) from authenticated;
revoke execute on function varsayilan_sablonlar() from authenticated;
revoke execute on function varsayilan_sablonlari_ekle() from authenticated;
revoke execute on function j_sablon(mesaj_sablonlari) from authenticated;
-- Stok, parçacı ve kasa iç yardımcıları (Task 6): yalnız diğer güvenli fonksiyonların içinden
revoke execute on function beklenen_nakit(uuid, date) from authenticated;
revoke execute on function j_stok_karti(stok_kartlari, bigint) from authenticated;
revoke execute on function j_parcaci(parcacilar) from authenticated;
revoke execute on function j_parcaci_hareketi(parcaci_hareketleri) from authenticated;
revoke execute on function j_kasa(kasa_hareketleri) from authenticated;
revoke execute on function j_gun_sonu(gun_sonlari) from authenticated;
-- Davet kodu deneme sınırı ve hesap kurtarma (Task 9): yalnız Edge Function (service_role)
revoke execute on function davet_denemesi_kaydet(text) from authenticated;
revoke execute on function davet_kontrol(text, text) from authenticated;
revoke execute on function davet_eslesen(text, text) from authenticated;
revoke execute on function hesap_baska_dukkanda_mi(uuid, uuid) from authenticated;
revoke execute on function hesap_oturumlarini_kapat(uuid) from authenticated;
revoke execute on function hesap_kimligi_bul(text) from authenticated;
revoke execute on function davet_kullan_kurtarma(text, text, uuid) from authenticated;
-- Çalışan daveti (Plan 3): yalnız Edge Function calisan-katil (service_role); kod yardımcıları iç kullanım
revoke execute on function calisan_davet_kontrol(text, text) from authenticated;
revoke execute on function calisan_davet_kullan(text, text, uuid) from authenticated;
revoke execute on function calisan_davet_eslesen(text, text) from authenticated;
revoke execute on function calisan_davet_kod_ozeti(uuid, text) from authenticated;
-- Plan 3 iç yardımcıları: üyelik kontrolü yapmaz, yalnız musteri_olustur / musteri_guncelle / arac_* / musteri_ozetleri içinden
revoke execute on function musteri_ayrinti_yaz(uuid, jsonb) from authenticated;
revoke execute on function arac_ayrinti_yaz(uuid, jsonb) from authenticated;
revoke execute on function musteri_uygulama_durumu(uuid, uuid) from authenticated;
-- Plan 4 iç yardımcıları (talep.sql / islemler.sql): yalnız diğer güvenli fonksiyonların içinden
revoke execute on function talep_fiyatini_kaleme_tasi(uuid, uuid) from authenticated;
revoke execute on function j_talep(talepler) from authenticated;
revoke execute on function j_talep_cevabi(talep_cevaplari) from authenticated;
revoke execute on function j_randevu(randevular) from authenticated;
revoke execute on function talep_dukkan_okunmamis_mi(talepler) from authenticated;
revoke execute on function talep_randevularini_kapat(uuid, uuid, uuid) from authenticated;
revoke execute on function j_randevu_satiri(randevular, dukkan_ayarlari) from authenticated;
-- Kendi kendine kayıt (kayit.sql): hesap açma ve kayıt yazma yalnız Edge Function kendi-kaydol (service_role)
revoke execute on function hesap_telefonu(uuid) from authenticated;
revoke execute on function kendi_kaydi_yaz(uuid, text, text, text, text, text) from authenticated;
revoke execute on function dukkan_kodu_var_mi(text) from authenticated;
revoke execute on function kendi_kaydi_ac(uuid, text, text, text) from authenticated;
-- Bakım iç yardımcısı (bakim.sql): yalnız bakım fonksiyonlarının içinden
revoke execute on function j_bakim(bakimlar) from authenticated;
revoke execute on function arac_km_ozeti(uuid, date) from authenticated;
-- Demo talepleri (demo.sql): yazma yalnız Edge Function demo-talebi (service_role); tabloya istemci hiç dokunmaz
revoke all on demo_talepleri, demo_istek_sayaci from authenticated;
revoke execute on function demo_talebi_kaydet(text, jsonb) from authenticated;
revoke execute on function demo_eskileri_sil() from authenticated;
-- Ücretsiz deneme (deneme.sql): yalnız Edge Function dukkan-ac (service_role); tablolara istemci hiç dokunmaz
revoke all on deneme_kayitlari, deneme_istek_sayaci from authenticated;
revoke execute on function deneme_istek_say(text) from authenticated;
revoke execute on function deneme_dukkani_ac(uuid, jsonb) from authenticated;
