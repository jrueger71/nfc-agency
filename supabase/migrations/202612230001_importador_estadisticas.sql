-- ============================================================================
-- NFC — columnas de detalle para el importador de estadísticas
-- ============================================================================
-- El importador de planillas guarda, además del registro base de player_stats:
--   jornada, localía (A/H), club, resultado y posición jugada.
-- Aplicar en Supabase → SQL Editor del proyecto NFC antes de usar la planilla.
-- ============================================================================

begin;

alter table public.player_stats
  add column if not exists jornada integer,
  add column if not exists localia text,
  add column if not exists club text,
  add column if not exists resultado text,
  add column if not exists posicion text;

comment on column public.player_stats.jornada is 'Número de jornada del partido (opcional).';
comment on column public.player_stats.localia is 'Condición del partido: A (visita) o H (local).';
comment on column public.player_stats.club is 'Club con el que jugó el partido.';
comment on column public.player_stats.resultado is 'Marcador del partido en formato local:visitante.';
comment on column public.player_stats.posicion is 'Posición jugada en ese partido (POR, DEF, MED, DEL o texto).';

create index if not exists player_stats_player_fecha_idx
  on public.player_stats (player_id, fecha);

commit;

-- ============================================================================
-- VERIFICACIÓN
-- ============================================================================
-- select column_name, data_type
-- from information_schema.columns
-- where table_schema = 'public'
--   and table_name = 'player_stats'
--   and column_name in ('jornada', 'localia', 'club', 'resultado', 'posicion')
-- order by column_name;
-- ============================================================================
