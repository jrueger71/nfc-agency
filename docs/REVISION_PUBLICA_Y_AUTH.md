# Revisión de visualización pública y autenticación — NFC Agency

Fecha: 2026-12-17  
Alcance: `src/` de la SPA React/Vite y API pública del proyecto Supabase NFC (`qgjdphqmwgrkwfbxbyhc`).  
Estado: cambios de frontend aplicados y compilados. **La migración SQL está propuesta y NO fue aplicada.**

## 1. Resumen ejecutivo

La landing pública funciona y ya muestra datos reales, pero la frontera de seguridad
estaba puesta principalmente en la interfaz. El backend trataba a cualquier usuario
autenticado como personal de confianza y la UI convertía una cuenta sin rol en
`digitador`. Además, el registro público de Supabase estaba habilitado y la Edge
Function de creación de usuarios respondió a una petición con la clave anónima
pública antes de rechazarla por permisos.

Se corrigió la capa de presentación y se dejó una migración de endurecimiento de RLS
para revisar/aplicar. El conector Supabase de esta sesión no apunta a NFC, así que
no se ejecutó SQL ni se modificó Auth, Storage o Edge Functions en producción.

## 2. Hallazgos priorizados

| Severidad | Hallazgo | Evidencia | Estado |
|---|---|---|---|
| Crítica | La Edge Function `clever-task` no rechaza a un llamante anónimo antes de procesar el alta. | `POST` con JWT `anon` y correo inválido respondió `400 Unable to validate email address: invalid format`; sin header respondió `401`. No se envió un correo válido para no crear cuentas. | **Pendiente / urgente**. No está en este repo. Hay que revisar, desplegar con verificación de admin y, si corresponde, rotar/eliminar la función. |
| Crítica | Cualquier usuario `authenticated` puede operar datos y `user_roles` según las policies documentadas (`auth_all_*`). | `CLAUDE.md` (sección Seguridad) y código que asume que las policies solo exigen estar autenticado. | Mitigación preparada en la migración, **no aplicada**. |
| Crítica | Registro público de Supabase habilitado. | `GET /auth/v1/settings` real: `disable_signup: false`, `mailer_autoconfirm: false`, proveedor email activo. Un registro confirmado obtiene el rol `authenticated`. | **Pendiente**: desactivar signup público en Auth y aplicar RBAC de base de datos. |
| Alta | `App.jsx` asignaba `digitador` cuando no había fila o fallaba la lectura de `user_roles`. | Código anterior: `setUserRole(data?.role \|\| 'digitador')`. | **Corregido en UI**. Un rol ausente/desconocido ya no abre ninguna sección. La base de datos sigue pendiente. |
| Alta | Los permisos de edición de multimedia en `PlayerDetail` dependían solo de `session`, no del rol. | Un `visor` o `digitador` veía cámaras, galería y paneles de administración. | **Corregido en UI**: solo `admin`/`agente`. RLS de tablas pendiente; Storage queda por revisar. |
| Alta | `PlayerStats` ignoraba `publicFields` y mostraba toda la fila y las cláusulas en modo público. | La prop existía, pero el componente no la desestructuraba. En producción un perfil con campos `['partidos','minutos']` iba a mostrar todas las columnas. | **Corregido en UI** con resumen de solo totales habilitados. La tabla base sigue exponiendo toda la fila a anon hasta aplicar la vista `player_stats_public` de la migración. |
| Alta | `player_media` permite lectura pública de todas las filas, incluso de jugadores ocultos. | API real: 64 filas de media de 15 jugadores; 1 fila pertenece a un jugador ausente de `players_public_landing`. | **Demostrado**. La migración agrega policy condicionada a `players.mostrar_en_landing = true`; el frontend ya no pide media de perfiles no visibles. |
| Alta | `VITE_API_FOOTBALL_KEY` se incluye en el bundle del navegador. | `PlayerStats.jsx` hace la petición a API-Football en cliente. Cualquier variable `VITE_*` es pública. | **Pendiente**: mover la sincronización a una Edge Function y rotar la clave. |
| Media | El formulario de contacto simulaba éxito sin enviar ni guardar nada. | `handleContact` mostraba “Mensaje recibido” y limpiaba el formulario. | **Corregido**: ahora abre `mailto:` con el texto y lo informa explícitamente. No hay buzón/backend de contacto; si se requiere persistencia, es una tarea aparte. |
| Media | La landing mostraba contadores inflados de respaldo (`20+`, `12`) si la carga fallaba o no había datos. | `players.length \|\| 20`, `... \|\| 12`. | **Corregido**: cifras reales; `—` durante carga/error, y botón de reintento si falla la consulta. |
| Media | La ficha pública ignoraba préstamos/cesiones, el fallback de foto usaba `photo_url` inexistente y la nacionalidad caía a “Chileno/a”. | Código anterior de `PlayerDetail.jsx`. | **Corregido** en UI. |
| Media | La matriz de roles visible no coincide con las rutas reales. | `Usuarios.jsx` describe permisos de `socio`/`digitador` que `ROUTE_ROLES`/App no les concede. | **Pendiente de decisión de negocio**. La migración se alineó con las rutas y capacidades actuales, no con el texto aspiracional. |

## 3. Cambios aplicados en frontend

- **Autorización de UI centralizada** en `src/lib/access.js`: lista cerrada de roles,
  normalización estricta, roles válidos para cada ruta y helper de capacidades.
  `App.jsx` ya no asigna un rol por defecto; espera a `roleReady` antes de renderizar
  rutas protegidas y evita condiciones de carrera al cambiar de sesión.
- **Navbar y Dashboard** consumen el mismo rol/capacidades. `Dashboard` dejó de
  consultar `user_roles` por su cuenta y ya no puede quedar desincronizado.
- **PlayerDetail**:
  - una sesión con rol válido usa `players_full_info`; una cuenta sin rol o rol desconocido
    usa la vista pública;
  - solo `admin`/`agente` ven y ejecutan la gestión de foto/galería/videos;
  - `admin`/`agente`/`socio` conservan la edición de estadísticas/cláusulas;
  - el fallback de foto ahora usa `foto_url`;
  - el club actual y la modalidad de préstamo/cesión se muestran también en la ficha;
  - la ficha muestra estadísticas públicas solo si hay al menos un campo habilitado.
- **PlayerStats**:
  - en modo público consulta la vista `player_stats_public` (con fallback compatible
    a la tabla mientras la migración no esté aplicada);
  - ya no consulta ni muestra cláusulas, filas de partidos, rivales, tarjetas, fuente
    o notas en modo público;
  - muestra únicamente los totales de los campos permitidos, filtrables por temporada.
  - la lista de campos proviene de `src/lib/publicStats.js`, compartida con `PlayerForm`
    para evitar que ambas listas se desincronicen.
- **Landing**:
  - estados de carga/error separados y reintento real de la consulta de jugadores;
  - sin cifras de relleno; conteos y “años de trayectoria” calculados;
  - tarjetas navegables con teclado (`role="link"`, `tabIndex`, Enter/Espacio) y nombre accesible;
  - el formulario de contacto abre el cliente de correo y lo dice claramente.
- **Login/recuperación**:
  - “ACCESO INTERNO” en vez de “ACCESO ADMIN”;
  - se eliminó el correo personal hardcodeado del placeholder público;
  - atributos `autocomplete` y copy de recuperación más prudente.
- **Usuarios**:
  - errores de Supabase visibles en los cambios de rol/desactivación/reenvío;
  - un administrador no puede cambiarse el rol ni desactivarse a sí mismo desde la UI;
  - la URL de la Edge Function ahora se deriva de `VITE_SUPABASE_URL`;
  - se valida que exista sesión antes de invocarla.
- **Noticias**: `fmtDate` ya no corre la fecha por UTC; en vista pública no se consulta
  la lista completa de jugadores para un formulario que no se muestra.
- **Pruebas**: `npm test` ejecuta 7 pruebas de roles/rutas y del resumen público de
  estadísticas. Se verificó además el bundle en Chrome headless contra la API real.

## 4. Migración SQL propuesta

Archivo: `supabase/migrations/202612170001_roles_y_privacidad_publica.sql`

Incluye:

1. `private.current_app_role()` (`security definer`, `search_path=''`) que devuelve
   solo roles válidos y permite evaluar RLS sin recursión sobre `user_roles`.
2. Reemplazo de todas las policies de las tablas NFC enumeradas. La matriz usada es:

| Tabla(s) | Lectura | Alta / edición | Baja |
|---|---|---|---|
| `players` | staff válido: todo; público: `mostrar_en_landing` | admin, agente | admin |
| `contact_info` | admin, agente | admin, agente | admin |
| `club_contracts`, `agency_contracts`, `club_info` | staff válido | admin, agente | admin |
| `transactions` | staff válido | alta: admin/agente/digitador; edición: admin/agente | admin |
| `player_stats`, `player_clauses` | staff válido; público solo vía vista curada | admin, agente, socio | admin, agente, socio |
| `player_media` | staff válido; público solo si el jugador está en landing | admin, agente | admin, agente |
| `competitions`, `shoe_sizes` | público | admin | admin |
| `noticias` | admin: todo; público: `visible` | admin | admin |
| `scouting`, `scouting_contacts` | admin, agente, socio | admin, agente, socio | scouting: admin; contactos: los tres |
| `shoe_orders`, `shoe_order_groups` | staff válido | admin, agente | admin |
| `generated_documents` | admin, agente | admin, agente | admin |
| `user_roles` | la propia fila o admin | admin | admin |

3. `player_stats_public`: vista de proyección mínima (temporada, minutos, goles,
   asistencias) con `CASE` por `stats_campos_publicos`, join a `players` exigiendo
   landing y `stats_visible`, y sin `notas`, tarjetas, fuente, rival, fecha ni
   competencia. El rol anónimo pierde acceso a la tabla base `player_stats`.
   La vista es `security definer` de forma intencional para poder aplicar el
   enmascarado por fila/campo; por eso Supabase puede mostrar un aviso de
   `security_definer_view`. Debe revisarse como código sensible.
4. `players_full_info` y `player_financial_summary` con `security_invoker=true` y
   sin lectura anónima.
5. `admin_users` bloqueada por completo (sin uso actual).

### Por qué no está aplicada

El servidor MCP `supabase` disponible en esta sesión devuelve tablas de catálogo,
cotizaciones y pedidos; no contiene `players`, `user_roles`, etc. Ejecutar ahí
habría modificado otra aplicación. **No se ejecutó SQL de escritura ni se cambió
configuración de Auth/Storage/Edge Functions.** La API REST real de NFC se consultó
solo en lectura con la clave anónima pública.

## 5. Pasos inmediatos recomendados (en orden)

1. **Cerrar `clever-task`**: revisar su código, exigir en servidor un JWT de usuario
   con rol `admin` antes de cualquier operación con `service_role`, validar el rol
   permitido y desplegar. Si no se usa, deshabilitarla. Esto no lo resuelve la
   migración SQL. No volver a enviar altas de prueba con correos reales. El orden
   mínimo esperado en la función es:

   ```ts
   // 1. Exigir Authorization: Bearer <jwt de usuario>.
   // 2. Crear un cliente con ESE jwt y llamar auth.getUser(); si falla, 401.
   // 3. Con service_role solo después del paso 2, leer user_roles del llamante
   //    y exigir role === 'admin'; si no, 403 y no ejecutar ninguna alta.
   // 4. Validar email/nombre y que rol ∈ {agente, socio, digitador, visor}.
   // 5. Recién entonces invitar/crear el usuario y asociar su rol.
   // 6. Devolver errores genéricos y no incluir claves ni tokens en logs.
   ```

   La comprobación debe ocurrir antes de validar el correo, crear usuarios o
   escribir `user_roles`. El gateway que acepta el JWT `anon` no sustituye esta
   autorización de aplicación.
2. **Desactivar registro público** en Supabase → Authentication → Providers/Sign up
   (mantener solo invitaciones administrativas). Idealmente activar también
   “Leaked Password Protection” (estaba documentada como desactivada; no se pudo
   re-verificar en NFC con el conector actual).
3. **Respaldar** la base NFC y revisar la matriz de la sección 4 con quien define
   los roles. En especial: `socio` y `digitador` tienen descripciones que no
   coinciden con las rutas actuales; confirmar cuál es la intención antes de
   aplicar RLS.
4. **Aplicar la migración desde una sesión conectada a NFC**, en staging si existe,
   y ejecutar las comprobaciones del pie del archivo. Probar con una cuenta real
   de cada rol (no solo con admin) login, Dashboard, Usuarios, media, estadísticas
   y alta de usuario.
5. **Revisar `storage.objects`** del bucket `player-media`: la documentación
   vigente indica que escribir allí requiere solo estar autenticado. La migración
   no toca Storage y no se pudieron leer esas policies desde este conector. Hay
   que alinear sus policies de INSERT/UPDATE/DELETE con `admin`/`agente` y
   confirmar que la lectura pública no exponga archivos de jugadores ocultos.
6. **Rotar la clave de API-Football** y mover la sincronización a servidor.
7. Si se quiere un buzón real para el formulario público, crear una tabla/RPC/Edge
   Function de contacto con inserción anónima limitada y lectura administrativa;
   mientras tanto el `mailto:` actual es intencionalmente honesto.

## 6. Verificación realizada

- `npm test`: 7/7 pruebas OK.
- `npm run build`: OK, 1266 módulos; Vite emite el aviso habitual de tamaño de bundle.
- Chrome headless contra el bundle local y la API NFC real, viewport móvil 390×844:
  - landing con **18** tarjetas de jugadores y sin overflow horizontal;
  - sin contadores falsos (`20+`/`12`) ni mensaje de error;
  - perfil público con campos `partidos`+`minutos` muestra solo `7 PARTIDOS JUGADOS`
    y `630' MINUTOS`; sin pestaña de cláusulas ni columna rival;
  - ficha de un jugador cedido muestra club actual y texto de préstamo;
  - login muestra “ACCESO INTERNO” y placeholder genérico, sin el correo personal.
- En la prueba previa a la migración, las peticiones a `player_stats_public`
  devuelven 404 y el frontend cae al fallback compatible. Debe desaparecer ese
  error de consola una vez aplicada la vista. No desplegar como “seguro” solo con
  el frontend: la protección de campos/medios requiere la migración.

## 7. Archivos nuevos relevantes

- `src/lib/access.js`, `src/lib/publicStats.js`
- `tests/access.test.mjs`, `tests/publicStats.test.mjs`
- `supabase/migrations/202612170001_roles_y_privacidad_publica.sql`
- este informe
