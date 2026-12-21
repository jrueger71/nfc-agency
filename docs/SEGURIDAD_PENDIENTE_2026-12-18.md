# Seguridad pendiente — estado al 18-12-2026

## Ya resuelto / verificado

- Migración RLS y vista `player_stats_public`: aplicada en NFC.
- Tablas nuevas de historial, rendimiento y evolución física: aplicadas y con
  datos verificados (`22 / 14 / 2`).
- Policies nuevas: historial/rendimiento legibles por personal con rol válido y
  editables por `admin`/`agente`; evolución física solo `admin`/`agente`.
- Frontend con evolución física desplegado en `nfc-agency.vercel.app` y
  `nfc-agency2.vercel.app` (bundle `index-BMiVERxw.js`).

## 1. Crítico — reemplazar Edge Function `clever-task`

Al 18-12-2026 el endpoint todavía respondía a una petición con JWT anónimo:
`POST /functions/v1/clever-task` con `email: "not-an-email"` devolvió
`400 Unable to validate email address: invalid format`. Es decir, llegaba a
procesar el cuerpo antes de verificar que el llamante fuera administrador.

Se agregó una versión corregida en:

`supabase/functions/clever-task/index.ts`

La función nueva:

1. exige `Authorization: Bearer <JWT de usuario>`;
2. llama a `auth.getUser(token)` y rechaza anónimos o tokens inválidos;
3. lee `user_roles` con service role y exige `role === 'admin'` **antes** de
   validar el correo o invitar a nadie;
4. valida email, nombre y rol permitido;
5. invita al usuario y luego inserta su rol; si el rol falla, borra el usuario
   recién invitado.

La función **todavía no está desplegada** (el repo no se despliega solo a
Supabase). Mientras tanto, se recomienda desactivar/borrar `clever-task` en
Supabase → Edge Functions si no se va a desplegar de inmediato.

### Despliegue (CLI, recomendado)

```bash
npx supabase login
npx supabase link --project-ref qgjdphqmwgrkwfbxbyhc
npx supabase functions deploy clever-task --project-ref qgjdphqmwgrkwfbxbyhc
```

O copiar `supabase/functions/clever-task/index.ts` en el editor de la función
`clever-task` desde el dashboard de NFC y desplegar.

La función usa las variables por defecto de Edge Functions
(`SUPABASE_URL`, `SUPABASE_ANON_KEY`/`SUPABASE_PUBLISHABLE_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`). Opcionalmente se puede definir
`ALLOWED_APP_ORIGINS` con una lista separada por comas; si no existe, usa los
dos dominios de Vercel y `nuevafutbolspa.cl`/`www`.

### Verificación después de desplegar

1. Sin header o con JWT anónimo debe responder **401/403**, incluso con un
   correo inválido.
2. Con un JWT de `admin`, invitar a un correo de prueba real desde
   **Usuarios → Nuevo usuario**.
3. Comprobar que el correo llega, que el enlace abre `/actualizar-password` y
   que el usuario puede fijar contraseña.
4. Comprobar que `user_roles` tiene la fila nueva con el rol elegido.
5. Probar que un usuario con rol `visor` no puede llamar la función (403).
6. Si la función anterior tenía otras acciones además de crear usuarios,
   reincorporarlas a la nueva versión manteniendo la verificación de admin
   primero. En el repo solo se usa para crear usuarios.

## 2. Alto — cerrar registro público

Comprobado el 18-12-2026 con `GET /auth/v1/settings`:

```json
{"disable_signup": false, "mailer_autoconfirm": false}
```

El registro por email sigue habilitado. En Supabase → Authentication, ubicar la
opción **Allow new users to sign up** / User Signups y desactivarla (dejar solo
invitaciones administrativas). Activar también **Leaked Password Protection**
si está disponible en la misma sección de seguridad de Auth.

Después verificar de nuevo:

```bash
curl -s "https://qgjdphqmwgrkwfbxbyhc.supabase.co/auth/v1/settings" \
  -H "apikey: $VITE_SUPABASE_ANON_KEY" \
  -H "Authorization: Bearer $VITE_SUPABASE_ANON_KEY"
```

Debe mostrar `"disable_signup": true`. (El `mailer_autoconfirm: false` puede
quedarse así; lo importante es que no se puedan crear cuentas libremente.)

## 3. Alto — auditar Storage

El relevamiento real de `pg_policies` del 18-12-2026 confirmó:

- `allow_update_storage`: UPDATE para el rol `public` (incluye anónimos),
  restringido solo por `bucket_id = 'player-media'`. **Cualquier visitante
  podía actualizar objetos del bucket.**
- `auth_update_media`, `auth_upload_media`, `auth_delete_media`: cualquier
  usuario `authenticated` podía actualizar, subir o borrar archivos.
- `public_read_media` y `public_read_storage`: dos policies SELECT duplicadas.

La migración `supabase/migrations/202612180003_storage_player_media_policies.sql`
elimina esas seis policies y crea una sola de lectura pública más tres de
escritura (`INSERT`/`UPDATE`/`DELETE`) que exigen `admin` o `agente` mediante
`private.current_app_role()`.

Además, el bucket `player-media` es público y el código guarda allí contratos,
anexos y documentos generados. En un bucket público, las policies de
`storage.objects` no impiden que alguien abra un objeto si tiene su URL.

Dirección recomendada: separar **imágenes públicas** (bucket
`player-media`) de **documentos privados** (bucket privado
`player-documents` o similar), usar URLs firmadas para ver/descargar contratos
y cambiar el código que hoy publica `getPublicUrl()` para PDFs. Hasta hacerlo,
no compartir enlaces de contratos/documentos fuera del equipo y revisar si hay
URLs ya expuestas en noticias o mensajes.

Esta segunda fase se implementó el 21-12-2026 con el bucket privado `nfc-docs`;
ver `docs/DOCUMENTOS_PRIVADOS.md` para el orden de migración de archivos.

## 4. Medio — API-Football

`VITE_API_FOOTBALL_KEY` viaja en el bundle público. Hay que rotarla y mover la
sincronización a una Edge Function (o a un backend que oculte la clave). No se
hizo en esta ronda.

## 5. Recomendación inmediata

Orden sugerido:

1. Desplegar la nueva `clever-task` (ya verificado: el endpoint de NFC responde
   401 a una petición anónima) y probar el alta de un usuario.
2. Desactivar signup público en Auth.
3. Aplicar `202612180003_storage_player_media_policies.sql` para cerrar la
   escritura anónima/autenticada del bucket.
4. Separar documentos a un bucket privado y migrar las URLs existentes.
5. Rotar la clave de API-Football al mover la sincronización a servidor.
