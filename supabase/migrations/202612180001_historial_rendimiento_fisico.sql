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
