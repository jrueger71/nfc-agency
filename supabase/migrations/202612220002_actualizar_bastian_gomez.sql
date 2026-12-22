-- ============================================================================
-- NFC — actualización de rendimiento de Bastián Gómez
-- Fuente: capturas Transfermarkt enviadas el 22-12-2026
--   Temporada 25/26 · Dep. Linares
--   Segunda División:        12 PJ · 2 goles · 2 amarillas · 965 minutos
--   Segunda División Fase 2:  8 PJ · 2 goles · 1 amarilla · 720 minutos
--   Total:                   20 PJ · 4 goles · 3 amarillas · 1685 minutos
--
-- Corrige la Fase 2 (antes 7 PJ / 630 minutos / 315 min/gol) y agrega las
-- tarjetas amarillas de ambas competencias.
-- Aplicar una sola vez en Supabase → SQL Editor del proyecto NFC.
-- ============================================================================

begin;

insert into public.player_competition_stats
  (player_id, temporada, competencia, partidos, goles, asistencias, minutos,
   minutos_por_gol, goles_encajados, porterias_cero, tarjetas_amarillas,
   tarjetas_rojas, fuente, fecha_actualizacion, url_fuente)
values
  (
    '7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', 'Segunda División',
    12, 2, 0, 965, 483, null, null, 2, null, 'Transfermarkt', date '2026-12-22',
    (
      select cc.transfermarkt_profile
      from public.club_contracts cc
      where cc.player_id = '7d87c448-8829-4929-818a-bb772c1f4270'
        and cc.transfermarkt_profile is not null
      order by cc.contract_active desc nulls last, cc.fecha_inicio desc nulls last, cc.created_at desc nulls last
      limit 1
    )
  ),
  (
    '7d87c448-8829-4929-818a-bb772c1f4270'::uuid, '2026', 'Segunda División - Fase 2',
    8, 2, 0, 720, 360, null, null, 1, null, 'Transfermarkt', date '2026-12-22',
    (
      select cc.transfermarkt_profile
      from public.club_contracts cc
      where cc.player_id = '7d87c448-8829-4929-818a-bb772c1f4270'
        and cc.transfermarkt_profile is not null
      order by cc.contract_active desc nulls last, cc.fecha_inicio desc nulls last, cc.created_at desc nulls last
      limit 1
    )
  )
on conflict (player_id, temporada, competencia, fuente)
do update set
  partidos = excluded.partidos,
  goles = excluded.goles,
  asistencias = excluded.asistencias,
  minutos = excluded.minutos,
  minutos_por_gol = excluded.minutos_por_gol,
  tarjetas_amarillas = excluded.tarjetas_amarillas,
  tarjetas_rojas = excluded.tarjetas_rojas,
  fecha_actualizacion = excluded.fecha_actualizacion,
  url_fuente = excluded.url_fuente;

commit;

-- ============================================================================
-- VERIFICACIÓN
-- ============================================================================
-- select competencia, partidos, goles, asistencias, minutos, minutos_por_gol,
--        tarjetas_amarillas, tarjetas_rojas, fecha_actualizacion
-- from public.player_competition_stats
-- where player_id = '7d87c448-8829-4929-818a-bb772c1f4270'
--   and temporada = '2026'
-- order by competencia;
--
-- Esperado:
--   Segunda División            12 · 2 · 0 · 965 · 483 · 2 · null
--   Segunda División - Fase 2    8 · 2 · 0 · 720 · 360 · 1 · null
-- ============================================================================
