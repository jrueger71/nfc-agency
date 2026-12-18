# Actualización Transfermarkt y evolución física — 18-12-2026

Este cambio usa las capturas de Transfermarkt aportadas por NFC y las dos
evaluaciones físicas de Bastián Gómez. **Las capturas no se suben a la App ni se
versionan**: son solo la fuente para actualizar los datos.

## 1. Query que debes copiar

Archivo único, listo para SQL Editor:

`supabase/scripts/APLICAR_EN_NFC_2026-12-18.sql`

Incluye, en este orden:

1. la migración de seguridad/RLS del 17-12-2026 (`202612170001`);
2. las tablas nuevas de historial, rendimiento y evolución física (`202612180001`);
3. la carga de los datos extraídos de las capturas y evaluaciones (`202612180002`).

### Pasos

1. Confirma que el último commit ya está desplegado en Vercel. El frontend nuevo
   sabe usar `player_stats_public`; el anterior mostraba estadísticas desde
   `player_stats`, que quedará sin lectura anónima después de la migración.
2. Haz un respaldo reciente de NFC.
3. Entra a Supabase → proyecto **NFC** (`qgjdphqmwgrkwfbxbyhc`) → **SQL Editor**.
4. Abre el archivo consolidado, copia **todo** su contenido y pégalo en una
   consulta nueva.
5. Ejecuta una vez. Son tres transacciones; si una parte falla, esa parte se
   revierte y las anteriores quedan aplicadas. Si falla algo, copia el mensaje
   de error antes de reintentar.
6. Refresca la app, vuelve a ingresar con una cuenta `admin` o `agente` y revisa
   **Plantel Admin → Ficha PDF** y la ficha interna del jugador.

El script es idempotente en lo esencial: se puede volver a ejecutar si se
interrumpe. Aun así, es preferible ejecutarlo completo una sola vez.

Si las partes 1 y 2 ya quedaron aplicadas (por ejemplo, tras un error en la
carga de datos), copia únicamente
`supabase/migrations/202612180002_datos_transfermarkt_y_fisico.sql`.

## 2. Verificación rápida

```sql
-- 22 movimientos, 14 resúmenes de competencia y 2 mediciones físicas
select 'transferencias' as tabla, count(*) from public.player_transfer_history
union all select 'rendimiento', count(*) from public.player_competition_stats
union all select 'fisico', count(*) from public.player_physical_measurements;

select name, height, weight, nationality, nationality_secondary, position_detail
from public.players
where id in (
  '7d87c448-8829-4929-818a-bb772c1f4270',
  '2a425a41-9830-4c02-9b50-618a94bffae6',
  '909831f4-d8c2-4816-a449-0a8389bc446a',
  'bc09c3f1-b7cd-4485-bb50-9ef39bb3150f',
  '786bcc4e-d1b0-410e-a237-97397c934a8f',
  '10346eb8-f6e3-430c-8c6a-4f504cd0c1eb'
)
order by name;

-- El valor de mercado vive en club_contracts, no en players.
select p.name, c.club_name, c.fecha_inicio, c.fecha_fin, c.transfermarkt_valuation
from public.club_contracts c
join public.players p on p.id = c.player_id
where c.contract_active = true
  and c.player_id in (
    '2a425a41-9830-4c02-9b50-618a94bffae6',
    '909831f4-d8c2-4816-a449-0a8389bc446a',
    '10346eb8-f6e3-430c-8c6a-4f504cd0c1eb'
  )
order by p.name;
```

Deben quedar 22 movimientos, 14 filas de rendimiento y 2 mediciones físicas.
Las 14 filas de rendimiento son: 3 de Escobar, 2 de Gómez, 2 de Dutra, 2 de
Mateo, 2 de Riquelme y 3 de Godoy.

## 3. Datos actualizados desde las capturas (18-12-2026)

| Jugador | Cambios de perfil/contrato |
|---|---|
| Bastián Escobar | `position_detail = Extremo derecho`; contrato en Deportes Concepción desde 01-01-2026, sin fecha de término informada. |
| Bastián Gómez | Altura 174,2 cm y peso 68,8 kg (antropometría 19-07-2026); cesión de Católica U21 a Dep. Linares del 09-03-2026 al 31-12-2026, con retorno futuro a Católica U21. |
| César Dutra | Altura 1,92 m; nacionalidad Brasil; valor 75K; contrato activo en Limache desde 08-09-2026 hasta 31-12-2026. |
| Mateo González | Altura 1,84 m; `position_detail = Lateral derecho`; nacionalidad secundaria Brasil; cesión U. de Chile U21 → Concepción U21 en 2026, retorno 31-12-2026. |
| Matías Riquelme | Nacimiento corregido a 01-06-2007; `position_detail = Mediocentro ofensivo`; contrato en U. de Chile U21 hasta 31-12-2028. |
| Rodrigo Godoy | Altura 1,72 m; `position_detail = Extremo izquierdo`; valor 250K; contrato en O´Higgins hasta 31-12-2028. |

También se cargan los 22 movimientos de Transfermarkt —incluidos los futuros
marcados por la fuente— y los resúmenes de rendimiento. Los totales de
Transfermarkt se guardan en `player_competition_stats`, separados de
`player_stats` para no mezclar promedios/totales con partidos individuales.

## 4. Mediciones físicas cargadas

### Bastián Gómez · 19-07-2026 · antropometría (NTA Gonzalo Arce)

- Peso 68,8 kg; talla 174,2 cm; edad informada 19,7 años.
- Masa adiposa 12,1 kg (17,6 %); masa muscular 37,2 kg (54,0 %).
- Masa ósea 8,2 kg; masa de la piel 3,7 kg; masa residual 7,6 kg.
- Suma 3/6/8 pliegues: 16 / 35 / 45 mm.
- Somatotipo: endo 1,4 · meso 5,6 · ecto 2,5; índice músculo-óseo 4,5.
- Zonas musculares (%): superior 19,8 · media 38,3 · inferior 41,9.
- Zonas adiposas (%): superior 32,9 · media 30,0 · inferior 37,1.
- Los 8 pliegues por zona también quedaron en `datos` (JSONB).

### Bastián Gómez · 24-10-2025 · carga física de partido (Power BI)

- Rival Colo Colo · 7ma Clausura.
- Distancia total 11.358 m; 14,4–19,8 km/h 1.856 m; 19,9–25,1 km/h 789 m;
  distancia sprint 114 m; sprints 0; aceleraciones 80; desaceleraciones 89;
  velocidad máxima 27,5 km/h.

No se comparan como si fueran la misma variable: una es antropometría y la otra
es carga de partido. En la ficha se muestran en bloques distintos.

## 5. Qué cambia en la App

- **Ficha interna** (solo `admin`/`agente`) agrega el bloque **Evolución física**:
  última medición, evolución entre mediciones, mapa de calor muscular/adiposo,
  mapa de calor por fecha e indicadores de carga de partido.
- Se puede agregar una nueva medición antropométrica desde la misma ficha con
  fecha, peso, talla, grasa, músculo, zonas opcionales y notas.
- **Ficha PDF** suma, cuando los datos existen:
  - “Historial de fichajes · Transfermarkt”;
  - “Rendimiento · Transfermarkt” (por temporada o toda la carrera);
  - “Evolución física” con mapas de calor por zona y carga de partido.
- Los datos físicos son internos: no se muestran en la landing pública y las
  policies RLS solo permiten leerlos/escribirlos a `admin`/`agente`.

## 6. Archivos de código

- `supabase/migrations/202612180001_historial_rendimiento_fisico.sql`
- `supabase/migrations/202612180002_datos_transfermarkt_y_fisico.sql`
- `supabase/scripts/APLICAR_EN_NFC_2026-12-18.sql` (consolidado para copiar)
- `src/components/EvolucionFisica.jsx`
- `src/lib/generarPortafolio.js` (páginas nuevas del PDF)
- `src/lib/portfolioModel.js` (posición detallada y nacionalidad secundaria)
