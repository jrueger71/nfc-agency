// Copia los PDFs antiguos desde el bucket público player-media al bucket
// privado nfc-docs y actualiza las referencias de la base de datos.
//
// Uso (desde la raíz del repo, con service role temporal en el entorno):
//   node scripts/migrar-documentos-privados.mjs                 # simulación
//   node scripts/migrar-documentos-privados.mjs --apply         # copia y actualiza BD
//   node scripts/migrar-documentos-privados.mjs --apply --delete-old  # además borra originales
//
// Requiere: SUPABASE_SERVICE_ROLE_KEY en el entorno y la migración
// 202612210001_private_docs_bucket.sql ya aplicada.

import fs from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const APPLY = process.argv.includes('--apply')
const DELETE_OLD = process.argv.includes('--delete-old')
const PRIVATE_BUCKET = 'nfc-docs'
const LEGACY_BUCKET = 'player-media'
const LEGACY_MARKER = '/storage/v1/object/public/player-media/'
const REFERENCES = [
  { table: 'club_contracts', column: 'contract_pdf_url' },
  { table: 'agency_contracts', column: 'contract_pdf_url' },
  { table: 'generated_documents', column: 'pdf_url' },
]

if (DELETE_OLD && !APPLY) {
  console.error('--delete-old solo se puede usar junto con --apply.')
  process.exit(1)
}

function readDotEnv() {
  if (!fs.existsSync('.env')) return {}
  const values = {}
  for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/)
    if (match) values[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, '')
  }
  return values
}

const dotenv = readDotEnv()
// Preferimos la URL del .env del repo para no apuntar por accidente a otro proyecto.
const supabaseUrl = dotenv.VITE_SUPABASE_URL || process.env.SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!supabaseUrl || !serviceKey) {
  console.error('Falta SUPABASE_SERVICE_ROLE_KEY en el entorno (o VITE_SUPABASE_URL en .env).')
  console.error('No pegues la service role key en el código ni en git. Úsala solo como variable de entorno temporal.')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

function pathFromLegacyUrl(value) {
  try {
    const url = new URL(value)
    const index = url.pathname.indexOf(LEGACY_MARKER)
    if (index === -1) return null
    return decodeURIComponent(url.pathname.slice(index + LEGACY_MARKER.length))
  } catch {
    return null
  }
}

async function fetchAll(table, column) {
  const rows = []
  const pageSize = 1000
  let from = 0
  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select(`id,${column}`)
      .not(column, 'is', null)
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1)
    if (error) throw new Error(`${table}.${column}: ${error.message}`)
    rows.push(...(data || []))
    if (!data || data.length < pageSize) break
    from += pageSize
  }
  return rows
}

async function deleteLegacyCopies(paths) {
  const failures = []
  for (let index = 0; index < paths.length; index += 100) {
    const chunk = paths.slice(index, index + 100)
    const { error } = await supabase.storage.from(LEGACY_BUCKET).remove(chunk)
    if (error) failures.push(error.message)
  }
  if (failures.length) {
    console.error('No se pudieron borrar todos los originales de player-media:')
    for (const failure of failures) console.error(`- ${failure}`)
    process.exitCode = 1
    return
  }
  console.log(`Eliminados ${paths.length} archivo(s) antiguos de ${LEGACY_BUCKET}.`)
}

async function main() {
  // Comprobar que el bucket privado exista antes de simular/copiar.
  const { error: bucketError } = await supabase.storage.from(PRIVATE_BUCKET).list('', { limit: 1 })
  if (bucketError) {
    throw new Error(`No se pudo acceder al bucket ${PRIVATE_BUCKET}: ${bucketError.message}. ¿Aplicaste 202612210001_private_docs_bucket.sql?`)
  }

  const references = []
  const privateReferencedPaths = new Set()
  for (const { table, column } of REFERENCES) {
    const rows = await fetchAll(table, column)
    for (const row of rows) {
      const value = row[column]
      if (typeof value !== 'string' || !value) continue
      if (!value.includes(LEGACY_MARKER)) {
        if (!/^https?:\/\//i.test(value)) privateReferencedPaths.add(value)
        continue
      }
      const path = pathFromLegacyUrl(value)
      if (!path) {
        console.warn(`Referencia no reconocida en ${table}.${column} id=${row.id}: ${value}`)
        continue
      }
      references.push({ table, id: row.id, column, oldValue: value, path })
    }
  }

  const uniquePaths = [...new Set(references.map(item => item.path))]
  console.log(`Referencias antiguas encontradas: ${references.length}`)
  console.log(`Archivos únicos a copiar: ${uniquePaths.length}`)
  if (!uniquePaths.length) {
    if (APPLY && DELETE_OLD && privateReferencedPaths.size) {
      // Segunda pasada: las referencias ya son privadas; limpiamos las copias
      // públicas que quedaron de la migración anterior.
      await deleteLegacyCopies([...privateReferencedPaths])
    } else {
      console.log('No hay documentos públicos pendientes de migrar.')
    }
    return
  }

  if (!APPLY) {
    console.log('\nSIMULACIÓN (sin cambios). Se copiarían y actualizarían:')
    for (const reference of references.slice(0, 15)) {
      console.log(`- ${reference.table}.${reference.column} #${reference.id} -> ${reference.path}`)
    }
    if (references.length > 15) console.log(`... y ${references.length - 15} más`)
    console.log('\nPara aplicar: node scripts/migrar-documentos-privados.mjs --apply')
    return
  }

  const copyFailures = []
  for (const path of uniquePaths) {
    const { data: blob, error: downloadError } = await supabase.storage.from(LEGACY_BUCKET).download(path)
    if (downloadError || !blob) {
      copyFailures.push(`${path}: ${downloadError?.message || 'no se pudo descargar'}`)
      continue
    }
    const { error: uploadError } = await supabase.storage.from(PRIVATE_BUCKET).upload(path, blob, {
      contentType: 'application/pdf',
      upsert: true,
    })
    if (uploadError) copyFailures.push(`${path}: ${uploadError.message}`)
  }

  if (copyFailures.length) {
    console.error(`\nNo se copiaron ${copyFailures.length} archivo(s). No se actualizó ninguna referencia de BD.`)
    for (const failure of copyFailures) console.error(`- ${failure}`)
    process.exitCode = 1
    return
  }
  console.log(`Copiados ${uniquePaths.length} archivo(s) a ${PRIVATE_BUCKET}.`)

  let updated = 0
  const updateFailures = []
  for (const reference of references) {
    const { error } = await supabase
      .from(reference.table)
      .update({ [reference.column]: reference.path })
      .eq('id', reference.id)
    if (error) updateFailures.push(`${reference.table}#${reference.id}: ${error.message}`)
    else updated += 1
  }
  console.log(`Referencias actualizadas: ${updated}/${references.length}`)
  if (updateFailures.length) {
    console.error('Algunas referencias no se actualizaron; NO se borran los archivos antiguos:')
    for (const failure of updateFailures) console.error(`- ${failure}`)
    process.exitCode = 1
    return
  }

  if (!DELETE_OLD) {
    console.log('Los archivos antiguos siguen en player-media. Valida la app y luego ejecuta con --apply --delete-old.')
    return
  }

  await deleteLegacyCopies([...privateReferencedPaths])
}

main().catch(error => {
  console.error('\nERROR:', error.message)
  process.exitCode = 1
})
