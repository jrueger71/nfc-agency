-- ============================================================================
-- NFC — bucket privado para contratos y documentos generados
-- ============================================================================
-- Bucket: nfc-docs (privado, solo PDF, hasta 25 MB).
-- player-media sigue público para fotos, logo y noticias.
--
-- Aplicar en Supabase → SQL Editor del proyecto NFC.
-- Después: desplegar el frontend nuevo y ejecutar la migración de archivos
-- existentes (scripts/migrar-documentos-privados.mjs) con service role.
-- ============================================================================

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nfc-docs', 'nfc-docs', false, 26214400, array['application/pdf'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists nfc_private_docs_read on storage.objects;
drop policy if exists nfc_private_docs_insert on storage.objects;
drop policy if exists nfc_private_docs_update on storage.objects;
drop policy if exists nfc_private_docs_delete on storage.objects;

-- Lectura: cualquier rol válido del equipo (el bucket es privado; las URLs
-- firmadas se generan después de pasar por esta policy).
create policy nfc_private_docs_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'nfc-docs'
    and (select private.current_app_role()) is not null
  );

-- Escritura: solo admin/agente, igual que los formularios de contratos.
create policy nfc_private_docs_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'nfc-docs'
    and (select private.current_app_role()) in ('admin', 'agente')
  );

create policy nfc_private_docs_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'nfc-docs'
    and (select private.current_app_role()) in ('admin', 'agente')
  )
  with check (
    bucket_id = 'nfc-docs'
    and (select private.current_app_role()) in ('admin', 'agente')
  );

create policy nfc_private_docs_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'nfc-docs'
    and (select private.current_app_role()) in ('admin', 'agente')
  );

commit;

-- ============================================================================
-- VERIFICACIÓN
-- ============================================================================
-- select id, name, public, file_size_limit, allowed_mime_types
-- from storage.buckets where id in ('player-media', 'nfc-docs');
--   nfc-docs => public = false
--
-- select policyname, cmd, roles, qual, with_check
-- from pg_policies
-- where schemaname = 'storage' and tablename = 'objects'
--   and (qual ilike '%nfc-docs%' or with_check ilike '%nfc-docs%' or policyname ilike '%private_docs%')
-- order by policyname;
--   Deben aparecer 4 policies nfc_private_docs_*.
-- ============================================================================
