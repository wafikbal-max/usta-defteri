-- Usta Defteri — Plan 4: talep fotoğraf/videoları (Supabase Storage).
-- Sıra: … → panel → talep → medya → izinler. Tekrar çalıştırılabilir.
-- Bucket özel: dosyalar yalnız imzalı adresle (1 saat) açılır. Yol: <dukkan_id>/<talep_id>/<uuid>.<uzantı>
-- Talep başına en çok 4 fotoğraf + 1 video sınırı talep_medya_ekle'de (islemler.sql), Storage'da klasör başına 5 dosya;
-- istemci önce dosyayı yükler, sonra kaydı ekler, sunucu kaydı reddederse dosyayı siler.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('talep-medya', 'talep-medya', false, 26214400,
        array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
                               allowed_mime_types = excluded.allowed_mime_types;

-- Yolun dükkân ve talep klasörlerini güvenle çözer; bozuk yolda null döner
create or replace function talep_medya_klasoru(p_yol text, out o_dukkan uuid, out o_talep uuid)
  language plpgsql immutable set search_path = public as $$
declare k text[] := storage.foldername(p_yol);
begin
  if array_length(k, 1) is distinct from 2 then return; end if;
  begin
    o_dukkan := k[1]::uuid;
    o_talep := k[2]::uuid;
  exception when others then o_dukkan := null; o_talep := null;
  end;
end $$;

-- Politikaların sorusu: çağıran bu yoldaki dosyayı görebilir / yükleyebilir mi?
-- Talep o dükkânın olmalı; dükkân üyesi ya da talebin müşterisi erişir. (Politika içinden çağrıldığı için istemciye açık kalır;
-- yalnız çağıranın kendi erişimini söyler.)
create or replace function talep_medya_erisimi(p_yol text) returns boolean
  language plpgsql stable security definer set search_path = public as $$
declare k record;
begin
  select * into k from talep_medya_klasoru(p_yol);
  if k.o_dukkan is null or k.o_talep is null then return false; end if;
  if not exists (select 1 from talepler where id = k.o_talep and dukkan_id = k.o_dukkan) then return false; end if;
  return dukkan_uyesi_mi(k.o_dukkan) or talep_benim_mi(k.o_talep);
end $$;

drop policy if exists talep_medya_oku on storage.objects;
create policy talep_medya_oku on storage.objects for select to authenticated
  using (bucket_id = 'talep-medya' and talep_medya_erisimi(name));

-- Yükleme sorusu: erişim + talep açık + (müşteri ya da aktif dükkânın üyesi) + klasörde 5'ten az dosya.
-- Kayıt sınırı (4 foto + 1 video) talep_medya_ekle'de; bu kontrol kaydı atlayıp doğrudan Storage'a yüklemeyi de sınırlar.
-- (Aynı anda gelen yüklemeler sınırı en fazla birkaç dosya aşabilir; dosya başına 25 MB sınırı ayrıca kovada.)
create or replace function talep_medya_yuklenebilir(p_yol text) returns boolean
  language plpgsql stable security definer set search_path = public as $$
declare k record; t talepler; v_onek text;
begin
  select * into k from talep_medya_klasoru(p_yol);
  if k.o_dukkan is null or k.o_talep is null then return false; end if;
  select * into t from talepler where id = k.o_talep and dukkan_id = k.o_dukkan;
  if t.id is null or t.durum not in ('yeni', 'cevaplandi', 'randevu_alindi') then return false; end if;
  if not (talep_benim_mi(t.id) or (dukkan_uyesi_mi(t.dukkan_id) and dukkan_aktif_mi(t.dukkan_id))) then return false; end if;
  v_onek := t.dukkan_id::text || '/' || t.id::text || '/';
  return (select count(*) from storage.objects o where o.bucket_id = 'talep-medya' and left(o.name, length(v_onek)) = v_onek) < 5;
end $$;

drop policy if exists talep_medya_yukle on storage.objects;
create policy talep_medya_yukle on storage.objects for insert to authenticated
  with check (bucket_id = 'talep-medya' and talep_medya_yuklenebilir(name));

-- Silme: yükleyen ya da dükkân üyesi (kayıt reddedilince yetim dosya temizliği)
drop policy if exists talep_medya_sil on storage.objects;
create policy talep_medya_sil on storage.objects for delete to authenticated
  using (bucket_id = 'talep-medya' and talep_medya_erisimi(name)
         and (owner = auth.uid() or (dukkan_uyesi_mi((talep_medya_klasoru(name)).o_dukkan)
                                     and dukkan_aktif_mi((talep_medya_klasoru(name)).o_dukkan))));

-- Ücretsiz planda 1 GB: panelde doluluk göstergesi için (yalnız sahip)
create or replace function medya_kullanimi(p_dukkan uuid) returns jsonb
  language plpgsql stable security definer set search_path = public, storage as $$
begin
  if not dukkan_sahibi_mi(p_dukkan) then raise exception 'yetki_yok'; end if;
  return (select jsonb_build_object('bayt', coalesce(sum(coalesce((o.metadata->>'size')::bigint, 0)), 0), 'dosya', count(*))
            from storage.objects o
           where o.bucket_id = 'talep-medya' and left(o.name, 37) = p_dukkan::text || '/');
end $$;
