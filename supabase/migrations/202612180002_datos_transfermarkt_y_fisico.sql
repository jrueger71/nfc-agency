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
