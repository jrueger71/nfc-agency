# Importador de estadísticas por planilla

Implementado el 23-12-2026. Disponible para `admin` y `agente` en
`/admin/importar-estadisticas`, también accesible desde el botón **Importar** del
menú interno y desde **Importar planilla** dentro de las estadísticas de un
jugador.

## Antes de usar

Aplicar en el SQL Editor de NFC:

`supabase/migrations/202612230001_importador_estadisticas.sql`

Agrega a `player_stats` los campos:

- `jornada` (integer)
- `localia` (`A` = visita, `H` = local)
- `club`
- `resultado`
- `posicion`

Sin esa migración la planilla se puede analizar, pero la importación queda
deshabilitada.

## Cómo funciona

1. Descargar la **plantilla CSV** o usar una planilla Excel propia con los
   encabezados equivalentes.
2. Subir un `.xlsx` o `.csv`, o pegar celdas copiadas desde Excel/Google Sheets.
3. Revisar la vista previa: jugador resuelto, fecha, resultados, duplicados y
   errores por fila.
4. Confirmar la importación.

El archivo se puede llamar así:

```text
id_jugador;rut;nombre_jugador;temporada;jornada;fecha;localia;club;rival;resultado;competencia;posicion;titular;minutos;goles;asistencias;tarjeta_amarilla;tarjeta_roja;notas
```

Una fila = un partido. El separador puede ser `;`, `,` o tabulador; el lector lo
detecta automáticamente. `TEMPLATE_HEADERS` en `src/lib/statsImport.js` es la
fuente de verdad de las columnas de la plantilla.

## Identificador del jugador

Cada fila debe identificar a un jugador de la agencia por al menos uno de estos
campos:

| Columna | Formato | Ejemplo |
|---|---|---|
| `id_jugador` | UUID interno de `players.id` | `7d87c448-8829-4929-818a-bb772c1f4270` |
| `rut` | RUT con o sin puntos/guión; se normaliza | `12.345.678-9` |
| `api_football_id` | ID numérico de API-Football | `1270531` |

Si se completan varios identificadores deben corresponder al mismo jugador. La
página muestra un directorio con el ID y RUT de cada jugador, y permite descargar
`jugadores_nfc_identificadores.csv`.

## Reglas de las columnas

Obligatorias: identificador del jugador, `fecha`, `rival`, `competencia` y
`minutos`.

- `fecha`: `DD/MM/AA`, `DD/MM/AAAA`, `DD-MM-AAAA`, `DD.MM.AAAA` o `AAAA-MM-DD`.
  En Excel las celdas con formato fecha se leen como fecha real.
- `temporada`: si queda vacía se toma el año de `fecha`.
- `localia`: `A`/`visitante`/`fuera` o `H`/`local`/`casa`.
- `resultado`: `0:1`, `0x1` o `0-1` se normaliza a `0:1`.
- `titular`: `Sí`/`No`; si se deja vacío se asume `Sí` cuando hay minutos.
- `goles` y `asistencias`: si se dejan vacíos quedan en `0`.
- `tarjeta_amarilla` y `tarjeta_roja`: `Sí`/`No` o el minuto de la tarjeta
  (por ejemplo `51'`); si se dejan vacías quedan en `No`.
- `posicion`: texto libre; ejemplo `POR`.
- `notas`: texto opcional.

El importador asigna `fuente = 'importado'`, que luego se muestra en la ficha
como **Planilla**.

## Duplicados

La clave para considerar que un partido ya existe es **jugador + fecha**. En la
vista previa se puede elegir:

- **Actualizar existente**: reemplaza los datos de ese partido.
- **Omitir**: no toca los partidos ya registrados en esa fecha.

Una planilla con dos filas para el mismo jugador y fecha marca la fila repetida
como error y no la importa.

Las filas sin minutos (por ejemplo "No convocado" o "Suplente" de Transfermarkt)
no son partidos jugados: deben quedar fuera de la planilla. La planilla no
convierte filas de lesión, suspensión o no convocatoria.

## Ejemplo

Para un partido de César Dutra:

```text
Jornada: 25 | Fecha: 25/10/26 | Localía: A | Club: Limache | Rival: U. Concepción | Result: 0:1 | Posición: POR | Minutos: 90
```

En la plantilla se traduce a una fila con `id_jugador` o `rut` y los campos
separados por `;`.

### Matriz de ejemplo lista para usar

La página incluye una matriz real basada en las capturas de César Dutra:

- 13 partidos jugados de Liga de Primera (7 con D. Concepción y 6 con Limache).
- Todos como titulares, 90 minutos, 0 goles, 0 asistencias y 1 amarilla.
- 1170 minutos en total.
- Usa el UUID interno de César, por lo que se puede cargar y previsualizar de
  inmediato.
- Excluye las filas de lesionado, suplente y no convocado (no son partidos
  jugados).
- No incluye los 4 partidos de Copa de la Liga porque no aparecían en las
  capturas.

Se puede descargar o cargar en la vista previa:

- [Excel de ejemplo](../public/ejemplos/matriz_ejemplo_cesar_dutra.xlsx)
- [CSV de ejemplo](../public/ejemplos/matriz_ejemplo_cesar_dutra.csv)
- En la página: **Cargar ejemplo en la vista previa**.

La competencia usada en el ejemplo es
`Liga de Primera Mercado Libre 2026`, el nombre que ya existe en el catálogo de
NFC. La fecha del Excel está en formato de fecha real; la del CSV se escribe
como `DD/MM/AAAA`.

## Límites y permisos

- Archivos `.xlsx` y `.csv` de hasta 8 MB. Los `.xls` antiguos deben guardarse
  como `.xlsx` o CSV.
- Una fila se guarda como un registro en `player_stats`; las inserciones y
  actualizaciones se hacen con la sesión del usuario.
- El acceso a la página y a la escritura queda restringido a `admin` y `agente`
  por la ruta y por RLS.
- Los jugadores se leen de `players`; los IDs mostrados son los internos de NFC.

## Archivos

- `src/lib/statsImport.js`: parser CSV/XLSX, normalización y validación.
- `src/pages/ImportarEstadisticas.jsx`: interfaz de carga, vista previa e importación.
- `src/pages/ImportarEstadisticas.css`: estilos.
- `src/components/PlayerStats.jsx`: muestra los campos nuevos y la fuente Planilla.
- `tests/statsImport.test.mjs`: pruebas del parser y de las validaciones.
- `supabase/migrations/202612230001_importador_estadisticas.sql`: migración.
