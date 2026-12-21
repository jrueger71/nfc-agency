# Documentos privados: separar contratos y PDFs de las fotos públicas

Fecha: 21-12-2026.

El objetivo es que las fotos sigan siendo públicas en `player-media`, pero los
contratos, anexos y PDFs generados pasen a un bucket privado, accesible solo
con URLs firmadas temporales.

## Arquitectura nueva

- Bucket privado **`nfc-docs`** (PDF, hasta 25 MB).
- Los campos existentes `club_contracts.contract_pdf_url`,
  `agency_contracts.contract_pdf_url` y `generated_documents.pdf_url` ahora
  guardan el **path interno** (ej. `contratos/...pdf`), no una URL pública.
- Las URLs antiguas de `player-media` se siguen reconociendo y abriendo mientras
  se ejecuta la migración de archivos.
- `src/lib/privateDocuments.js` centraliza subida, borrado, lectura de nombre y
  firmado de URLs (5 minutos).
- `src/components/DocumentLink.jsx` abre el PDF en una pestaña nueva: si es
  path privado, firma una URL temporal; si es una URL antigua, la abre directo.
- Las pantallas afectadas son los formularios de contrato de club y agencia,
  `Documentos.jsx` (historial), `Dashboard.jsx` y `PlayersAdmin.jsx`.
- Al bucket privado pueden **leerlo los roles válidos del equipo** (igual que
  hoy leen contratos vía RLS); **escribir/borrar solo `admin` y `agente`**.

## Orden de aplicación (importante)

El orden evita romper enlaces o dejar documentos nuevos expuestos:

1. **Aplicar la migración de bucket** en Supabase → SQL Editor de NFC:
   `supabase/migrations/202612210001_private_docs_bucket.sql`.
2. **Commit, push y esperar el despliegue del frontend** de esta ronda
   (`DocumentLink` + helper + formularios). El frontend antiguo todavía pone
   URLs públicas en los campos.
3. **Copiar los archivos existentes y actualizar las referencias** con el
   script (solo después de que el paso 2 esté desplegado).
4. **Limpiar las copias antiguas** de `player-media` cuando ya hayas validado
   que los PDFs se abren desde la app.

## 1) Migración SQL del bucket

Archivo: `supabase/migrations/202612210001_private_docs_bucket.sql`

Crea `nfc-docs` como privado y cuatro policies `nfc_private_docs_*`.
Verificar:

```sql
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets where id in ('player-media', 'nfc-docs');
-- nfc-docs debe tener public = false

select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
  and (qual ilike '%nfc-docs%' or with_check ilike '%nfc-docs%' or policyname ilike '%private_docs%')
order by policyname;
-- Deben aparecer 4 policies nfc_private_docs_*
```

## 2) Despliegue del frontend

Subir los cambios a `main` y confirmar que Vercel desplegó antes de ejecutar
el script. Las subidas nuevas ya irán a `nfc-docs`.

## 3) Copiar los documentos existentes

El script está en `scripts/migrar-documentos-privados.mjs` y recorre:

- `club_contracts.contract_pdf_url`
- `agency_contracts.contract_pdf_url`
- `generated_documents.pdf_url`

Solo procesa valores que contengan
`/storage/v1/object/public/player-media/`. Para cada archivo:

1. lo descarga de `player-media`;
2. lo sube a `nfc-docs` conservando el path;
3. actualiza la referencia de la fila a su path interno.

### Ejecución en PowerShell

Desde la raíz `C:\Users\Benjamin\Documents\nfc-agency`:

```powershell
# La key se pide de forma oculta y solo vive en esta sesión de PowerShell.
$sec = Read-Host "Pega la service_role key de NFC" -AsSecureString
$env:SUPABASE_SERVICE_ROLE_KEY = [System.Net.NetworkCredential]::new('', $sec).Password

# 1. Simulación: no cambia nada
node scripts/migrar-documentos-privados.mjs

# 2. Copiar y actualizar referencias (deja los originales por si acaso)
node scripts/migrar-documentos-privados.mjs --apply

# 3. Cuando ya validaste que los PDFs abren en la app, borrar originales
node scripts/migrar-documentos-privados.mjs --apply --delete-old

# Limpiar la variable de la sesión
Remove-Item Env:SUPABASE_SERVICE_ROLE_KEY
```

Si una fila apunta a un PDF que ya no existe en `player-media`, el script
informa el path y la tabla/id afectados, migra los demás archivos y no aborta
toda la migración. Para dejar esa referencia huérfana en `NULL` (el enlace ya
estaba roto), ejecuta:

```powershell
node scripts/migrar-documentos-privados.mjs --apply --clear-missing
```

La key se obtiene en Supabase → NFC → Project Settings → API Keys (service
role / secret key). **No la pegues en el chat, no la guardes en `.env` y no la
commitees.** El script no imprime la key.

También puedes ejecutar directamente
`node scripts/migrar-documentos-privados.mjs --apply --delete-old` si prefieres
una sola pasada; está pensado para copiar y actualizar primero, y solo borrar
los originales si todo lo anterior terminó sin errores.

### Verificación de que no quedan URLs públicas

```sql
select 'club_contracts' as tabla, count(*) as pendientes
from public.club_contracts
where contract_pdf_url like '%/storage/v1/object/public/player-media/%'
union all
select 'agency_contracts', count(*)
from public.agency_contracts
where contract_pdf_url like '%/storage/v1/object/public/player-media/%'
union all
select 'generated_documents', count(*)
from public.generated_documents
where pdf_url like '%/storage/v1/object/public/player-media/%';
```

Debe devolver `0` en las tres filas. Si el script no encontró referencias,
revisa igualmente el bucket `player-media` por si hay PDFs huérfanos sin fila
en la base; el script no los toca.

## Comprobaciones funcionales después del script

1. **Admin/agente:** abrir un contrato en Plantel Admin y otro en Dashboard;
   deben abrir en pestaña nueva con URL firmada.
2. **Documentos:** generar un contrato de prueba y confirmar que aparece en
   “Documentos generados anteriormente” y que “Descargar” funciona.
3. **Subir contrato nuevo** desde formulario de club y de agencia; verificar
   que el archivo queda en `nfc-docs`, no en `player-media`.
4. **Usuario digitador/visor** (rol válido): la lectura de un contrato debe
   funcionar con URL firmada; la escritura/borrado queda bloqueada.
5. **Anónimo:** no debe poder listar ni descargar `nfc-docs`. Un enlace público
   antiguo de contrato, después del `--delete-old`, debe dar 404/400.
6. Revisar que las fotos, logo y noticias sigan cargando desde `player-media`.

## Si algo falla

- La migración SQL solo crea bucket/policies; no mueve archivos.
- El script aborta sin actualizar BD si falla alguna copia.
- Si falla alguna actualización de BD, no borra originales y deja las copias ya
  hechas; se puede reejecutar.
- Mientras no ejecutes `--delete-old`, los archivos antiguos siguen en
  `player-media`. Si se necesita volver atrás antes de limpiar, las URLs
  originales siguen en la base solo si no se alcanzó a actualizar la fila.
