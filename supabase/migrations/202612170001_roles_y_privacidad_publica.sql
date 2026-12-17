-- ============================================================================
-- NFC Agency — endurecimiento de roles, RLS y estadísticas públicas
-- ============================================================================
-- ESTADO: propuesta NO aplicada. El conector de Supabase de esta sesión está
-- apuntando a otra base (catálogo/cotizaciones), no al proyecto NFC
-- qgjdphqmwgrkwfbxbyhc. Revisar y aplicar desde una sesión conectada a NFC,
-- idealmente sobre una copia/staging. Hacer respaldo antes.
--
-- Objetivo:
--   1. La autorización deja de depender de la UI: RLS exige un rol válido de
--      user_roles. Un usuario autenticado sin rol ya no obtiene acceso total.
--   2. user_roles deja de ser editable por cualquier usuario autenticado.
--   3. Los permisos de escritura se alinean con las rutas/acciones actuales
--      de la app (admin, agente, socio, digitador, visor).
--   4. player_media solo es público si el jugador está en la landing pública.
--   5. player_stats deja de exponer toda la fila al público: se publica solo
--      el resumen de los campos habilitados en stats_campos_publicos.
--
-- ANTES DE APLICAR:
--   - Revisar la matriz de escritura con el negocio (ver docs/REVISION...).
--   - Revisar también las policies de storage.objects del bucket player-media:
--     esta migración NO las modifica.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. Esquema privado con el rol efectivo del usuario autenticado
-- ----------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
revoke all on schema private from anon;
grant usage on schema private to authenticated;

create or replace function private.current_app_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select ur.role::text
  from public.user_roles ur
  where ur.user_id = auth.uid()
    and ur.role::text in ('admin', 'agente', 'socio', 'digitador', 'visor')
  limit 1;
$$;

revoke all on function private.current_app_role() from public;
revoke all on function private.current_app_role() from anon;
grant execute on function private.current_app_role() to authenticated;

comment on function private.current_app_role() is
  'Rol válido del usuario autenticado. Devuelve NULL si no tiene fila o el rol es desconocido. Lee user_roles como definer para evitar recursión de RLS.';

-- ----------------------------------------------------------------------------
-- 2. Reemplazar las policies antiguas "authenticated = permiso total"
--    Se enumeran solo tablas de la app NFC. admin_users se dejó fuera del loop
--    y se bloquea explícitamente más abajo.
-- ----------------------------------------------------------------------------
do $migration$
declare
  pol record;
begin
  for pol in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = any (array[
        'players', 'contact_info', 'club_contracts', 'club_info',
        'agency_contracts', 'transactions', 'player_stats', 'player_clauses',
        'player_media', 'competitions', 'noticias', 'shoe_sizes',
        'shoe_orders', 'shoe_order_groups', 'scouting', 'scouting_contacts',
        'user_roles', 'generated_documents'
      ])
  loop
    execute format('drop policy %I on %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  end loop;
end
$migration$;

alter table public.players                enable row level security;
alter table public.contact_info           enable row level security;
alter table public.club_contracts         enable row level security;
alter table public.club_info              enable row level security;
alter table public.agency_contracts       enable row level security;
alter table public.transactions           enable row level security;
alter table public.player_stats           enable row level security;
alter table public.player_clauses         enable row level security;
alter table public.player_media           enable row level security;
alter table public.competitions           enable row level security;
alter table public.noticias               enable row level security;
alter table public.shoe_sizes             enable row level security;
alter table public.shoe_orders            enable row level security;
alter table public.shoe_order_groups      enable row level security;
alter table public.scouting               enable row level security;
alter table public.scouting_contacts      enable row level security;
alter table public.user_roles             enable row level security;
alter table public.generated_documents    enable row level security;
alter table public.admin_users            enable row level security;

-- admin_users está vacía y sin uso en la app. Se cierra por completo.
revoke all on table public.admin_users from anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. players
--    Staff válido: lectura completa. Público: solo filas de la landing.
--    La UI actual no borra jugadores; solo admin puede hacerlo por API.
-- ----------------------------------------------------------------------------
create policy players_select_staff on public.players
  for select to authenticated
  using ((select private.current_app_role()) is not null);

create policy players_select_public on public.players
  for select to anon, authenticated
  using (mostrar_en_landing is true);

create policy players_insert_staff on public.players
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente'));

create policy players_update_staff on public.players
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'))
  with check ((select private.current_app_role()) in ('admin', 'agente'));

create policy players_delete_admin on public.players
  for delete to authenticated
  using ((select private.current_app_role()) = 'admin');

-- ----------------------------------------------------------------------------
-- 4. contact_info (datos personales; solo admin/agente)
-- ----------------------------------------------------------------------------
create policy contact_info_staff_select on public.contact_info
  for select to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'));

create policy contact_info_staff_insert on public.contact_info
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente'));

create policy contact_info_staff_update on public.contact_info
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'))
  with check ((select private.current_app_role()) in ('admin', 'agente'));

create policy contact_info_admin_delete on public.contact_info
  for delete to authenticated
  using ((select private.current_app_role()) = 'admin');

-- ----------------------------------------------------------------------------
-- 5. Contratos e historia (lectura para staff; edición admin/agente)
-- ----------------------------------------------------------------------------
create policy club_contracts_staff_select on public.club_contracts
  for select to authenticated
  using ((select private.current_app_role()) is not null);
create policy club_contracts_staff_insert on public.club_contracts
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente'));
create policy club_contracts_staff_update on public.club_contracts
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'))
  with check ((select private.current_app_role()) in ('admin', 'agente'));
create policy club_contracts_admin_delete on public.club_contracts
  for delete to authenticated
  using ((select private.current_app_role()) = 'admin');

create policy agency_contracts_staff_select on public.agency_contracts
  for select to authenticated
  using ((select private.current_app_role()) is not null);
create policy agency_contracts_staff_insert on public.agency_contracts
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente'));
create policy agency_contracts_staff_update on public.agency_contracts
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'))
  with check ((select private.current_app_role()) in ('admin', 'agente'));
create policy agency_contracts_admin_delete on public.agency_contracts
  for delete to authenticated
  using ((select private.current_app_role()) = 'admin');

-- club_info está deprecada, pero la app aún la consulta en Dashboard/Docs.
create policy club_info_staff_select on public.club_info
  for select to authenticated
  using ((select private.current_app_role()) is not null);
create policy club_info_staff_insert on public.club_info
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente'));
create policy club_info_staff_update on public.club_info
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'))
  with check ((select private.current_app_role()) in ('admin', 'agente'));
create policy club_info_admin_delete on public.club_info
  for delete to authenticated
  using ((select private.current_app_role()) = 'admin');

-- ----------------------------------------------------------------------------
-- 6. transactions (lectura staff; alta admin/agente/digitador; baja admin)
-- ----------------------------------------------------------------------------
create policy transactions_staff_select on public.transactions
  for select to authenticated
  using ((select private.current_app_role()) is not null);
create policy transactions_staff_insert on public.transactions
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente', 'digitador'));
create policy transactions_staff_update on public.transactions
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'))
  with check ((select private.current_app_role()) in ('admin', 'agente'));
create policy transactions_admin_delete on public.transactions
  for delete to authenticated
  using ((select private.current_app_role()) = 'admin');

-- ----------------------------------------------------------------------------
-- 7. player_stats y player_clauses
--    La lectura pública de player_stats se hace exclusivamente a través de
--    player_stats_public (creada más abajo). La tabla base queda solo para staff.
-- ----------------------------------------------------------------------------
create policy player_stats_staff_select on public.player_stats
  for select to authenticated
  using ((select private.current_app_role()) is not null);
create policy player_stats_editor_insert on public.player_stats
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente', 'socio'));
create policy player_stats_editor_update on public.player_stats
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente', 'socio'))
  with check ((select private.current_app_role()) in ('admin', 'agente', 'socio'));
create policy player_stats_editor_delete on public.player_stats
  for delete to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente', 'socio'));

create policy player_clauses_staff_select on public.player_clauses
  for select to authenticated
  using ((select private.current_app_role()) is not null);
create policy player_clauses_editor_insert on public.player_clauses
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente', 'socio'));
create policy player_clauses_editor_update on public.player_clauses
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente', 'socio'))
  with check ((select private.current_app_role()) in ('admin', 'agente', 'socio'));
create policy player_clauses_editor_delete on public.player_clauses
  for delete to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente', 'socio'));

-- ----------------------------------------------------------------------------
-- 8. player_media
--    Lectura pública solo si el jugador está publicado en la landing.
--    Esto corrige la fila huérfana detectada: existía 1 foto pública de un
--    jugador ausente de players_public_landing.
-- ----------------------------------------------------------------------------
create policy player_media_staff_select on public.player_media
  for select to authenticated
  using ((select private.current_app_role()) is not null);

create policy player_media_public_select on public.player_media
  for select to anon, authenticated
  using (
    exists (
      select 1
      from public.players p
      where p.id = player_media.player_id
        and p.mostrar_en_landing is true
    )
  );

create policy player_media_editor_insert on public.player_media
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente'));
create policy player_media_editor_update on public.player_media
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'))
  with check ((select private.current_app_role()) in ('admin', 'agente'));
create policy player_media_editor_delete on public.player_media
  for delete to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'));

-- ----------------------------------------------------------------------------
-- 9. Competencias, tallas, noticias
-- ----------------------------------------------------------------------------
create policy competitions_public_select on public.competitions
  for select to anon, authenticated using (true);
create policy competitions_admin_insert on public.competitions
  for insert to authenticated with check ((select private.current_app_role()) = 'admin');
create policy competitions_admin_update on public.competitions
  for update to authenticated
  using ((select private.current_app_role()) = 'admin')
  with check ((select private.current_app_role()) = 'admin');
create policy competitions_admin_delete on public.competitions
  for delete to authenticated using ((select private.current_app_role()) = 'admin');

create policy shoe_sizes_public_select on public.shoe_sizes
  for select to anon, authenticated using (true);
create policy shoe_sizes_admin_insert on public.shoe_sizes
  for insert to authenticated with check ((select private.current_app_role()) = 'admin');
create policy shoe_sizes_admin_update on public.shoe_sizes
  for update to authenticated
  using ((select private.current_app_role()) = 'admin')
  with check ((select private.current_app_role()) = 'admin');
create policy shoe_sizes_admin_delete on public.shoe_sizes
  for delete to authenticated using ((select private.current_app_role()) = 'admin');

create policy noticias_public_select on public.noticias
  for select to anon, authenticated using (visible is true);
create policy noticias_admin_select on public.noticias
  for select to authenticated using ((select private.current_app_role()) = 'admin');
create policy noticias_admin_insert on public.noticias
  for insert to authenticated with check ((select private.current_app_role()) = 'admin');
create policy noticias_admin_update on public.noticias
  for update to authenticated
  using ((select private.current_app_role()) = 'admin')
  with check ((select private.current_app_role()) = 'admin');
create policy noticias_admin_delete on public.noticias
  for delete to authenticated using ((select private.current_app_role()) = 'admin');

-- ----------------------------------------------------------------------------
-- 10. Scouting (solo admin/agente/socio; nunca se borra un jugador scouteado)
-- ----------------------------------------------------------------------------
create policy scouting_staff_select on public.scouting
  for select to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente', 'socio'));
create policy scouting_staff_insert on public.scouting
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente', 'socio'));
create policy scouting_staff_update on public.scouting
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente', 'socio'))
  with check ((select private.current_app_role()) in ('admin', 'agente', 'socio'));
create policy scouting_admin_delete on public.scouting
  for delete to authenticated using ((select private.current_app_role()) = 'admin');

create policy scouting_contacts_staff_select on public.scouting_contacts
  for select to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente', 'socio'));
create policy scouting_contacts_staff_insert on public.scouting_contacts
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente', 'socio'));
create policy scouting_contacts_staff_update on public.scouting_contacts
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente', 'socio'))
  with check ((select private.current_app_role()) in ('admin', 'agente', 'socio'));
create policy scouting_contacts_staff_delete on public.scouting_contacts
  for delete to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente', 'socio'));

-- ----------------------------------------------------------------------------
-- 11. Pedidos de botines (lectura staff; alta/edición admin/agente; baja admin)
-- ----------------------------------------------------------------------------
create policy shoe_orders_staff_select on public.shoe_orders
  for select to authenticated using ((select private.current_app_role()) is not null);
create policy shoe_orders_staff_insert on public.shoe_orders
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente'));
create policy shoe_orders_staff_update on public.shoe_orders
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'))
  with check ((select private.current_app_role()) in ('admin', 'agente'));
create policy shoe_orders_admin_delete on public.shoe_orders
  for delete to authenticated using ((select private.current_app_role()) = 'admin');

create policy shoe_order_groups_staff_select on public.shoe_order_groups
  for select to authenticated using ((select private.current_app_role()) is not null);
create policy shoe_order_groups_staff_insert on public.shoe_order_groups
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente'));
create policy shoe_order_groups_staff_update on public.shoe_order_groups
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'))
  with check ((select private.current_app_role()) in ('admin', 'agente'));
create policy shoe_order_groups_admin_delete on public.shoe_order_groups
  for delete to authenticated using ((select private.current_app_role()) = 'admin');

-- ----------------------------------------------------------------------------
-- 12. Documentos generados (solo admin/agente; ver ruta /admin/documentos/:id)
-- ----------------------------------------------------------------------------
create policy generated_documents_staff_select on public.generated_documents
  for select to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'));
create policy generated_documents_staff_insert on public.generated_documents
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente'));
create policy generated_documents_staff_update on public.generated_documents
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'))
  with check ((select private.current_app_role()) in ('admin', 'agente'));
create policy generated_documents_admin_delete on public.generated_documents
  for delete to authenticated using ((select private.current_app_role()) = 'admin');

-- ----------------------------------------------------------------------------
-- 13. user_roles: cada cuenta ve su propia fila; solo admin gestiona roles.
--     Esto cierra la escalada "cualquier authenticated podía insertarse admin".
-- ----------------------------------------------------------------------------
create policy user_roles_select_self_or_admin on public.user_roles
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.current_app_role()) = 'admin'
  );

create policy user_roles_admin_insert on public.user_roles
  for insert to authenticated
  with check ((select private.current_app_role()) = 'admin');

create policy user_roles_admin_update on public.user_roles
  for update to authenticated
  using ((select private.current_app_role()) = 'admin')
  with check ((select private.current_app_role()) = 'admin');

create policy user_roles_admin_delete on public.user_roles
  for delete to authenticated
  using ((select private.current_app_role()) = 'admin');

-- ----------------------------------------------------------------------------
-- 14. Vistas existentes: forzar RLS del invocador y cerrar su lectura anónima
-- ----------------------------------------------------------------------------
alter view public.players_full_info set (security_invoker = true);
alter view public.player_financial_summary set (security_invoker = true);

revoke all on table public.players_full_info from anon;
revoke all on table public.player_financial_summary from anon;
grant select on table public.players_full_info to authenticated;
grant select on table public.player_financial_summary to authenticated;

-- ----------------------------------------------------------------------------
-- 15. Proyección pública mínima de estadísticas
--     - security definer intencional: el rol anon no tiene acceso a la tabla
--       base. La vista filtra explícitamente por landing/stats_visible y solo
--       devuelve los campos autorizados; nunca notas, tarjetas, fuente,
--       rival, fecha ni competencia.
--     - "partidos" se obtiene contando las filas de la temporada.
--       "minutos", "goles" y "asistencias" quedan en NULL si no están activos.
-- ----------------------------------------------------------------------------
drop view if exists public.player_stats_public;

create view public.player_stats_public
with (security_barrier = true) as
select
  ps.id,
  ps.player_id,
  ps.temporada,
  case
    when coalesce(to_jsonb(p.stats_campos_publicos) ? 'minutos', false)
      then ps.minutos
    else null
  end as minutos,
  case
    when coalesce(to_jsonb(p.stats_campos_publicos) ? 'goles', false)
      then ps.goles
    else null
  end as goles,
  case
    when coalesce(to_jsonb(p.stats_campos_publicos) ? 'asistencias', false)
      then ps.asistencias
    else null
  end as asistencias
from public.player_stats ps
join public.players p on p.id = ps.player_id
where p.mostrar_en_landing is true
  and p.stats_visible is true
  and coalesce(
    to_jsonb(p.stats_campos_publicos) ?| array['partidos', 'minutos', 'goles', 'asistencias'],
    false
  );

comment on view public.player_stats_public is
  'Proyección pública mínima de player_stats. Definir solo tras revisar filtro, columnas y permisos; no agregar notas ni datos internos.';

revoke all on table public.player_stats_public from public, anon, authenticated;
revoke all on table public.player_stats from anon;
grant select on table public.player_stats_public to anon, authenticated;
grant select on table public.player_stats to authenticated;

commit;

-- ============================================================================
-- VERIFICACIÓN SUGERIDA DESPUÉS DE APLICAR (ejecutar por separado)
-- ============================================================================
-- a) get_advisors (security): no deberían quedar policies "auth_all_*".
--    Es esperable un aviso de security_definer_view por player_stats_public:
--    es una vista de proyección intencional, con columnas y filtros revisados.
-- b) Como anon, usando la API REST:
--    - players_public_landing sigue devolviendo el plantel público.
--    - player_stats solo devuelve [] (o 401 por permisos).
--    - player_stats_public devuelve solo las columnas id, player_id,
--      temporada, minutos, goles, asistencias.
--    - player_media no debe devolver la foto del jugador oculto.
--    - user_roles, transactions, contact_info, scouting: [] o 401.
-- c) Con una cuenta de cada rol (no usar la cuenta admin para todo):
--    - visor: lee Dashboard; no puede insertar/editar/borrar.
--    - digitador: puede insertar transactions; no gestiona jugadores/usuarios.
--    - socio: puede editar stats/scouting; no entra a user_roles.
--    - agente: crea/edita jugadores/contratos/transacciones; no gestiona roles
--      ni borra pedidos de botines.
--    - admin: conserva todas las operaciones de la app.
-- d) Volver a probar en la app: login, Dashboard, Usuarios, MediaUploader,
--    PlayerDetail (foto/estadísticas) y creación de usuario vía Edge Function.
-- ============================================================================
