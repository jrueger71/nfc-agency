-- ============================================================================
-- NFC — cierre de escritura anónima/autenticada en Storage (player-media)
-- ============================================================================
-- Aplicar en Supabase → SQL Editor del proyecto NFC.
-- Reemplaza las policies defectuosas detectadas el 18-12-2026:
--   allow_update_storage  → UPDATE para PUBLIC (incluido anon) solo por bucket
--   auth_update_media     → UPDATE para cualquier authenticated
--   auth_upload_media     → INSERT para cualquier authenticated
--   auth_delete_media     → DELETE para cualquier authenticated
--   public_read_storage   → SELECT duplicado
--   public_read_media     → SELECT público (se reemplaza por una única policy)
--
-- IMPORTANTE: player-media sigue siendo un bucket público. Esta migración
-- cierra la escritura, pero NO impide que una URL directa de un contrato o
-- documento guardado en ese bucket siga siendo legible sin login. La separación
-- de documentos a un bucket privado se hará en una fase posterior.
-- ============================================================================

begin;

drop policy if exists allow_update_storage on storage.objects;
drop policy if exists auth_update_media on storage.objects;
drop policy if exists auth_upload_media on storage.objects;
drop policy if exists auth_delete_media on storage.objects;
drop policy if exists public_read_storage on storage.objects;
drop policy if exists public_read_media on storage.objects;

-- Lectura pública únicamente del bucket de medios.
create policy nfc_player_media_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'player-media');

-- Escritura: solo admin/agente con rol válido en user_roles.
create policy nfc_player_media_staff_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'player-media'
    and (select private.current_app_role()) in ('admin', 'agente')
  );

create policy nfc_player_media_staff_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'player-media'
    and (select private.current_app_role()) in ('admin', 'agente')
  )
  with check (
    bucket_id = 'player-media'
    and (select private.current_app_role()) in ('admin', 'agente')
  );

create policy nfc_player_media_staff_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'player-media'
    and (select private.current_app_role()) in ('admin', 'agente')
  );

commit;

-- ============================================================================
-- VERIFICACIÓN (ejecutar por separado después de aplicar)
-- ============================================================================
-- select policyname, cmd, roles, qual, with_check
-- from pg_policies
-- where schemaname = 'storage' and tablename = 'objects'
-- order by policyname;
--
-- Resultado esperado para player-media (4 policies):
--   nfc_player_media_public_read  SELECT  {anon,authenticated}
--   nfc_player_media_staff_insert INSERT  {authenticated}
--   nfc_player_media_staff_update UPDATE  {authenticated}
--   nfc_player_media_staff_delete DELETE  {authenticated}
--
-- No deben aparecer: allow_update_storage, auth_upload_media,
-- auth_update_media, auth_delete_media, public_read_media, public_read_storage.
-- ============================================================================
