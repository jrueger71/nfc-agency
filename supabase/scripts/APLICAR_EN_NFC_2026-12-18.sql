-- ============================================================================
-- NFC — APLICACIÓN CONSOLIDADA · 2026-12-18
-- ============================================================================
-- Copiar TODO este archivo y ejecutar UNA VEZ en Supabase → SQL Editor,
-- conectado al proyecto NFC (qgjdphqmwgrkwfbxbyhc).
-- Contiene: RLS/roles, tablas de historial/rendimiento/evolución física y
-- datos de las capturas Transfermarkt + evaluaciones físicas.
-- Para aplicar solo la carga de datos (si las partes 1 y 2 ya se ejecutaron)
-- usar supabase/migrations/202612180002_datos_transfermarkt_y_fisico.sql.
-- ============================================================================



-- ===================== PARTE 1/3 · 202612170001_roles_y_privacidad_publica.sql =====================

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


-- ===================== PARTE 2/3 · 202612180001_historial_rendimiento_fisico.sql =====================

-- ============================================================================
-- NFC Agency — historial de fichajes, rendimiento agregado y evolución física
-- ============================================================================
-- Requiere que private.current_app_role() exista (migración 202612170001).
-- Para aplicar todo junto usar supabase/scripts/APLICAR_EN_NFC_2026-12-18.sql.
-- ============================================================================

begin;

-- Campos de perfil que no caben en la categoría genérica de posición ni en
-- una única nacionalidad.
alter table public.players add column if not exists position_detail text;
alter table public.players add column if not exists nationality_secondary text;

-- ----------------------------------------------------------------------------
-- Historial de fichajes (Transfermarkt u otra fuente)
-- ----------------------------------------------------------------------------
create table if not exists public.player_transfer_history (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  temporada text not null,
  fecha date not null,
  club_origen text not null,
  club_destino text not null,
  movimiento text not null default 'Traspaso',
  valor_mercado text,
  coste text,
  es_futuro boolean not null default false,
  fuente text not null default 'Transfermarkt',
  url_fuente text,
  notas text,
  created_at timestamptz not null default now(),
  constraint player_transfer_history_unique
    unique (player_id, fecha, club_origen, club_destino, movimiento, fuente)
);

create index if not exists player_transfer_history_player_date_idx
  on public.player_transfer_history (player_id, fecha desc);

-- ----------------------------------------------------------------------------
-- Rendimiento agregado por competencia (no reemplaza el registro partido a partido)
-- temporada = '2026' para una temporada; 'Carrera' para el resumen de toda la carrera.
-- ----------------------------------------------------------------------------
create table if not exists public.player_competition_stats (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  temporada text not null,
  competencia text not null,
  partidos integer not null default 0,
  goles integer,
  asistencias integer,
  minutos integer,
  minutos_por_gol integer,
  goles_encajados integer,
  porterias_cero integer,
  tarjetas_amarillas integer,
  tarjetas_rojas integer,
  fuente text not null default 'Transfermarkt',
  fecha_actualizacion date not null default current_date,
  url_fuente text,
  created_at timestamptz not null default now(),
  constraint player_competition_stats_unique
    unique (player_id, temporada, competencia, fuente)
);

create index if not exists player_competition_stats_player_idx
  on public.player_competition_stats (player_id, temporada);

-- ----------------------------------------------------------------------------
-- Mediciones físicas fechadas.
-- tipo = 'antropometria' | 'carga_partido' | 'otro'
-- Los campos principales se usan para tablas/gráficos; "datos" guarda el
-- detalle de cada informe (pliegues, zonas, GPS, etc.).
-- ----------------------------------------------------------------------------
create table if not exists public.player_physical_measurements (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  fecha date not null,
  tipo text not null default 'antropometria',
  peso_kg numeric(6,2),
  altura_cm numeric(6,2),
  grasa_pct numeric(6,2),
  masa_muscular_kg numeric(6,2),
  masa_muscular_pct numeric(6,2),
  datos jsonb not null default '{}'::jsonb,
  notas text,
  fuente text not null default 'Manual',
  creado_por_email text,
  created_at timestamptz not null default now(),
  constraint player_physical_measurements_unique
    unique (player_id, fecha, tipo)
);

create index if not exists player_physical_measurements_player_date_idx
  on public.player_physical_measurements (player_id, fecha desc);

-- ----------------------------------------------------------------------------
-- Permisos y RLS
-- ----------------------------------------------------------------------------
alter table public.player_transfer_history enable row level security;
alter table public.player_competition_stats enable row level security;
alter table public.player_physical_measurements enable row level security;

revoke all on table public.player_transfer_history from anon, authenticated;
revoke all on table public.player_competition_stats from anon, authenticated;
revoke all on table public.player_physical_measurements from anon, authenticated;

grant select, insert, update, delete on table public.player_transfer_history to authenticated;
grant select, insert, update, delete on table public.player_competition_stats to authenticated;
grant select, insert, update, delete on table public.player_physical_measurements to authenticated;

-- Historial de fichajes: lectura para personal con rol válido; escritura admin/agente.
drop policy if exists transfer_history_staff_select on public.player_transfer_history;
create policy transfer_history_staff_select on public.player_transfer_history
  for select to authenticated
  using ((select private.current_app_role()) is not null);

drop policy if exists transfer_history_editor_insert on public.player_transfer_history;
create policy transfer_history_editor_insert on public.player_transfer_history
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente'));

drop policy if exists transfer_history_editor_update on public.player_transfer_history;
create policy transfer_history_editor_update on public.player_transfer_history
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'))
  with check ((select private.current_app_role()) in ('admin', 'agente'));

drop policy if exists transfer_history_editor_delete on public.player_transfer_history;
create policy transfer_history_editor_delete on public.player_transfer_history
  for delete to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'));

-- Rendimiento agregado: misma regla que el historial de fichajes.
drop policy if exists competition_stats_staff_select on public.player_competition_stats;
create policy competition_stats_staff_select on public.player_competition_stats
  for select to authenticated
  using ((select private.current_app_role()) is not null);

drop policy if exists competition_stats_editor_insert on public.player_competition_stats;
create policy competition_stats_editor_insert on public.player_competition_stats
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente'));

drop policy if exists competition_stats_editor_update on public.player_competition_stats;
create policy competition_stats_editor_update on public.player_competition_stats
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'))
  with check ((select private.current_app_role()) in ('admin', 'agente'));

drop policy if exists competition_stats_editor_delete on public.player_competition_stats;
create policy competition_stats_editor_delete on public.player_competition_stats
  for delete to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'));

-- Datos físicos: información interna y sensible; solo admin/agente.
drop policy if exists physical_measurements_staff_select on public.player_physical_measurements;
create policy physical_measurements_staff_select on public.player_physical_measurements
  for select to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'));

drop policy if exists physical_measurements_editor_insert on public.player_physical_measurements;
create policy physical_measurements_editor_insert on public.player_physical_measurements
  for insert to authenticated
  with check ((select private.current_app_role()) in ('admin', 'agente'));

drop policy if exists physical_measurements_editor_update on public.player_physical_measurements;
create policy physical_measurements_editor_update on public.player_physical_measurements
  for update to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'))
  with check ((select private.current_app_role()) in ('admin', 'agente'));

drop policy if exists physical_measurements_editor_delete on public.player_physical_measurements;
create policy physical_measurements_editor_delete on public.player_physical_measurements
  for delete to authenticated
  using ((select private.current_app_role()) in ('admin', 'agente'));

comment on table public.player_transfer_history is
  'Historial de fichajes/cesiones de Transfermarkt u otra fuente, separado de club_contracts.';
comment on table public.player_competition_stats is
  'Rendimiento agregado por competencia/temporada; no reemplaza player_stats (partido a partido).';
comment on table public.player_physical_measurements is
  'Evolución física fechada. Datos internos sensibles: solo admin/agente.';

commit;


-- ===================== PARTE 3/3 · 202612180002_datos_transfermarkt_y_fisico.sql =====================

-- ============================================================================
-- NFC Agency — carga de datos desde capturas Transfermarkt y evaluaciones físicas
-- Fecha de relevamiento: 2026-12-18
-- Requiere: migración 202612180001 (tablas nuevas)
-- ============================================================================

begin;

-- Verificación defensiva: si algún ID no existe, todo el script se revierte.
do $guard$
declare faltantes text;
begin
  with esperados(id, nombre) as (values
    ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, 'Bastian Alonso Gomez Herrera'),
    ('2a425a41-9830-4c02-9b50-618a94bffae6'::uuid, 'Bastian Andres Escobar Leon'),
    ('909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, 'Cesar Bernardo Dutra'),
    ('bc09c3f1-b7cd-4485-bb50-9ef39bb3150f'::uuid, 'Mateo Jesus Gonzalez Cortes'),
    ('786bcc4e-d1b0-410e-a237-97397c934a8f'::uuid, 'Matias Javier Alejandro Riquelme Arias'),
    ('10346eb8-f6e3-430c-8c6a-4f504cd0c1eb'::uuid, 'Rodrigo Alejandro Godoy Tapia')
  )
  select string_agg(esperados.nombre, ', ')
  into faltantes
  from esperados
  where not exists (select 1 from public.players p where p.id = esperados.id);

  if faltantes is not null then
    raise exception 'No se encontraron estos jugadores en public.players: %', faltantes;
  end if;
end
$guard$;

-- ----------------------------------------------------------------------------
-- 1. Perfil: datos que la captura muestra distintos a la base pública
-- ----------------------------------------------------------------------------
update public.players
set position_detail = 'Extremo derecho'
where id = '2a425a41-9830-4c02-9b50-618a94bffae6';

update public.players
set height = 174.2,
    weight = 68.8
where id = '7d87c448-8829-4929-818a-bb772c1f4270';

update public.players
set height = 192,
    nationality = 'Brasil',
    position_detail = 'Portero'
where id = '909831f4-d8c2-4816-a449-0a8389bc446a';

update public.players
set height = 184,
    position_detail = 'Lateral derecho',
    nationality_secondary = 'Brasil'
where id = 'bc09c3f1-b7cd-4485-bb50-9ef39bb3150f';

update public.players
set birth_date = date '2007-06-01',
    position_detail = 'Mediocentro ofensivo'
where id = '786bcc4e-d1b0-410e-a237-97397c934a8f';

update public.players
set height = 172,
    position_detail = 'Extremo izquierdo'
where id = '10346eb8-f6e3-430c-8c6a-4f504cd0c1eb';

-- ----------------------------------------------------------------------------
-- 2. Contrato actual: altas/bajas controladas de club_contracts
--    Los contratos anteriores se conservan inactivos como historial.
-- ----------------------------------------------------------------------------

-- Bastián Gómez: cesión de Católica U21 a Dep. Linares (09-03-2026 a 31-12-2026)
update public.club_contracts
set contract_active = false
where player_id = '7d87c448-8829-4929-818a-bb772c1f4270'
  and contract_active = true
  and not (
    tipo = 'Cesión'
    and club_name = 'Católica U21'
    and club_destino = 'Dep. Linares'
    and fecha_inicio = date '2026-03-09'
  );

insert into public.club_contracts
  (player_id, tipo, club_name, club_destino, position, contract_active,
   fecha_inicio, fecha_fin, transfermarkt_profile, notas)
select
  '7d87c448-8829-4929-818a-bb772c1f4270'::uuid, 'Cesión', 'Católica U21', 'Dep. Linares',
  'Delantero', true, date '2026-03-09', date '2026-12-31',
  'https://www.transfermarkt.es/bastian-gomez/news/spieler/1270531',
  'Actualizado desde captura Transfermarkt 18-12-2026. Retorno programado a Católica U21 el 31-12-2026.'
where not exists (
  select 1 from public.club_contracts
  where player_id = '7d87c448-8829-4929-818a-bb772c1f4270'
    and contract_active = true
    and tipo = 'Cesión'
    and club_name = 'Católica U21'
    and club_destino = 'Dep. Linares'
    and fecha_inicio = date '2026-03-09'
);

-- César Dutra: nuevo contrato activo en Limache desde el 08-09-2026
update public.club_contracts
set contract_active = false
where player_id = '909831f4-d8c2-4816-a449-0a8389bc446a'
  and contract_active = true
  and not (
    tipo = 'Contrato'
    and club_name = 'Limache'
    and fecha_inicio = date '2026-09-08'
  );

insert into public.club_contracts
  (player_id, tipo, club_name, position, contract_active, fecha_inicio, fecha_fin,
   transfermarkt_profile, transfermarkt_valuation, notas)
select
  '909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, 'Contrato', 'Limache', 'Portero', true,
  date '2026-09-08', date '2026-12-31',
  'https://www.transfermarkt.es/cesar/profil/spieler/177776', '75K',
  'Actualizado desde captura Transfermarkt 18-12-2026.'
where not exists (
  select 1 from public.club_contracts
  where player_id = '909831f4-d8c2-4816-a449-0a8389bc446a'
    and contract_active = true
    and tipo = 'Contrato'
    and club_name = 'Limache'
    and fecha_inicio = date '2026-09-08'
);

-- Mateo González: cesión de U. de Chile U21 a Concepción U21 durante 2026
update public.club_contracts
set contract_active = false
where player_id = 'bc09c3f1-b7cd-4485-bb50-9ef39bb3150f'
  and contract_active = true
  and not (
    tipo = 'Cesión'
    and club_name = 'U. de Chile U21'
    and club_destino = 'Concepción U21'
    and fecha_inicio = date '2026-01-01'
  );

insert into public.club_contracts
  (player_id, tipo, club_name, club_destino, position, contract_active,
   fecha_inicio, fecha_fin, transfermarkt_profile, notas)
select
  'bc09c3f1-b7cd-4485-bb50-9ef39bb3150f'::uuid, 'Cesión', 'U. de Chile U21', 'Concepción U21',
  'Defensa', true, date '2026-01-01', date '2026-12-31',
  'https://www.transfermarkt.es/mateo-gonzalez/profil/spieler/1496154',
  'Actualizado desde captura Transfermarkt 18-12-2026. Retorno programado a U. de Chile U21 el 31-12-2026.'
where not exists (
  select 1 from public.club_contracts
  where player_id = 'bc09c3f1-b7cd-4485-bb50-9ef39bb3150f'
    and contract_active = true
    and tipo = 'Cesión'
    and club_name = 'U. de Chile U21'
    and club_destino = 'Concepción U21'
    and fecha_inicio = date '2026-01-01'
);

-- Matías Riquelme: contrato vigente en U. de Chile U21 hasta 31-12-2028
update public.club_contracts
set club_name = 'U. de Chile U21',
    fecha_inicio = date '2026-01-01',
    fecha_fin = date '2028-12-31'
where player_id = '786bcc4e-d1b0-410e-a237-97397c934a8f'
  and contract_active = true;

insert into public.club_contracts
  (player_id, tipo, club_name, position, contract_active, fecha_inicio, fecha_fin, transfermarkt_profile)
select
  '786bcc4e-d1b0-410e-a237-97397c934a8f'::uuid, 'Contrato', 'U. de Chile U21', 'Mediocampista',
  true, date '2026-01-01', date '2028-12-31',
  'https://www.transfermarkt.es/matias-riquelme/profil/spieler/1509832'
where not exists (
  select 1 from public.club_contracts
  where player_id = '786bcc4e-d1b0-410e-a237-97397c934a8f' and contract_active = true
);

-- Rodrigo Godoy: contrato vigente en O'Higgins hasta 31-12-2028 (desde 01-01-2025)
update public.club_contracts
set fecha_inicio = date '2025-01-01',
    fecha_fin = date '2028-12-31',
    transfermarkt_valuation = '250K'
where player_id = '10346eb8-f6e3-430c-8c6a-4f504cd0c1eb'
  and contract_active = true;

insert into public.club_contracts
  (player_id, tipo, club_name, position, contract_active, fecha_inicio, fecha_fin, transfermarkt_profile, transfermarkt_valuation)
select
  '10346eb8-f6e3-430c-8c6a-4f504cd0c1eb'::uuid, 'Contrato', 'O´Higgins', 'Delantero',
  true, date '2025-01-01', date '2028-12-31',
  'https://www.transfermarkt.es/rodrigo-godoy/profil/spieler/1150014', '250K'
where not exists (
  select 1 from public.club_contracts
  where player_id = '10346eb8-f6e3-430c-8c6a-4f504cd0c1eb' and contract_active = true
);

-- Bastián Escobar: contrato en Deportes Concepción desde 01-01-2026, sin fecha de término informada
update public.club_contracts
set club_name = 'Deportes Concepción',
    fecha_inicio = date '2026-01-01',
    fecha_fin = null,
    transfermarkt_valuation = '100K'
where player_id = '2a425a41-9830-4c02-9b50-618a94bffae6'
  and contract_active = true;

insert into public.club_contracts
  (player_id, tipo, club_name, position, contract_active, fecha_inicio, fecha_fin,
   transfermarkt_profile, transfermarkt_valuation)
select
  '2a425a41-9830-4c02-9b50-618a94bffae6'::uuid, 'Contrato', 'Deportes Concepción', 'Delantero',
  true, date '2026-01-01', null,
  'https://www.transfermarkt.es/bastian-escobar/profil/spieler/1108482', '100K'
where not exists (
  select 1 from public.club_contracts
  where player_id = '2a425a41-9830-4c02-9b50-618a94bffae6' and contract_active = true
);

-- ----------------------------------------------------------------------------
-- 3. Historial de fichajes / cesiones (Transfermarkt, capturas 18-12-2026)
-- ----------------------------------------------------------------------------
insert into public.player_transfer_history
  (player_id, temporada, fecha, club_origen, club_destino, movimiento,
   valor_mercado, coste, es_futuro, fuente, url_fuente)
select
  p.id, v.temporada, v.fecha::date, v.club_origen, v.club_destino, v.movimiento,
  v.valor_mercado, v.coste, v.es_futuro, 'Transfermarkt',
  (
    select cc.transfermarkt_profile
    from public.club_contracts cc
    where cc.player_id = v.player_id
      and cc.transfermarkt_profile is not null
    order by cc.contract_active desc nulls last, cc.fecha_inicio desc nulls last, cc.created_at desc nulls last
    limit 1
  )
from (values
  -- Bastián Escobar
  ('2a425a41-9830-4c02-9b50-618a94bffae6'::uuid, '25/26', '2026-01-01', 'Deportes Temuco', 'D. Concepción', 'Traspaso sin coste', '100 mil €', 'Sin coste', false),
  ('2a425a41-9830-4c02-9b50-618a94bffae6'::uuid, '23/24', '2024-01-01', 'Temuco U21', 'Deportes Temuco', 'Traspaso', null, null, false),
  ('2a425a41-9830-4c02-9b50-618a94bffae6'::uuid, '22/23', '2023-01-01', 'Temuco U18', 'Temuco U21', 'Promoción', null, null, false),

  -- Bastián Gómez
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '26/27', '2026-12-31', 'Dep. Linares', 'Católica U21', 'Fin de cesión', null, null, true),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '25/26', '2026-03-09', 'Católica U21', 'Dep. Linares', 'Cesión', null, null, false),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '23/24', '2024-01-01', 'Católica U18', 'Católica U21', 'Promoción', null, null, false),

  -- César Dutra
  ('909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, '26/27', '2026-09-08', 'D. Concepción', 'Limache', 'Traspaso sin coste', '75 mil €', 'Sin coste', false),
  ('909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, '25/26', '2026-01-01', 'Sin equipo', 'D. Concepción', 'Traspaso', null, null, false),
  ('909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, '25/26', '2025-07-01', 'Boavista', 'Sin equipo', 'Traspaso', '300 mil €', null, false),
  ('909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, '24/25', '2024-09-12', 'Sin equipo', 'Boavista', 'Traspaso', null, null, false),
  ('909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, '24/25', '2024-07-01', 'Boavista', 'Sin equipo', 'Traspaso', '100 mil €', null, false),
  ('909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, '22/23', '2022-07-20', 'EC Bahia', 'Boavista', 'Traspaso sin coste', '350 mil €', 'Sin coste', false),
  ('909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, '21/22', '2022-04-01', 'Flamengo', 'EC Bahia', 'Traspaso sin coste', '350 mil €', 'Sin coste', false),
  ('909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, '16/17', '2017-03-02', 'Ferroviária', 'Flamengo', 'Fin de cesión', '250 mil €', null, false),
  ('909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, '16/17', '2017-01-01', 'Flamengo', 'Ferroviária', 'Cesión', '250 mil €', null, false),
  ('909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, '16/17', '2016-12-31', 'Ponte Preta', 'Flamengo', 'Fin de cesión', '250 mil €', null, false),
  ('909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, '15/16', '2016-02-05', 'Flamengo', 'Ponte Preta', 'Cesión', '500 mil €', null, false),
  ('909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, '12/13', '2013-01-01', 'Flamengo U20', 'Flamengo', 'Promoción', '150 mil €', null, false),
  ('909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, '10/11', '2011-03-01', 'Audax-RJ U20', 'Flamengo U20', 'Traspaso', '150 mil €', '65 mil €', false),
  ('909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, '10/11', '2011-02-28', 'Flamengo U20', 'Audax-RJ U20', 'Fin de cesión', '150 mil €', null, false),

  -- Mateo González
  ('bc09c3f1-b7cd-4485-bb50-9ef39bb3150f'::uuid, '26/27', '2026-12-31', 'Concepción U21', 'U. de Chile U21', 'Fin de cesión', null, null, true),
  ('bc09c3f1-b7cd-4485-bb50-9ef39bb3150f'::uuid, '25/26', '2026-01-01', 'U. de Chile U21', 'Concepción U21', 'Cesión', null, null, false)
) as v(player_id, temporada, fecha, club_origen, club_destino, movimiento, valor_mercado, coste, es_futuro)
join public.players p on p.id = v.player_id
on conflict (player_id, fecha, club_origen, club_destino, movimiento, fuente)
do update set
  temporada = excluded.temporada,
  valor_mercado = excluded.valor_mercado,
  coste = excluded.coste,
  es_futuro = excluded.es_futuro,
  url_fuente = excluded.url_fuente;

-- ----------------------------------------------------------------------------
-- 4. Rendimiento agregado por competencia (Transfermarkt, capturas 18-12-2026)
--    No se inserta en player_stats para no mezclar totales con partidos.
--    temporada = 'Carrera' cuando la captura muestra "toda la carrera".
-- ----------------------------------------------------------------------------
insert into public.player_competition_stats
  (player_id, temporada, competencia, partidos, goles, asistencias, minutos,
   minutos_por_gol, goles_encajados, porterias_cero, tarjetas_amarillas, tarjetas_rojas,
   fuente, fecha_actualizacion, url_fuente)
select
  p.id, v.temporada, v.competencia, v.partidos, v.goles, v.asistencias, v.minutos,
  v.minutos_por_gol, v.goles_encajados, v.porterias_cero, v.tarjetas_amarillas, v.tarjetas_rojas,
  'Transfermarkt', date '2026-12-18',
  (
    select cc.transfermarkt_profile
    from public.club_contracts cc
    where cc.player_id = v.player_id
      and cc.transfermarkt_profile is not null
    order by cc.contract_active desc nulls last, cc.fecha_inicio desc nulls last, cc.created_at desc nulls last
    limit 1
  )
from (values
  -- Bastián Escobar · temporada 2026
  ('2a425a41-9830-4c02-9b50-618a94bffae6'::uuid, '2026', 'Liga Primera', 2, 0, 0, 47, null, null, null, null, null),
  ('2a425a41-9830-4c02-9b50-618a94bffae6'::uuid, '2026', 'Copa Chile', 1, 0, 0, 16, null, null, null, null, null),
  ('2a425a41-9830-4c02-9b50-618a94bffae6'::uuid, '2026', 'Copa de la Liga', 1, 0, 0, 63, null, null, null, null, null),

  -- Bastián Gómez · temporada 2026
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', 'Segunda División', 12, 2, 0, 965, 483, null, null, null, null),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', 'Segunda División - Fase 2', 7, 2, 0, 630, 315, null, null, null, null),

  -- César Dutra · temporada 2026 (portero)
  ('909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, '2026', 'Liga Primera', 13, null, null, 1170, null, 20, 4, 1, 0),
  ('909831f4-d8c2-4816-a449-0a8389bc446a'::uuid, '2026', 'Copa de la Liga', 4, null, null, 360, null, 9, null, null, null),

  -- Mateo González · toda la carrera
  ('bc09c3f1-b7cd-4485-bb50-9ef39bb3150f'::uuid, 'Carrera', 'Liga Primera', 7, 0, 0, 478, null, null, null, null, null),
  ('bc09c3f1-b7cd-4485-bb50-9ef39bb3150f'::uuid, 'Carrera', 'Copa Chile', 1, 0, 0, 90, null, null, null, null, null),

  -- Matías Riquelme · toda la carrera
  ('786bcc4e-d1b0-410e-a237-97397c934a8f'::uuid, 'Carrera', 'Copa Chile', 2, 0, 0, 23, null, null, null, null, null),
  ('786bcc4e-d1b0-410e-a237-97397c934a8f'::uuid, 'Carrera', 'Copa de la Liga', 1, 0, 0, 20, null, null, null, null, null),

  -- Rodrigo Godoy · temporada 2026
  ('10346eb8-f6e3-430c-8c6a-4f504cd0c1eb'::uuid, '2026', 'Liga Primera', 9, 0, 0, 238, null, null, null, null, null),
  ('10346eb8-f6e3-430c-8c6a-4f504cd0c1eb'::uuid, '2026', 'Copa Chile', 5, 1, 0, 206, 206, null, null, null, null),
  ('10346eb8-f6e3-430c-8c6a-4f504cd0c1eb'::uuid, '2026', 'Copa de la Liga', 3, 0, 0, 125, null, null, null, null, null)
) as v(player_id, temporada, competencia, partidos, goles, asistencias, minutos,
       minutos_por_gol, goles_encajados, porterias_cero, tarjetas_amarillas, tarjetas_rojas)
join public.players p on p.id = v.player_id
on conflict (player_id, temporada, competencia, fuente)
do update set
  partidos = excluded.partidos,
  goles = excluded.goles,
  asistencias = excluded.asistencias,
  minutos = excluded.minutos,
  minutos_por_gol = excluded.minutos_por_gol,
  goles_encajados = excluded.goles_encajados,
  porterias_cero = excluded.porterias_cero,
  tarjetas_amarillas = excluded.tarjetas_amarillas,
  tarjetas_rojas = excluded.tarjetas_rojas,
  fecha_actualizacion = excluded.fecha_actualizacion,
  url_fuente = excluded.url_fuente;

-- ----------------------------------------------------------------------------
-- 5. Evolución física de Bastián Gómez (dos informes aportados por NFC)
-- ----------------------------------------------------------------------------
insert into public.player_physical_measurements
  (player_id, fecha, tipo, peso_kg, altura_cm, grasa_pct, masa_muscular_kg,
   masa_muscular_pct, datos, notas, fuente)
values
(
  '7d87c448-8829-4929-818a-bb772c1f4270'::uuid,
  date '2026-07-19',
  'antropometria',
  68.8, 174.2, 17.6, 37.2, 54.0,
  $json$
  {
    "edad_anios": 19.7,
    "masa_adiposa_kg": 12.1,
    "masa_osea_kg": 8.2,
    "masa_piel_kg": 3.7,
    "masa_residual_kg": 7.6,
    "suma_3_pliegues_mm": 16,
    "suma_6_pliegues_mm": 35,
    "suma_8_pliegues_mm": 45,
    "somatotipo": {"endo": 1.4, "meso": 5.6, "ecto": 2.5},
    "indice_musculo_oseo": 4.5,
    "pliegues_mm": {
      "triceps": 5.5, "subescapular": 6.0, "supraespinal": 5.0,
      "abdominal": 5.5, "muslo": 7.5, "pantorrilla": 5.5,
      "biceps": 2.5, "cresta_iliaca": 7.5
    },
    "masa_muscular_zona_pct": {"superior": 19.8, "media": 38.3, "inferior": 41.9},
    "masa_adiposa_zona_pct": {"superior": 32.9, "media": 30.0, "inferior": 37.1}
  }
  $json$::jsonb,
  'Informe antropométrico de 5 masas, pliegues y somatotipo. Edad informada: 19,7 años.',
  'NTA Gonzalo Arce · Informe antropométrico 19-07-2026'
),
(
  '7d87c448-8829-4929-818a-bb772c1f4270'::uuid,
  date '2025-10-24',
  'carga_partido',
  null, null, null, null, null,
  $json$
  {
    "fecha_partido": "2025-10-24",
    "rival": "Colo Colo",
    "campeonato": "7ma Clausura",
    "distancia_total_m": 11358,
    "distancia_14_19_kmh_m": 1856,
    "distancia_19_25_kmh_m": 789,
    "distancia_sprint_m": 114,
    "sprints": 0,
    "aceleraciones": 80,
    "desaceleraciones": 89,
    "velocidad_max_kmh": 27.5
  }
  $json$::jsonb,
  'Reporte GPS de partido (Power BI) vs Colo Colo, 7ma Clausura. Contexto formativo UC según referencia aportada.',
  'Power BI · Reporte de carga física vs Colo Colo 24-10-2025'
)
on conflict (player_id, fecha, tipo)
do update set
  peso_kg = excluded.peso_kg,
  altura_cm = excluded.altura_cm,
  grasa_pct = excluded.grasa_pct,
  masa_muscular_kg = excluded.masa_muscular_kg,
  masa_muscular_pct = excluded.masa_muscular_pct,
  datos = excluded.datos,
  notas = excluded.notas,
  fuente = excluded.fuente;

commit;
