-- Usta Defteri: en son çalışan izin dosyası. Sıra: sema.sql → guvenlik.sql → islemler.sql → izinler.sql
-- anon hiçbir tabloya ve fonksiyona erişemez; yalnız aşağıda açıkça izin verilenler.
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon, public;
grant execute on all functions in schema public to authenticated, service_role;
-- Yalnız Edge Function (service_role) çağırır
revoke execute on function davet_kullan(text, text, uuid) from authenticated;
revoke execute on function kayit_birlestir_ek(uuid, uuid) from authenticated;
-- Girişsiz takip sayfası
grant execute on function takip_goruntule(text) to anon;
revoke execute on function randevu_uye_kilitle(uuid) from authenticated;
revoke execute on function sonraki_is_emri_no(uuid) from authenticated;
revoke execute on function abonelik_yazma_denetimi() from authenticated;
revoke execute on function aralik_dolu_mu(uuid, date, text, uuid) from authenticated;
revoke execute on function ayni_dukkan_denetimi() from authenticated;
revoke execute on function teklif_kalem_denetimi() from authenticated;
revoke execute on function teslim_kilidi() from authenticated;
revoke execute on function is_emri_teslim_kilidi() from authenticated;
revoke execute on function musteri_korunan_alanlar() from authenticated;
revoke execute on function dukkan_korunan_alanlar() from authenticated;
-- Uygulama SQL yardımcıları: yalnız diğer güvenli fonksiyonların içinden çağrılır
revoke execute on function musteri_coz(uuid, jsonb) from authenticated;
revoke execute on function musteri_bakiyesi(uuid) from authenticated;
revoke execute on function j_kalem(is_emri_kalemleri) from authenticated;
revoke execute on function dogrudan_is_emri_yok() from authenticated;
revoke execute on function is_emri_kilitle(uuid) from authenticated;
revoke execute on function j_stok_hareketi(stok_hareketleri) from authenticated;
