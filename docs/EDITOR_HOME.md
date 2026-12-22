# Editor del home público

Fecha: 22-12-2026.

El home público se puede configurar desde el admin sin tocar código:

**Ruta:** `/admin/home` (visible para `admin` y `agente` en el menú **Home**).

## Qué permite hacer

- Elegir el **jugador principal (hero)** que aparece a la derecha del titular.
- Elegir la **tarjeta flotante** sobre el hero (en escritorio).
- Definir el **orden de los cuatro destacados** que abren el plantel. Si se
  repite un jugador en dos lugares, los lugares se intercambian.
- Elegir la **foto pública** de cada jugador desde su galería o subir una nueva
  recortada en 3:4.

La vista previa de la derecha es el home real en un iframe:

- **Escritorio:** se renderiza a 1440 px y se escala para entrar en el panel.
  Se puede desplazar dentro de la vista previa.
- **Móvil:** se renderiza a 390 px.
- Se recarga al guardar la selección o al cambiar una foto.

## Datos que usa

- `players_public_landing`: solo jugadores públicos. No se muestran jugadores
  fuera de la landing ni datos privados.
- `player_media` (`media_type = 'photo'`): galería de fotos del jugador.
- `players.foto_url`: foto pública principal que usa la landing.
- `landing_settings`: fila única `id = 1` con:
  - `hero_player_id`
  - `floating_player_id`
  - `featured_player_ids` (arreglo de UUID, en orden)
  - `updated_at`

Si no existe fila en `landing_settings`, el home usa la selección por defecto
definida en `src/lib/landingLayout.js` (César Dutra como hero, Daniela Acevedo
como flotante y los cuatro destacados actuales).

## Cómo se cambia una foto

1. En **Fotos de las tarjetas**, elige al jugador y pulsa **Elegir foto**.
2. Escoge una foto de su galería o pulsa **Subir nueva foto**.
3. Al subir se abre el recortador en proporción 3:4; la foto se guarda en el
   bucket público `player-media` y se registra en la galería del jugador.
4. La foto elegida pasa a ser la foto pública principal:
   - `players.foto_url` se actualiza;
   - la fila de la galería con `display_order = 1` queda con la foto elegida;
   - si se eligió una foto que ya estaba en la galería, la anterior se
     conserva intercambiando las URLs entre ambas filas.
5. La vista previa se recarga automáticamente.

**Importante:** este cambio también actualiza la foto principal que se ve en la
ficha pública del jugador y en el resto de la app. No modifica el nombre, club,
contrato ni otros datos.

## Migración necesaria

La configuración de hero, flotante y destacados se guarda en una tabla nueva.
Aplicar una vez en Supabase → SQL Editor de NFC:

`supabase/migrations/202612220001_landing_settings.sql`

Comprueba:

```sql
select policyname, cmd, roles
from pg_policies
where schemaname = 'public' and tablename = 'landing_settings'
order by policyname;
```

Deben aparecer `landing_settings_public_read`,
`landing_settings_editor_insert` y `landing_settings_editor_update`.

Si la tabla no está creada:

- el home público sigue funcionando con la selección por defecto;
- `/admin/home` muestra un aviso y deshabilita **Guardar selección**;
- los cambios de fotos sí pueden usarse.

La fila `id = 1` se crea la primera vez que se guarda una selección. La tabla
solo contiene UUID de jugadores públicos y `updated_at`; es de lectura pública
para que la landing pueda usar la selección, y de escritura solo para
`admin`/`agente`.

## Flujo recomendado

1. Aplicar la migración.
2. Entrar a `/admin/home`.
3. Elegir hero, flotante y destacados.
4. Cambiar las fotos necesarias.
5. Guardar selección.
6. Revisar la vista previa y, si hace falta, abrir el home en otra pestaña.

## Verificación técnica

- La ruta `/admin/home` está protegida por `ROUTE_ROLES.home` (admin/agente).
- La landing hace una lectura tolerante de `landing_settings`: si la tabla no
  existe, usa los valores por defecto sin mostrar error al visitante.
- Las operaciones de foto requieren permisos de edición en `players`,
  `player_media` y el bucket `player-media`; RLS ya los limita a
  `admin`/`agente` y la ruta también.
