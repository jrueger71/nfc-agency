-- ============================================================================
-- NFC — importa el detalle de los 20 partidos de Bastián Gómez (2026)
-- Fuente: capturas Transfermarkt de Segunda División y Segunda División Fase 2
--         enviadas el 22-12-2026.
--
-- - 12 partidos de Segunda División (12 titulares, 965 minutos, 2 goles, 2 amarillas).
-- - 8 partidos de Fase 2 con información (8 titulares, 720 minutos, 2 goles, 1 amarilla).
--   Los 4 partidos de Fase 2 que Transfermarkt marca como "No hay información
--   disponible" no se insertan: no están incluidos en los totales de la captura.
-- - Reemplaza los 4 registros manuales de 2026 en estas competencias.
--
-- Aplicar una vez en Supabase → SQL Editor del proyecto NFC.
-- ============================================================================

begin;

do $guard$
begin
  if not exists (
    select 1 from public.players
    where id = '7d87c448-8829-4929-818a-bb772c1f4270'::uuid
  ) then
    raise exception 'No se encontró a Bastián Gómez en public.players';
  end if;
end
$guard$;

-- La Fase 2 existe en Transfermarkt y en el resumen, pero no estaba aún en el
-- catálogo de competencias de la app. Se agrega para poder editar esos partidos.
insert into public.competitions (nombre, año, genero, categoria, activa)
select 'Segunda División - Fase 2', 2026, 'M', 'Profesional', true
where not exists (
  select 1 from public.competitions
  where nombre = 'Segunda División - Fase 2' and año = 2026
);

-- Reemplaza el detalle 2026 de estas competencias (incluye los 4 registros
-- manuales anteriores) para no duplicar partidos ni conservar una fecha errónea.
delete from public.player_stats
where player_id = '7d87c448-8829-4929-818a-bb772c1f4270'::uuid
  and temporada = '2026'
  and competencia in ('Liga Segunda División', 'Segunda División', 'Segunda División - Fase 2');

insert into public.player_stats
  (player_id, temporada, fecha, rival, competencia, titular, minutos,
   goles, asistencias, tarjeta_amarilla, tarjeta_roja, fuente)
values
  -- Segunda División · 12 partidos
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-03-22', 'General Velásquez vs C.D. Linares (0x1)', 'Liga Segunda División', true, 90, 1, 0, false, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-04-11', 'C.D. Linares vs C.D. Provincial Osorno (0x1)', 'Liga Segunda División', true, 90, 0, 0, false, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-04-20', 'C.D. Rengo vs C.D. Linares (0x2)', 'Liga Segunda División', true, 87, 0, 0, true, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-04-26', 'C.D. Linares vs C.D. Santiago Morning (1x3)', 'Liga Segunda División', true, 70, 0, 0, false, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-05-10', 'C.D. Colchagua vs C.D. Linares (3x0)', 'Liga Segunda División', true, 90, 0, 0, false, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-05-23', 'C.D. Linares vs General Velásquez (1x2)', 'Liga Segunda División', true, 45, 0, 0, false, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-05-30', 'Lota Schwager vs C.D. Linares (0x2)', 'Liga Segunda División', true, 75, 0, 0, false, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-06-06', 'C.D. Provincial Osorno vs C.D. Linares (1x1)', 'Liga Segunda División', true, 65, 0, 0, false, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-06-14', 'C.D. Linares vs Lota Schwager (0x1)', 'Liga Segunda División', true, 90, 0, 0, false, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-06-20', 'C.D. Linares vs C.D. Rengo (3x1)', 'Liga Segunda División', true, 90, 0, 0, true, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-06-28', 'C.D. Santiago Morning vs C.D. Linares (0x1)', 'Liga Segunda División', true, 90, 0, 0, false, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-07-12', 'C.D. Linares vs C.D. Colchagua (4x0)', 'Liga Segunda División', true, 83, 1, 0, false, false, 'transfermarkt'),

  -- Segunda División - Fase 2 · 8 partidos con información
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-08-09', 'Trasandino vs C.D. Linares (1x2)', 'Segunda División - Fase 2', true, 90, 1, 0, false, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-08-16', 'C.D. Linares vs C.D. Provincial Osorno (1x0)', 'Segunda División - Fase 2', true, 90, 0, 0, false, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-08-22', 'C.D. Linares vs Santiago City (1x1)', 'Segunda División - Fase 2', true, 90, 0, 0, true, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-08-29', 'Concón National vs C.D. Linares (3x1)', 'Segunda División - Fase 2', true, 90, 0, 0, false, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-09-05', 'C.D. Linares vs C.D. Colchagua (1x0)', 'Segunda División - Fase 2', true, 90, 0, 0, false, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-10-04', 'Brujas de Salamanca vs C.D. Linares (2x0)', 'Segunda División - Fase 2', true, 90, 0, 0, false, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-10-10', 'C.D. Linares vs Trasandino (5x4)', 'Segunda División - Fase 2', true, 90, 1, 0, false, false, 'transfermarkt'),
  ('7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', date '2026-11-28', 'C.D. Linares vs Brujas de Salamanca (0x1)', 'Segunda División - Fase 2', true, 90, 0, 0, false, false, 'transfermarkt');

commit;

-- ============================================================================
-- VERIFICACIÓN
-- ============================================================================
-- select count(*) as partidos,
--        count(*) filter (where titular) as titulares,
--        sum(goles) as goles,
--        sum(asistencias) as asistencias,
--        sum(minutos) as minutos,
--        count(*) filter (where tarjeta_amarilla) as amarillas,
--        count(*) filter (where tarjeta_roja) as rojas
-- from public.player_stats
-- where player_id = '7d87c448-8829-4929-818a-bb772c1f4270'
--   and temporada = '2026';
-- Esperado: 20 partidos, 20 titulares, 4 goles, 0 asistencias,
--           1685 minutos, 3 amarillas, 0 rojas.
-- ============================================================================
