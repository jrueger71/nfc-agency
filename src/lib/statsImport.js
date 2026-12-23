// Lectura, normalización y validación de planillas de estadísticas.
// Sin dependencias de React ni de Supabase: se puede probar con Node.

export const TEMPLATE_HEADERS = [
  'id_jugador',
  'rut',
  'nombre_jugador',
  'temporada',
  'jornada',
  'fecha',
  'localia',
  'club',
  'rival',
  'resultado',
  'competencia',
  'posicion',
  'titular',
  'minutos',
  'goles',
  'asistencias',
  'tarjeta_amarilla',
  'tarjeta_roja',
  'notas',
]

export const PLAYER_HEADERS = [
  'id_jugador',
  'rut',
  'nombre_jugador',
  'api_football_id',
]

const HEADER_ALIASES = {
  player_id: ['id_jugador', 'jugador_id', 'player_id', 'id_interno', 'identificador', 'uuid'],
  rut: ['rut', 'rut_jugador', 'registro_unico_tributario', 'documento'],
  nombre_jugador: ['nombre_jugador', 'jugador', 'nombre', 'nombre_completo'],
  api_football_id: ['api_football_id', 'api_id', 'id_api', 'id_api_football', 'api_football'],
  temporada: ['temporada', 'season', 'ano', 'año'],
  jornada: ['jornada', 'jor', 'n_jornada', 'numero_jornada'],
  fecha: ['fecha', 'date', 'fecha_partido'],
  localia: ['localia', 'localía', 'condicion', 'condición', 'local_visita', 'localia_condicion'],
  club: ['club', 'equipo', 'mi_club', 'club_jugador', 'equipo_jugador'],
  rival: ['rival', 'adversario', 'rival_equipo', 'equipo_rival'],
  resultado: ['resultado', 'result', 'marcador', 'res', 'score'],
  competencia: ['competencia', 'competicion', 'competición', 'torneo', 'liga', 'categoria', 'categoría'],
  posicion: ['posicion', 'posición', 'pos', 'posicion_jugada'],
  titular: ['titular', 'titularidad', 'es_titular', 'starter'],
  minutos: ['minutos', 'min', 'minutos_jugados', 'min_jugados', 'mins'],
  goles: ['goles', 'gol', 'goles_marcados'],
  asistencias: ['asistencias', 'asistencia', 'asist', 'asistencias_dadas'],
  tarjeta_amarilla: ['tarjeta_amarilla', 'amarilla', 'amarillas', 'yellow_card', 'amarillas_recibidas'],
  tarjeta_roja: ['tarjeta_roja', 'roja', 'rojas', 'red_card', 'rojas_recibidas'],
  notas: ['notas', 'nota', 'observaciones', 'comentarios', 'observacion'],
}

const ALIAS_TO_FIELD = new Map()
for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
  for (const alias of aliases) {
    const normalized = normalizeHeaderKey(alias)
    if (normalized && !ALIAS_TO_FIELD.has(normalized)) ALIAS_TO_FIELD.set(normalized, field)
  }
}

export function normalizeHeaderKey(value) {
  return String(value ?? '')
    .replace(/^\uFEFF/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

export function isBlankValue(value) {
  return value == null || (typeof value === 'string' && value.trim() === '')
}

export function cleanText(value) {
  if (value == null) return ''
  if (value instanceof Date) return value.toISOString()
  return String(value).replace(/\s+/g, ' ').trim()
}

export function normalizeRut(value) {
  return String(value ?? '').toUpperCase().replace(/[^0-9K]/g, '')
}

function pad2(value) {
  return String(value).padStart(2, '0')
}

function isoFromParts(year, month, day) {
  if (![year, month, day].every(Number.isInteger)) return null
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) return null
  return `${year}-${pad2(month)}-${pad2(day)}`
}

// Acepta Date de XLSX, seriales de Excel y fechas escritas como DD/MM/AAAA,
// DD/MM/AA, DD-MM-AAAA, DD.MM.AAAA o AAAA-MM-DD.
export function parseStatsDate(value) {
  if (isBlankValue(value)) return null

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null
    return isoFromParts(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate())
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    // 25569 = días entre 1899-12-30 y 1970-01-01.
    const milliseconds = Math.round((value - 25569) * 86400000)
    const date = new Date(milliseconds)
    if (Number.isNaN(date.getTime())) return null
    return isoFromParts(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())
  }

  const text = String(value).trim().replace(/^'/, '')
  let match = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/)
  if (match) return isoFromParts(Number(match[1]), Number(match[2]), Number(match[3]))

  match = text.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2}|\d{4})(?:\s+.*)?$/)
  if (match) {
    let year = Number(match[3])
    if (match[3].length === 2) year = year <= 69 ? 2000 + year : 1900 + year
    return isoFromParts(year, Number(match[2]), Number(match[1]))
  }

  return null
}

export function parseIntegerCell(value) {
  if (isBlankValue(value)) return null
  if (typeof value === 'number') return Number.isFinite(value) ? Math.trunc(value) : null
  const cleaned = String(value).replace(/[^\d-]/g, '')
  if (!cleaned || cleaned === '-') return null
  const number = Number(cleaned)
  return Number.isFinite(number) ? Math.trunc(number) : null
}

export function parseBooleanCell(value) {
  if (isBlankValue(value)) return null
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') {
    if (value === 1) return true
    if (value === 0) return false
    return null
  }
  const text = normalizeHeaderKey(value)
  if (['si', 's', 'yes', 'y', 'true', 'verdadero', '1', 'x'].includes(text)) return true
  if (['no', 'n', 'false', 'falso', '0'].includes(text)) return false
  return null
}

// Las tarjetas pueden venir como Sí/No o como el minuto de la tarjeta (51').
export function parseCardCell(value) {
  if (isBlankValue(value)) return false
  if (typeof value === 'number') return value > 0
  const boolean = parseBooleanCell(value)
  if (boolean !== null) return boolean
  const text = cleanText(value)
  if (/^\d+\s*'?$/.test(text)) return Number(text.replace(/[^\d]/g, '')) > 0
  if (/^(tarjeta\s+)?(amarilla|roja)/i.test(text)) return true
  return null
}

export function normalizeLocalia(value) {
  if (isBlankValue(value)) return null
  const text = normalizeHeaderKey(value)
  if (['a', 'away', 'auswarts', 'auswaerts', 'fuera', 'visitante', 'v', 'foraneo'].includes(text)) return 'A'
  if (['h', 'home', 'local', 'casa', 'l', 'locatario'].includes(text)) return 'H'
  return null
}

export function normalizeResultado(value) {
  const text = cleanText(value)
  if (!text) return null
  const match = text.match(/^(\d+)\s*[:xX\-–—]\s*(\d+)$/)
  return match ? `${Number(match[1])}:${Number(match[2])}` : null
}

export function parseDelimitedText(rawText) {
  let text = String(rawText ?? '').replace(/^\uFEFF/, '')
  if (!text.trim()) return []

  const lines = text.split(/\r?\n/)
  const firstLine = lines.find(line => line.trim() !== '') || ''
  const candidates = [';', ',', '\t']
  const delimiter = candidates
    .map(candidate => ({ candidate, count: countOutsideQuotes(firstLine, candidate) }))
    .sort((a, b) => b.count - a.count)[0]?.candidate || ';'

  const rows = []
  let row = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += char
      }
      continue
    }

    if (char === '"') {
      inQuotes = true
    } else if (char === delimiter) {
      row.push(field)
      field = ''
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && text[i + 1] === '\n') i += 1
      row.push(field)
      field = ''
      if (row.some(cell => cleanText(cell) !== '')) rows.push(row)
      row = []
    } else {
      field += char
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field)
    if (row.some(cell => cleanText(cell) !== '')) rows.push(row)
  }

  return rows
}

function countOutsideQuotes(text, char) {
  let count = 0
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '"') {
      if (inQuotes && text[i + 1] === '"') i += 1
      else inQuotes = !inQuotes
    } else if (!inQuotes && text[i] === char) {
      count += 1
    }
  }
  return count
}

export function rowsToRecords(tableRows) {
  if (!Array.isArray(tableRows)) throw new Error('La planilla no tiene filas legibles.')
  const rows = tableRows.map(row => (Array.isArray(row) ? row : [row]))
  if (!rows.length) throw new Error('La planilla está vacía.')

  let headerIndex = -1
  let bestCount = 0
  for (let i = 0; i < Math.min(rows.length, 12); i++) {
    const count = rows[i].filter(cell => ALIAS_TO_FIELD.has(normalizeHeaderKey(cell))).length
    if (count > bestCount) {
      bestCount = count
      headerIndex = i
    }
  }
  if (headerIndex < 0 || bestCount === 0) {
    throw new Error('No se reconoció la fila de encabezados. Usa los nombres de la plantilla.')
  }

  const columns = {}
  const unknownHeaders = []
  rows[headerIndex].forEach((cell, columnIndex) => {
    const normalized = normalizeHeaderKey(cell)
    if (!normalized) return
    const field = ALIAS_TO_FIELD.get(normalized)
    if (!field) {
      unknownHeaders.push(cleanText(cell))
      return
    }
    if (!(field in columns)) columns[field] = columnIndex
  })

  const records = []
  for (let i = headerIndex + 1; i < rows.length; i++) {
    const row = rows[i]
    if (!row.some(cell => !isBlankValue(cell))) continue
    const record = { _row: i + 1 }
    for (const [field, columnIndex] of Object.entries(columns)) {
      record[field] = row[columnIndex]
    }
    records.push(record)
  }

  return {
    records,
    headers: Object.keys(columns),
    unknownHeaders: [...new Set(unknownHeaders.filter(Boolean))],
  }
}

function pushCandidate(map, key, player) {
  if (!key) return
  if (!map.has(key)) map.set(key, [])
  map.get(key).push(player)
}

function buildPlayerIndex(players) {
  const byId = new Map()
  const byRut = new Map()
  const byApi = new Map()
  for (const player of Array.isArray(players) ? players : []) {
    if (!player) continue
    if (player.id) byId.set(String(player.id).toLowerCase(), player)
    const rut = normalizeRut(player.rut)
    if (rut) pushCandidate(byRut, rut, player)
    if (player.api_football_id != null && String(player.api_football_id).trim() !== '') {
      pushCandidate(byApi, String(player.api_football_id).trim(), player)
    }
  }
  return { byId, byRut, byApi }
}

function uniquePlayers(players) {
  return [...new Map(players.filter(Boolean).map(player => [player.id, player])).values()]
}

function findPlayer(record, index) {
  const errors = []
  const warnings = []
  const candidates = []
  const identifiersProvided = { id: false, rut: false, api: false }

  const rawId = cleanText(record.player_id)
  if (rawId) {
    identifiersProvided.id = true
    const found = index.byId.get(rawId.toLowerCase())
    if (found) candidates.push(found)
    else errors.push(`id_jugador no encontrado: ${rawId}`)
  }

  const rawRut = cleanText(record.rut)
  if (rawRut) {
    identifiersProvided.rut = true
    const key = normalizeRut(rawRut)
    const found = index.byRut.get(key) || []
    if (found.length) candidates.push(...found)
    else errors.push(`RUT no encontrado: ${rawRut}`)
  }

  const rawApi = cleanText(record.api_football_id)
  if (rawApi) {
    identifiersProvided.api = true
    const found = index.byApi.get(rawApi) || []
    if (found.length) candidates.push(...found)
    else errors.push(`api_football_id no encontrado: ${rawApi}`)
  }

  const providedAny = Object.values(identifiersProvided).some(Boolean)
  if (!providedAny) {
    errors.push('Falta id_jugador, rut o api_football_id')
    return { player: null, errors, warnings }
  }

  const unique = uniquePlayers(candidates)
  if (unique.length > 1) {
    errors.push('Los identificadores apuntan a jugadores distintos')
    return { player: null, errors, warnings }
  }

  if (!unique.length) return { player: null, errors, warnings }

  // Si un identificador resolvió pero otro no, se avisa y se usa el que sí
  // resolvió. Un conflicto de jugadores distintos sí bloquea la fila.
  if (errors.length) warnings.push(...errors)
  return { player: unique[0], errors: [], warnings }
}

function fieldText(record, field) {
  return cleanText(record[field])
}

export function buildImportItems(records, players) {
  const index = buildPlayerIndex(players)

  return (Array.isArray(records) ? records : []).map((record, recordIndex) => {
    const row = Number.isInteger(record?._row) ? record._row : recordIndex + 2
    const errors = []
    const warnings = []
    const resolved = findPlayer(record || {}, index)
    const player = resolved.player
    errors.push(...resolved.errors)
    warnings.push(...resolved.warnings)

    const fecha = parseStatsDate(record?.fecha)
    if (isBlankValue(record?.fecha)) errors.push('Falta la fecha')
    else if (!fecha) errors.push('Fecha inválida (usa DD/MM/AAAA o AAAA-MM-DD)')

    const rival = fieldText(record, 'rival')
    if (!rival) errors.push('Falta el rival')
    const competencia = fieldText(record, 'competencia')
    if (!competencia) errors.push('Falta la competencia')

    const minutos = parseIntegerCell(record?.minutos)
    if (isBlankValue(record?.minutos)) errors.push('Faltan los minutos')
    else if (minutos == null) errors.push('Minutos inválidos')
    else if (minutos < 1 || minutos > 140) errors.push('Minutos fuera de rango (1 a 140)')

    const golesRaw = parseIntegerCell(record?.goles)
    const goles = golesRaw == null ? 0 : golesRaw
    if (golesRaw != null && goles < 0) errors.push('Goles inválidos')

    const asistenciasRaw = parseIntegerCell(record?.asistencias)
    const asistencias = asistenciasRaw == null ? 0 : asistenciasRaw
    if (asistenciasRaw != null && asistencias < 0) errors.push('Asistencias inválidas')

    let jornada = null
    if (!isBlankValue(record?.jornada)) {
      jornada = parseIntegerCell(record.jornada)
      if (jornada == null || jornada < 0) {
        errors.push('Jornada inválida')
        jornada = null
      }
    }

    let localia = null
    if (!isBlankValue(record?.localia)) {
      localia = normalizeLocalia(record.localia)
      if (!localia) errors.push('Localía inválida (usa A para visita o H para local)')
    }

    let resultado = null
    if (!isBlankValue(record?.resultado)) {
      resultado = normalizeResultado(record.resultado)
      if (!resultado) errors.push('Resultado inválido (usa 0:1)')
    }

    let titular = true
    if (!isBlankValue(record?.titular)) {
      const parsedTitular = parseBooleanCell(record.titular)
      if (parsedTitular == null) errors.push('Titular inválido (usa Sí o No)')
      else titular = parsedTitular
    } else if (minutos !== null && minutos < 1) {
      titular = false
    }

    const amarilla = parseCardCell(record?.tarjeta_amarilla)
    if (amarilla == null) errors.push('Tarjeta amarilla inválida (usa Sí, No o el minuto)')
    const roja = parseCardCell(record?.tarjeta_roja)
    if (roja == null) errors.push('Tarjeta roja inválida (usa Sí, No o el minuto)')

    const temporada = fieldText(record, 'temporada') || (fecha ? fecha.slice(0, 4) : null)
    const payload = player && errors.length === 0 ? {
      player_id: player.id,
      temporada,
      jornada,
      fecha,
      localia,
      club: fieldText(record, 'club') || null,
      rival,
      resultado,
      competencia,
      posicion: fieldText(record, 'posicion') || null,
      titular,
      minutos,
      goles,
      asistencias,
      tarjeta_amarilla: amarilla === true,
      tarjeta_roja: roja === true,
      notas: fieldText(record, 'notas') || null,
      fuente: 'importado',
    } : null

    return {
      row,
      player,
      playerId: player?.id || null,
      playerName: player?.name || '',
      playerRut: player?.rut || '',
      playerProvidedName: fieldText(record, 'nombre_jugador'),
      errors,
      warnings,
      payload,
    }
  })
}

function importKey(playerId, fecha) {
  return `${String(playerId || '').toLowerCase()}|${String(fecha || '').slice(0, 10)}`
}

export function annotateImportItems(items, existingRows) {
  const existingByKey = new Map()
  for (const row of Array.isArray(existingRows) ? existingRows : []) {
    if (!row?.player_id || !row?.fecha) continue
    const key = importKey(row.player_id, row.fecha)
    if (!existingByKey.has(key)) existingByKey.set(key, [])
    existingByKey.get(key).push(row)
  }

  const seenInFile = new Map()
  return (Array.isArray(items) ? items : []).map(item => {
    const next = {
      ...item,
      errors: [...(item.errors || [])],
      warnings: [...(item.warnings || [])],
      existing: null,
    }
    if (next.errors.length || !next.payload) return next

    const key = importKey(next.playerId, next.payload.fecha)
    if (seenInFile.has(key)) {
      next.errors.push(`Partido repetido en la planilla (también en fila ${seenInFile.get(key)})`)
      return next
    }
    seenInFile.set(key, next.row)

    const matches = existingByKey.get(key) || []
    if (matches.length) {
      next.existing = matches[0]
      if (matches.length > 1) {
        next.warnings.push(`Hay ${matches.length} registros existentes de este jugador en esa fecha; se actualizará uno`)
      }
    }
    return next
  })
}

export function summarizeImport(items, updateExisting = true) {
  const summary = {
    total: Array.isArray(items) ? items.length : 0,
    nuevos: 0,
    actualizar: 0,
    omitidos: 0,
    errores: 0,
    importables: 0,
  }
  for (const item of Array.isArray(items) ? items : []) {
    if (item.errors?.length) {
      summary.errores += 1
      continue
    }
    if (item.existing) {
      if (updateExisting) {
        summary.actualizar += 1
        summary.importables += 1
      } else {
        summary.omitidos += 1
      }
    } else {
      summary.nuevos += 1
      summary.importables += 1
    }
  }
  return summary
}

function csvCell(value) {
  const text = value == null ? '' : String(value)
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function toCsv(headers, rows) {
  const lines = [headers, ...rows].map(row => row.map(csvCell).join(';'))
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

export function buildTemplateCsv() {
  return toCsv(TEMPLATE_HEADERS, [])
}

export function buildPlayersCsv(players) {
  const rows = (Array.isArray(players) ? players : [])
    .filter(Boolean)
    .map(player => [
      player.id || '',
      player.rut || '',
      player.name || '',
      player.api_football_id || '',
    ])
  return toCsv(PLAYER_HEADERS, rows)
}
