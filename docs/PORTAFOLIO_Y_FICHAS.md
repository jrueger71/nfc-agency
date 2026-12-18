# Fichas individuales y portafolio de jugadores

Implementado el 17-12-2026. Reemplaza la necesidad de armar presentaciones por
separado: el PDF se genera dentro de la app con los datos que ya están cargados
en Supabase.

## Qué se puede exportar

### Ficha individual del jugador

Disponible desde:

- **Plantel Admin** → botón `Ficha PDF` en la fila del jugador.
- **Ficha interna del jugador** → botón `DESCARGAR FICHA PDF` (solo se muestra
  a `admin` y `agente`).
- **Portafolio** → botón `PDF` de cada jugador seleccionado.

El PDF usa formato horizontal 16:9 (297 × 167 mm), pensado para leerse en
pantalla o imprimirse como lámina:

1. **Portada**: nombre, foto circular en blanco y negro, posición, club actual,
   edad, altura, pie hábil y marca NFC.
2. **Perfil deportivo**: datos personales/deportivos, club actual (incluye
   préstamo/cesión), rendimiento de la temporada más reciente, titularidades,
   tarjetas y últimos contratos.
3. **Trayectoria y actividad**: historial de contratos, resumen por temporada y
   últimos partidos.
4. **Galería** (página adicional solo si hay fotos disponibles además de la
   principal).
5. **Páginas opcionales de Transfermarkt y evolución física**, solo si hay datos
   cargados para el jugador:
   - historial de fichajes y cesiones;
   - rendimiento agregado por competencia/temporada;
   - evolución física con mapa de calor muscular/adiposo y carga de partido.

Si faltan datos, el PDF se genera igual: muestra `—`, “Sin contratos
registrados”, “Sin estadísticas registradas” o las iniciales del jugador en
lugar de foto. Si una foto externa no está disponible, se ignora sin romper la
exportación.

### Portafolio de la agencia

Nueva ruta: **`/admin/portafolio`** (también en el menú como `Portafolio`).

- Grilla con todos los jugadores, búsqueda por nombre y filtro por posición.
- Selección múltiple; se muestra el número de orden.
- Reordenar con `↑` / `↓`, quitar con `✕`, vaciar selección.
- Opción **“Incluir una lámina ampliada por jugador”** (activada por defecto).
- Extensión estimada del PDF antes de generar.
- Cada seleccionado tiene acceso directo a su ficha individual (`PDF`).

Estructura del PDF:

1. Portada de agencia.
2. Quiénes somos, con cifras de la edición.
3. Nuestros servicios.
4. Índice de retratos: 3 jugadores por página en formato grande; si hay 4–6
   restantes en la misma página pasan a una grilla compacta de 6.
5. Láminas individuales de cada jugador (opcionales).
6. Cierre y contacto.

El orden elegido en el panel es el orden de las láminas.

## Privacidad y permisos

- **Solo `admin` y `agente`**: ruta protegida, botones ocultos para otros roles y
  verificación del rol contra `user_roles` al comienzo de cada exportación.
- El generador no crea enlaces públicos ni archivos en Storage: descarga un PDF
  en el navegador del usuario autorizado.
- La ficha **no incluye** RUT, sueldo, comisiones, transacciones, datos de
  contacto personales, correo del jugador ni observaciones internas de
  estadísticas.
- Solo consulta: `players`, `club_contracts`, `agency_contracts`, `player_stats`
  y `player_media` (fotos). La fecha de incorporación a la agencia se toma del
  contrato de agencia activo/más reciente.
- La protección de datos a nivel de base de datos sigue dependiendo de las
  policies RLS de Supabase. Ver `docs/REVISION_PUBLICA_Y_AUTH.md`: la migración
  de endurecimiento propuesta allí todavía debe revisarse/aplicarse. En
  particular, hasta aplicarla el backend no distingue por sí solo `admin` de
  `visor`; la UI y la verificación previa del generador sí lo hacen.

## Archivos involucrados

- `src/lib/portfolioModel.js`: cálculos puros (club actual, préstamos, edad,
  totales por temporada, últimos partidos, nombres de archivo seguros).
- `src/lib/agencyProfile.js`: datos institucionales de NFC.
- `src/lib/generarPortafolio.js`: carga de datos, imágenes, diseño y generación
  de los dos PDF con jsPDF.
- `src/pages/Portafolio.jsx`: selector y acciones de exportación.
- `src/pages/PlayerDetail.jsx`: botón de ficha individual en la ficha interna.
- `src/pages/PlayersAdmin.jsx`: botón rápido de ficha y acceso al portafolio.
- `src/components/EvolucionFisica.jsx`: registro y visualización de mediciones
  físicas internas (admin/agente).
- `src/App.jsx`, `src/components/Navbar.jsx`, `src/lib/access.js`: ruta y
  permisos `admin`/`agente`.
- `src/index.css`: layout responsive del selector.
- `tests/portfolioModel.test.mjs`: pruebas de la lógica de fichas.

## Cómo regenerar las pruebas

```bash
npm test
npm run build
```

Verificación realizada con Chrome headless sobre el generador real:

- ficha con foto y galería: 4 páginas;
- ficha sin foto, sin club, sin contratos y sin estadísticas: 3 páginas;
- portafolio de 7 jugadores con láminas ampliadas: 13 páginas;
- portafolio de 3 jugadores sin láminas ampliadas: 5 páginas;
- ficha enriquecida con historial Transfermarkt, rendimiento y evolución física
  (Bastián Gómez): 7 páginas;
- ficha enriquecida con 14 movimientos y rendimiento de portero (César Dutra):
  6 páginas;
- renderizado revisado con `document_render` (portada, retratos, perfiles,
  tablas, cierres y caso sin foto).

Los PDFs de prueba se generaron en `.tmp-pdf/` y se eliminaron; no se publicaron
datos ni archivos de prueba.
