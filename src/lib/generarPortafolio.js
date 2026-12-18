// Generador de fichas individuales y portafolios de jugadores NFC.
// Todo se dibuja en el navegador con jsPDF a partir de datos actuales de Supabase.
// No incluye RUT, sueldos, comisiones, datos de contacto personales ni finanzas.
import { jsPDF } from 'jspdf'
import { supabase } from './supabase'
import { canAccess } from './access'
import { AGENCY } from './agencyProfile'
import {
  buildPlayerProfile,
  fileSafeName,
  formatDateCL,
  getRecentMatches,
  sortContractsNewest,
  nombreArchivoFichaJugador,
  nombreArchivoPortafolio,
} from './portfolioModel'

export { nombreArchivoFichaJugador, nombreArchivoPortafolio }

const W = 297
const H = 167
const M = 16

const C = {
  bgTop: [11, 26, 57],
  bgBottom: [4, 10, 24],
  panel: [12, 27, 58],
  panelSoft: [19, 37, 78],
  border: [67, 58, 39],
  gold: [201, 168, 76],
  goldLight: [232, 201, 106],
  goldDeep: [101, 84, 48],
  white: [246, 243, 232],
  muted: [168, 177, 197],
  dim: [102, 117, 148],
  cream: [244, 241, 232],
  dark: [7, 16, 34],
}

const PAGE_OPTIONS = { orientation: 'landscape', unit: 'mm', format: [W, H], compress: true }
const FONT = 'helvetica'

function setFill(doc, color) { doc.setFillColor(color[0], color[1], color[2]) }
function setText(doc, color) { doc.setTextColor(color[0], color[1], color[2]) }
function setDraw(doc, color) { doc.setDrawColor(color[0], color[1], color[2]) }

function mix(a, b, t) {
  return [0, 1, 2].map(index => Math.round(a[index] + (b[index] - a[index]) * t))
}

function conOpacidad(doc, opacity, drawFn) {
  doc.saveGraphicsState()
  doc.setGState(new doc.GState({ opacity }))
  try { drawFn() } finally { doc.restoreGraphicsState() }
}

function iniciales(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return 'NFC'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return ((words[0][0] || '') + (words[words.length - 1][0] || '')).toUpperCase()
}

function truncar(doc, text, maxWidth) {
  const original = String(text ?? '—')
  if (doc.getTextWidth(original) <= maxWidth) return original
  let value = original
  while (value.length > 1 && doc.getTextWidth(value + '…') > maxWidth) value = value.slice(0, -1)
  return value.trimEnd() + '…'
}

function numero(value) {
  return Number(value || 0).toLocaleString('es-CL')
}

function medirConEstilo(doc, text, x, y, maxWidth, weight, color, size, align = 'left') {
  doc.setFont(FONT, weight)
  doc.setFontSize(size)
  setText(doc, color)
  const out = truncar(doc, text, maxWidth)
  doc.text(out, x, y, { align })
  return out
}

function dibujarTag(doc, text, x, y, size = 6.8, color = C.gold, align = 'left') {
  doc.setFont(FONT, 'bold')
  doc.setFontSize(size)
  setText(doc, color)
  doc.text(String(text).toUpperCase(), x, y, { align, charSpace: 0.55 })
}

function dibujarParrafo(doc, text, x, y, maxWidth, {
  size = 9.2, color = C.muted, lineHeight = 4.9, weight = 'normal', align = 'left', maxLines = 0,
} = {}) {
  doc.setFont(FONT, weight)
  doc.setFontSize(size)
  setText(doc, color)
  let lines = doc.splitTextToSize(String(text), maxWidth)
  if (maxLines && lines.length > maxLines) {
    const cut = lines.length > maxLines
    lines = lines.slice(0, maxLines)
    if (cut) lines[lines.length - 1] = truncar(doc, lines[lines.length - 1] + '…', maxWidth)
  }
  lines.forEach((line, index) => doc.text(line, x, y + index * lineHeight, { align }))
  return y + lines.length * lineHeight
}

// Título multlínea que se achica hasta caber en las líneas disponibles.
function dibujarTitulo(doc, text, x, y, maxWidth, {
  maxSize = 34, minSize = 20, maxLines = 2, color = C.white, weight = 'bold',
  lineHeight = 0.96, align = 'left',
} = {}) {
  doc.setFont(FONT, weight)
  let size = maxSize
  let allLines = []
  while (size >= minSize) {
    doc.setFontSize(size)
    allLines = doc.splitTextToSize(String(text || ''), maxWidth)
    if (allLines.length <= maxLines) break
    size -= 1
  }
  if (size < minSize) size = minSize
  doc.setFontSize(size)
  let lines = doc.splitTextToSize(String(text || ''), maxWidth)
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines)
    lines[lines.length - 1] = truncar(doc, lines[lines.length - 1] + '…', maxWidth)
  }
  setText(doc, color)
  const lh = size * 0.3528 * lineHeight
  lines.forEach((line, index) => doc.text(line, x, y + index * lh, { align }))
  return { size, lines, lastBaseline: y + (lines.length - 1) * lh, lineHeight: lh }
}

// ---------------------------------------------------------------------------
// Fondos y elementos institucionales
// ---------------------------------------------------------------------------

function dibujarFondo(doc, { cover = false } = {}) {
  const steps = 26
  for (let index = 0; index < steps; index += 1) {
    setFill(doc, mix(C.bgTop, C.bgBottom, index / (steps - 1)))
    doc.rect(0, (index * H) / steps, W, H / steps + 0.12, 'F')
  }

  conOpacidad(doc, 0.055, () => {
    setFill(doc, C.gold)
    doc.circle(W - 4, -14, 72, 'F')
    doc.circle(-4, H + 13, 49, 'F')
  })

  conOpacidad(doc, cover ? 0.55 : 0.32, () => {
    setDraw(doc, C.goldDeep)
    doc.setLineWidth(0.2)
    doc.line(W - 68, 0, W - 25, 58)
    doc.line(W - 57, 0, W - 14, 58)
    doc.line(W - 46, 0, W - 3, 58)
  })
}

function dibujarPlacaLogo(doc, logo, x, y, width, height) {
  setFill(doc, C.cream)
  doc.roundedRect(x, y, width, height, 1.7, 1.7, 'F')
  if (!logo) {
    doc.setFont(FONT, 'bold')
    doc.setFontSize(height * 1.25)
    setText(doc, C.dark)
    doc.text('NFC', x + width / 2, y + height * 0.64, { align: 'center' })
    return
  }
  const inset = 1.7
  const boxW = width - inset * 2
  const boxH = height - inset * 2
  const ratio = 764 / 458
  let logoW = boxW
  let logoH = logoW / ratio
  if (logoH > boxH) { logoH = boxH; logoW = logoH * ratio }
  doc.addImage(logo.dataUrl, logo.format, x + (width - logoW) / 2, y + (height - logoH) / 2, logoW, logoH)
}

function dibujarMarca(doc, assets, { large = false } = {}) {
  const plate = large
    ? { x: M, y: 11, width: 43, height: 25.8 }
    : { x: M, y: 8.2, width: 29.5, height: 17.7 }
  dibujarPlacaLogo(doc, assets?.logo, plate.x, plate.y, plate.width, plate.height)

  const textX = plate.x + plate.width + 5
  doc.setFont(FONT, 'bold')
  setText(doc, C.white)
  doc.setFontSize(large ? 13.5 : 8.6)
  doc.text(AGENCY.name.toUpperCase(), textX, large ? 22.8 : 15.2)

  doc.setFontSize(large ? 6.8 : 5.8)
  setText(doc, C.gold)
  doc.text(
    large ? 'AGENCIA DE REPRESENTACIÓN · AGENTE FIFA' : 'REPRESENTACIÓN DE FUTBOLISTAS',
    textX, large ? 29.6 : 20.5, { charSpace: large ? 0.8 : 0.55 }
  )
  if (large) {
    doc.setFont(FONT, 'normal')
    doc.setFontSize(6.6)
    setText(doc, C.muted)
    doc.text('Representamos y desarrollamos carreras de futbolistas profesionales.', textX, 35.1)
  }
}

function dibujarFooter(doc, page, total) {
  doc.setDrawColor(C.goldDeep[0], C.goldDeep[1], C.goldDeep[2])
  doc.setLineWidth(0.2)
  doc.line(M, H - 12, W - M, H - 12)

  doc.setFont(FONT, 'normal')
  doc.setFontSize(5.7)
  setText(doc, C.muted)
  doc.text(`${AGENCY.name.toUpperCase()} · ${AGENCY.license.toUpperCase()}`, M, H - 6.5)
  doc.text(`${AGENCY.email} · La Reina, Santiago`, W / 2, H - 6.5, { align: 'center' })
  doc.text(`${String(page).padStart(2, '0')} / ${String(total).padStart(2, '0')}`, W - M, H - 6.5, { align: 'right' })
}

function dibujarFooters(doc) {
  const total = doc.getNumberOfPages()
  for (let page = 1; page <= total; page += 1) {
    doc.setPage(page)
    dibujarFooter(doc, page, total)
  }
}

function dibujarPanel(doc, x, y, width, height, { fill = C.panel, stroke = C.border, radius = 2.2 } = {}) {
  setFill(doc, fill)
  setDraw(doc, stroke)
  doc.setLineWidth(0.25)
  doc.roundedRect(x, y, width, height, radius, radius, 'FD')
}

function dibujarEtiquetaValor(doc, label, value, x, y, width, { valueSize = 10.2, valueColor = C.white } = {}) {
  dibujarTag(doc, label, x, y, 5.6, C.muted)
  medirConEstilo(doc, value || '—', x, y + 6.4, width, 'bold', valueColor, valueSize)
}

function dibujarStat(doc, x, y, width, height, value, label, accent = C.gold) {
  dibujarPanel(doc, x, y, width, height, { fill: C.panelSoft, radius: 2 })
  doc.setFont(FONT, 'bold')
  doc.setFontSize(19)
  setText(doc, accent)
  doc.text(String(value ?? '—'), x + width / 2, y + height * 0.51, { align: 'center' })
  doc.setFontSize(5.4)
  setText(doc, C.muted)
  doc.text(String(label).toUpperCase(), x + width / 2, y + height - 4.1, { align: 'center', charSpace: 0.25 })
}

function dibujarMiniDato(doc, x, y, width, height, label, value) {
  dibujarPanel(doc, x, y, width, height, { fill: C.panelSoft, stroke: C.border, radius: 1.8 })
  dibujarTag(doc, label, x + 3, y + 5, 5.2, C.muted)
  medirConEstilo(doc, value || '—', x + 3, y + height - 3.8, width - 6, 'bold', C.white, 9.4)
}

function dibujarRetratoCircular(doc, asset, cx, cy, radius, name) {
  conOpacidad(doc, 0.14, () => {
    setFill(doc, C.gold)
    doc.circle(cx, cy, radius + 4.6, 'F')
  })
  if (asset) {
    doc.addImage(asset.dataUrl, asset.format, cx - radius, cy - radius, radius * 2, radius * 2)
  } else {
    setFill(doc, C.panelSoft)
    doc.circle(cx, cy, radius, 'F')
    doc.setFont(FONT, 'bold')
    doc.setFontSize(Math.max(15, radius * 0.95))
    setText(doc, C.gold)
    doc.text(iniciales(name), cx, cy + radius * 0.29, { align: 'center', baseline: 'middle' })
  }
  setDraw(doc, C.gold)
  doc.setLineWidth(1.05)
  doc.circle(cx, cy, radius, 'S')
  conOpacidad(doc, 0.55, () => {
    setDraw(doc, C.goldLight)
    doc.setLineWidth(0.22)
    doc.circle(cx, cy, radius + 2.1, 'S')
  })
}

function metricasPrincipales(latest) {
  return [
    { value: latest ? numero(latest.partidos) : '—', label: 'PARTIDOS' },
    { value: latest ? numero(latest.minutos) : '—', label: 'MINUTOS' },
    { value: latest ? numero(latest.goles) : '—', label: 'GOLES' },
    { value: latest ? numero(latest.asistencias) : '—', label: 'ASIST.' },
  ]
}

function dibujarTabla(doc, {
  x, y, width, columns, rows, rowHeight = 5.55, headerHeight = 5.7,
  fontSize = 5.9, emptyMessage = 'Sin registros',
}) {
  setFill(doc, C.panelSoft)
  doc.roundedRect(x, y, width, headerHeight, 1, 1, 'F')
  doc.setFont(FONT, 'bold')
  doc.setFontSize(5.2)
  setText(doc, C.gold)

  let cursorX = x
  for (const column of columns) {
    const align = column.align || 'left'
    const textX = align === 'right' ? cursorX + column.width - 2 : align === 'center' ? cursorX + column.width / 2 : cursorX + 2
    doc.text(truncar(doc, column.label, column.width - 4), textX, y + headerHeight * 0.68, { align })
    cursorX += column.width
  }

  let rowY = y + headerHeight
  if (!rows.length) {
    doc.setFont(FONT, 'normal')
    doc.setFontSize(6.5)
    setText(doc, C.muted)
    doc.text(emptyMessage, x + 3, rowY + 4.4)
    return rowY + 6.1
  }

  rows.forEach((row, rowIndex) => {
    if (rowIndex % 2 === 0) {
      setFill(doc, C.panel)
      doc.rect(x, rowY, width, rowHeight, 'F')
    }
    let cellX = x
    columns.forEach((column) => {
      const raw = typeof column.value === 'function' ? column.value(row) : row[column.key]
      const text = raw == null || raw === '' ? '—' : String(raw)
      const align = column.align || 'left'
      doc.setFont(FONT, column.weight || 'normal')
      doc.setFontSize(fontSize)
      setText(doc, typeof column.color === 'function' ? column.color(row) : (column.color || C.white))
      const textX = align === 'right' ? cellX + column.width - 2 : align === 'center' ? cellX + column.width / 2 : cellX + 2
      doc.text(truncar(doc, text, column.width - 4), textX, rowY + rowHeight * 0.68, { align })
      cellX += column.width
    })
    rowY += rowHeight
  })
  return rowY
}

function periodoCorto(value) {
  if (!value) return '—'
  const date = new Date(String(value).includes('T') ? value : String(value) + 'T12:00:00')
  if (Number.isNaN(date.getTime())) return '—'
  return `${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`
}

function periodoContrato(contract) {
  return `${periodoCorto(contract.fecha_inicio)} — ${contract.fecha_fin ? periodoCorto(contract.fecha_fin) : 'actual'}`
}

function fechaCorta(value) {
  if (!value) return '—'
  return formatDateCL(value, { day: '2-digit', month: '2-digit', year: '2-digit' }).replaceAll('-', '/')
}

// ---------------------------------------------------------------------------
// Imágenes: descarga, encuadre y conversión para jsPDF
// ---------------------------------------------------------------------------

function crearCacheImagenes() {
  const cache = new Map()

  const get = (key, loader) => {
    if (!cache.has(key)) cache.set(key, Promise.resolve().then(loader).catch(() => null))
    return cache.get(key)
  }

  const blobToDataURL = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })

  const cargarBitmap = async (blob) => {
    if (typeof createImageBitmap === 'function') {
      try { return await createImageBitmap(blob) } catch { /* fallback a Image */ }
    }
    const objectUrl = URL.createObjectURL(blob)
    try {
      return await new Promise((resolve, reject) => {
        const image = new Image()
        image.onload = () => resolve(image)
        image.onerror = reject
        image.src = objectUrl
      })
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
  }

  const rasterizar = async (url, { width, height, shape = 'rect', mono = false }) => {
    const response = await fetch(url, { mode: 'cors', cache: 'force-cache' })
    if (!response.ok) throw new Error(`Imagen no disponible (${response.status})`)
    const blob = await response.blob()
    const bitmap = await cargarBitmap(blob)
    const sourceW = bitmap.width || bitmap.naturalWidth
    const sourceH = bitmap.height || bitmap.naturalHeight
    if (!sourceW || !sourceH) throw new Error('Imagen sin dimensiones')

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas no disponible')

    context.save()
    if (shape === 'circle') {
      context.beginPath()
      context.arc(width / 2, height / 2, width / 2, 0, Math.PI * 2)
      context.closePath()
      context.clip()
    }
    if (mono) context.filter = 'grayscale(1) contrast(1.04) brightness(0.98)'

    const scale = Math.max(width / sourceW, height / sourceH)
    const drawW = sourceW * scale
    const drawH = sourceH * scale
    const offsetX = (width - drawW) / 2
    // Los retratos se recortan desde arriba, igual que la ficha pública.
    const offsetY = shape === 'circle' ? 0 : (height - drawH) / 2
    context.drawImage(bitmap, offsetX, offsetY, drawW, drawH)
    context.restore()
    if (typeof bitmap.close === 'function') bitmap.close()

    if (shape === 'circle') {
      return { dataUrl: canvas.toDataURL('image/png'), format: 'PNG' }
    }
    return { dataUrl: canvas.toDataURL('image/jpeg', 0.84), format: 'JPEG' }
  }

  return {
    getLogo: (url) => get(`logo|${url}`, async () => {
      const response = await fetch(url, { mode: 'cors', cache: 'force-cache' })
      if (!response.ok) throw new Error('Logo no disponible')
      return { dataUrl: await blobToDataURL(await response.blob()), format: 'PNG' }
    }),
    getCirculo: (url, size = 420) => get(`circle|${size}|${url}`, () =>
      rasterizar(url, { width: size, height: size, shape: 'circle', mono: true })),
    getRect: (url, width = 780, height = 270) => get(`rect|${width}|${height}|${url}`, () =>
      rasterizar(url, { width, height, shape: 'rect', mono: false })),
  }
}

async function cargarRetrato(dossier, cache, size = 420) {
  for (const url of (dossier.photoCandidates || []).slice(0, 5)) {
    const asset = await cache.getCirculo(url, size)
    if (asset) return { asset, url }
  }
  return { asset: null, url: null }
}

async function cargarGaleria(dossier, cache, usedUrl, max = 4) {
  const candidates = [...new Set(dossier.photoCandidates || [])].filter(url => url && url !== usedUrl).slice(0, 7)
  const assets = await Promise.all(candidates.map(url => cache.getRect(url, 780, 270)))
  return assets.filter(Boolean).slice(0, max)
}

// ---------------------------------------------------------------------------
// Acceso y carga de datos
// ---------------------------------------------------------------------------

async function verificarAccesoPortafolio() {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.user) throw new Error('Inicia sesión como administrador o agente para exportar.')

  const { data, error } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', session.user.id)
    .maybeSingle()

  if (error || !canAccess(data?.role, 'portafolio')) {
    throw new Error('Solo un administrador o agente puede generar fichas y portafolios.')
  }
}

async function traerTodo(crearConsulta) {
  const pageSize = 1000
  const rows = []
  let from = 0
  while (true) {
    const { data, error } = await crearConsulta().range(from, from + pageSize - 1)
    if (error) throw new Error(error.message)
    rows.push(...(data || []))
    if (!data || data.length < pageSize) break
    from += pageSize
  }
  return rows
}

// Los bloques nuevos de Transfermarkt / evolución física pueden no existir
// todavía si el SQL no se aplicó. La ficha debe seguir funcionando sin ellos.
async function traerOpcional(crearConsulta, label) {
  try {
    return await traerTodo(crearConsulta)
  } catch (error) {
    console.warn(`No se pudo leer ${label}; se continúa sin ese bloque:`, error.message)
    return []
  }
}

async function cargarDossiers(playerIds) {
  await verificarAccesoPortafolio()

  const ids = [...new Set((Array.isArray(playerIds) ? playerIds : [playerIds]).filter(Boolean))]
  if (!ids.length) throw new Error('Selecciona al menos un jugador.')

  const [players, contracts, agencyContracts, stats, media, playerExtras, transfers, competitionStats, physical] = await Promise.all([
    traerTodo(() => supabase.from('players')
      .select('id,name,birth_date,nationality,gender,height,weight,skill_foot,foto_url')
      .in('id', ids).order('id')),
    traerTodo(() => supabase.from('club_contracts')
      .select('id,player_id,tipo,club_name,club_destino,position,fecha_inicio,fecha_fin,contract_active,transfermarkt_profile,transfermarkt_valuation,created_at')
      .in('player_id', ids).order('id')),
    traerTodo(() => supabase.from('agency_contracts')
      .select('id,player_id,tipo,incorporation_date,contract_date,contract_active,created_at')
      .in('player_id', ids).order('id')),
    traerTodo(() => supabase.from('player_stats')
      .select('id,player_id,temporada,fecha,rival,competencia,titular,minutos,goles,asistencias,tarjeta_amarilla,tarjeta_roja')
      .in('player_id', ids).order('id')),
    traerTodo(() => supabase.from('player_media')
      .select('id,player_id,url,media_type,display_order')
      .in('player_id', ids).eq('media_type', 'photo').order('id')),
    traerOpcional(() => supabase.from('players')
      .select('id,position_detail,nationality_secondary')
      .in('id', ids).order('id'), 'perfil ampliado'),
    traerOpcional(() => supabase.from('player_transfer_history')
      .select('id,player_id,temporada,fecha,club_origen,club_destino,movimiento,valor_mercado,coste,es_futuro,fuente,url_fuente,notas')
      .in('player_id', ids).order('id'), 'historial de fichajes'),
    traerOpcional(() => supabase.from('player_competition_stats')
      .select('id,player_id,temporada,competencia,partidos,goles,asistencias,minutos,minutos_por_gol,goles_encajados,porterias_cero,tarjetas_amarillas,tarjetas_rojas,fuente,fecha_actualizacion,url_fuente')
      .in('player_id', ids).order('id'), 'rendimiento por competencia'),
    traerOpcional(() => supabase.from('player_physical_measurements')
      .select('id,player_id,fecha,tipo,peso_kg,altura_cm,grasa_pct,masa_muscular_kg,masa_muscular_pct,datos,notas,fuente,creado_por_email,created_at')
      .in('player_id', ids).order('id'), 'evolución física'),
  ])

  const groupBy = (rows, key) => {
    const grouped = new Map()
    for (const row of rows) {
      const id = row[key]
      if (!grouped.has(id)) grouped.set(id, [])
      grouped.get(id).push(row)
    }
    return grouped
  }

  const playersById = new Map(players.map(player => [player.id, player]))
  const contractsBy = groupBy(contracts, 'player_id')
  const agencyBy = groupBy(agencyContracts, 'player_id')
  const statsBy = groupBy(stats, 'player_id')
  const mediaBy = groupBy(media, 'player_id')
  const extrasById = new Map(playerExtras.map(extra => [extra.id, extra]))
  const transfersBy = groupBy(transfers, 'player_id')
  const competitionBy = groupBy(competitionStats, 'player_id')
  const physicalBy = groupBy(physical, 'player_id')

  const missing = ids.filter(id => !playersById.has(id))
  if (missing.length) throw new Error(`No se encontraron ${missing.length} jugador(es) seleccionado(s).`)

  return ids.map(id => {
    const player = { ...playersById.get(id), ...(extrasById.get(id) || {}) }
    const photos = (mediaBy.get(id) || [])
      .slice()
      .sort((a, b) => Number(a.display_order || 0) - Number(b.display_order || 0))
    const photoCandidates = [...new Set([player.foto_url, ...photos.map(photo => photo.url)].filter(Boolean))]
    return {
      player,
      contracts: contractsBy.get(id) || [],
      agencyContracts: agencyBy.get(id) || [],
      stats: statsBy.get(id) || [],
      transferHistory: (transfersBy.get(id) || []).slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))),
      competitionStats: competitionBy.get(id) || [],
      physicalMeasurements: (physicalBy.get(id) || []).slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))),
      photoCandidates,
    }
  })
}

// ---------------------------------------------------------------------------
// Ficha individual
// ---------------------------------------------------------------------------

function dibujarPortadaFicha(doc, dossier, assets, year) {
  const { player, profile } = dossier
  dibujarMarca(doc, assets, { large: true })

  dibujarTag(doc, `FICHA INDIVIDUAL · ${year}`, M, 51)
  const title = dibujarTitulo(doc, player.name.toUpperCase(), M, 69, 155, {
    maxSize: 42, minSize: 27, maxLines: 3, color: C.white, lineHeight: 0.94,
  })

  let lineY = title.lastBaseline + 11
  const position = (profile.positionDetail || profile.position || 'Jugador de fútbol').toUpperCase()
  const club = profile.currentClub.name
  medirConEstilo(
    doc, club ? `${position} · ${club}` : position, M, lineY, 158,
    'bold', C.gold, 9.4
  )
  if (profile.currentClub.note) {
    medirConEstilo(doc, profile.currentClub.note, M, lineY + 6.2, 158, 'normal', C.muted, 7.2)
  }

  const facts = [
    ['EDAD', profile.age != null ? `${profile.age} años` : '—'],
    ['ALTURA', player.height ? `${player.height} cm` : '—'],
    ['PIE HÁBIL', player.skill_foot || '—'],
  ]
  facts.forEach(([label, value], index) => {
    const x = M + index * 43
    dibujarTag(doc, label, x, 139, 5.7, C.muted)
    medirConEstilo(doc, value, x, 146.5, 39, 'bold', C.white, 10.5)
  })

  dibujarRetratoCircular(doc, assets.photo, 232, 81, 44, player.name)
  setFill(doc, C.panel)
  setDraw(doc, C.gold)
  doc.setLineWidth(0.35)
  doc.roundedRect(200, 132, 64, 10, 1.5, 1.5, 'FD')
  dibujarTag(doc, 'REPRESENTADO POR NFC', 232, 138.4, 5.8, C.gold, 'center')
}

function dibujarPerfilFicha(doc, dossier, assets) {
  const { player, profile } = dossier
  dibujarMarca(doc, assets)
  dibujarTag(doc, 'PERFIL DEPORTIVO', M, 31.5)
  dibujarTitulo(doc, player.name.toUpperCase(), M, 44, 265, {
    maxSize: 22, minSize: 13, maxLines: 1, color: C.white,
  })

  dibujarPanel(doc, M, 51, 124, 99)
  dibujarTag(doc, 'DATOS DEL JUGADOR', 24, 61, 6.3)

  const facts = [
    ['EDAD', profile.age != null ? `${profile.age} años` : '—'],
    ['NACIONALIDAD', [profile.nationality, profile.nationalitySecondary].filter(Boolean).join(' / ') || '—'],
    ['POSICIÓN', profile.positionDetail || profile.position || '—'],
    ['PIE HÁBIL', player.skill_foot || '—'],
    ['ALTURA', player.height ? `${player.height} cm` : '—'],
    ['PESO', player.weight ? `${player.weight} kg` : '—'],
    ['CLUB ACTUAL', profile.currentClub.name || '—'],
    ['EN REPRESENTACIÓN DESDE', profile.representedSince
      ? formatDateCL(profile.representedSince, { month: 'short', year: 'numeric' })
      : '—'],
  ]
  const columnXs = [24, 84]
  facts.forEach(([label, value], index) => {
    const column = index % 2
    const row = Math.floor(index / 2)
    dibujarEtiquetaValor(doc, label, value, columnXs[column], 71 + row * 18.5, 51)
  })
  if (profile.currentClub.note) {
    medirConEstilo(doc, profile.currentClub.note, 24, 142.2, 108, 'normal', C.gold, 6.9)
  }

  dibujarTag(doc, 'RENDIMIENTO', 146, 61, 6.3)
  const summary = profile.statsSummary
  if (summary.latest) {
    doc.setFont(FONT, 'normal')
    doc.setFontSize(6.6)
    setText(doc, C.muted)
    doc.text(`Temporada ${summary.latest.temporada}`, 281, 61, { align: 'right' })

    const metrics = metricasPrincipales(summary.latest)
    metrics.forEach((metric, index) => {
      dibujarStat(doc, 146 + index * 34.1, 67, 31.4, 28, metric.value, metric.label)
    })
    const latest = summary.latest
    doc.setFont(FONT, 'normal')
    doc.setFontSize(6.4)
    setText(doc, C.muted)
    doc.text(
      `TITULARIDADES ${numero(latest.titulares)}   ·   AMARILLAS ${numero(latest.amarillas)}   ·   ROJAS ${numero(latest.rojas)}`,
      146, 101.6, { charSpace: 0.3 }
    )
  } else {
    dibujarPanel(doc, 146, 67, 135, 28, { fill: C.panelSoft })
    doc.setFont(FONT, 'normal')
    doc.setFontSize(8.2)
    setText(doc, C.muted)
    doc.text('Sin estadísticas registradas para este jugador.', 146 + 67.5, 82.2, { align: 'center' })
  }

  dibujarTag(doc, 'TRAYECTORIA', 146, 111.4, 6.3)
  const contracts = sortContractsNewest(dossier.contracts)
  if (!contracts.length) {
    doc.setFont(FONT, 'normal')
    doc.setFontSize(7.4)
    setText(doc, C.muted)
    doc.text('Sin contratos registrados.', 146, 119)
  } else {
    contracts.slice(0, 3).forEach((contract, index) => {
      const y = 119.2 + index * 10.5
      const clubName = contract.club_destino || contract.club_name || 'Sin club'
      medirConEstilo(doc, clubName, 150.5, y, 96, 'bold', C.white, 8.3)
      medirConEstilo(doc, contract.tipo || 'Contrato', 281, y, 34, 'bold', C.gold, 6.2, 'right')
      const detail = `${periodoContrato(contract)}${contract.position ? ' · ' + contract.position : ''}`
      medirConEstilo(doc, detail, 150.5, y + 5, 128, 'normal', C.muted, 6.3)
    })
    if (contracts.length > 3) {
      doc.setFont(FONT, 'normal')
      doc.setFontSize(5.8)
      setText(doc, C.dim)
      doc.text(`+${contracts.length - 3} contrato(s) más en la hoja de trayectoria`, 150.5, 151.4)
    }
  }
}

function dibujarTrayectoriaFicha(doc, dossier, assets) {
  const { player, profile } = dossier
  const contracts = sortContractsNewest(dossier.contracts)
  const seasons = profile.statsSummary.seasons
  const matches = getRecentMatches(dossier.stats)

  dibujarMarca(doc, assets)
  dibujarTag(doc, 'TRAYECTORIA Y ACTIVIDAD', M, 31.5)
  dibujarTitulo(doc, player.name.toUpperCase(), M, 44, 220, {
    maxSize: 20, minSize: 12, maxLines: 1, color: C.white,
  })
  doc.setFont(FONT, 'normal')
  doc.setFontSize(6)
  setText(doc, C.muted)
  doc.text('Datos actualizados desde la plataforma NFC', 281, 44, { align: 'right' })

  dibujarTag(doc, 'HISTORIAL DE CONTRATOS', M, 56)
  const contractColumns = [
    { label: 'PERIODO', width: 27, color: C.gold, value: row => periodoContrato(row) },
    { label: 'CLUB', width: 55, weight: 'bold', value: row => row.club_destino || row.club_name || '—' },
    { label: 'TIPO', width: 21, color: C.muted, value: row => row.tipo || '—' },
    { label: 'POSICIÓN', width: 21, color: C.muted, value: row => row.position || '—' },
  ]
  const contractsBottom = dibujarTabla(doc, {
    x: M, y: 60, width: 124, columns: contractColumns, rows: contracts.slice(0, 12),
    rowHeight: 5.55, headerHeight: 5.7, fontSize: 5.8, emptyMessage: 'Sin contratos registrados',
  })
  if (contracts.length > 12) {
    doc.setFont(FONT, 'normal')
    doc.setFontSize(5.8)
    setText(doc, C.dim)
    doc.text(`+${contracts.length - 12} contrato(s) anteriores`, M + 1, contractsBottom + 4.6)
  }

  dibujarTag(doc, 'RESUMEN POR TEMPORADA', 150, 56)
  const seasonColumns = [
    { label: 'TEMP.', width: 21, color: C.gold, value: row => row.temporada },
    { key: 'partidos', label: 'PJ', width: 15, align: 'center' },
    { key: 'minutos', label: 'MIN', width: 20, align: 'center' },
    { key: 'goles', label: 'G', width: 12, align: 'center', color: C.goldLight },
    { key: 'asistencias', label: 'A', width: 13, align: 'center', color: C.goldLight },
    { key: 'titulares', label: 'TIT.', width: 16, align: 'center' },
    { key: 'amarillas', label: 'AMAR.', width: 16, align: 'center' },
    { key: 'rojas', label: 'ROJAS', width: 18, align: 'center' },
  ]
  const seasonRows = seasons.slice(0, 6).map(season => ({
    ...season,
  }))
  const seasonsBottom = dibujarTabla(doc, {
    x: 150, y: 60, width: 131, columns: seasonColumns, rows: seasonRows,
    rowHeight: 5.55, headerHeight: 5.7, fontSize: 5.7, emptyMessage: 'Sin estadísticas registradas',
  })

  const matchesTagY = Math.max(seasonsBottom + 8.4, 92)
  dibujarTag(doc, 'ÚLTIMOS PARTIDOS', 150, matchesTagY)
  const matchColumns = [
    { label: 'FECHA', width: 18, color: C.gold, value: row => fechaCorta(row.fecha) },
    { label: 'RIVAL', width: 42, weight: 'bold', value: row => row.rival || '—' },
    { label: 'COMPETENCIA', width: 38, color: C.muted, value: row => row.competencia || '—' },
    { key: 'minutos', label: 'MIN', width: 11, align: 'center' },
    { key: 'goles', label: 'G', width: 10, align: 'center', color: C.goldLight },
    { key: 'asistencias', label: 'A', width: 12, align: 'center', color: C.goldLight },
  ]
  dibujarTabla(doc, {
    x: 150, y: matchesTagY + 4, width: 131, columns: matchColumns, rows: matches,
    rowHeight: 5.55, headerHeight: 5.7, fontSize: 5.65, emptyMessage: 'Sin partidos registrados',
  })
}

function dibujarGaleriaFicha(doc, dossier, assets) {
  const { player } = dossier
  const gallery = assets.gallery || []
  dibujarMarca(doc, assets)
  dibujarTag(doc, 'REGISTRO FOTOGRÁFICO', M, 31.5)
  dibujarTitulo(doc, player.name.toUpperCase(), M, 44, 265, {
    maxSize: 20, minSize: 12, maxLines: 1, color: C.white,
  })

  const gap = 6
  const cellW = (265 - gap) / 2
  const cellH = 45
  if (gallery.length === 1) {
    const asset = gallery[0]
    doc.addImage(asset.dataUrl, asset.format, M, 53, 265, 94)
    setDraw(doc, C.goldDeep)
    doc.setLineWidth(0.35)
    doc.rect(M, 53, 265, 94, 'S')
    return
  }

  const startY = gallery.length <= 2 ? 69 : 54
  gallery.forEach((asset, index) => {
    const row = Math.floor(index / 2)
    const column = index % 2
    const lastAlone = index === gallery.length - 1 && gallery.length % 2 === 1
    const x = lastAlone ? (W - cellW) / 2 : M + column * (cellW + gap)
    const y = startY + row * (cellH + gap)
    doc.addImage(asset.dataUrl, asset.format, x, y, cellW, cellH)
    setDraw(doc, C.goldDeep)
    doc.setLineWidth(0.35)
    doc.rect(x, y, cellW, cellH, 'S')
  })
}

// ---------------------------------------------------------------------------
// Páginas opcionales alimentadas por Transfermarkt y evaluaciones físicas
// ---------------------------------------------------------------------------

function dibujarPaginaTransferencias(doc, dossier, assets, rows, firstPage) {
  const { player } = dossier
  dibujarMarca(doc, assets)
  dibujarTag(doc, firstPage ? 'HISTORIAL DE FICHAJES · TRANSFERMARKT' : 'HISTORIAL DE FICHAJES · CONTINUACIÓN', M, 31.5)
  dibujarTitulo(doc, player.name.toUpperCase(), M, 44, 265, {
    maxSize: 20, minSize: 12, maxLines: 1, color: C.white,
  })

  const columns = [
    { label: 'TEMP.', width: 18, color: C.gold, value: row => row.temporada || '—' },
    { label: 'FECHA', width: 20, color: C.gold, value: row => fechaCorta(row.fecha) },
    { label: 'DESDE', width: 57, value: row => row.club_origen || '—' },
    { label: 'HASTA', width: 57, weight: 'bold', value: row => row.club_destino || '—' },
    {
      label: 'MOVIMIENTO', width: 40, weight: 'bold',
      color: row => row.es_futuro ? C.goldLight : C.gold,
      value: row => row.es_futuro ? `${row.movimiento || 'Movimiento'} *` : (row.movimiento || '—'),
    },
    { label: 'VALOR', width: 36, align: 'right', color: C.muted, value: row => row.valor_mercado || '—' },
    { label: 'COSTE', width: 37, align: 'right', color: C.muted, value: row => row.coste || '—' },
  ]
  const bottom = dibujarTabla(doc, {
    x: M, y: 60, width: 265, columns, rows, rowHeight: 5.05, headerHeight: 5.6,
    fontSize: 5.65, emptyMessage: 'Sin movimientos registrados',
  })

  const hasFuture = rows.some(row => row.es_futuro)
  const note = `Fuente: Transfermarkt · captura 18-12-2026${hasFuture ? ' · * movimiento futuro publicado por la fuente' : ''}.`
  doc.setFont(FONT, 'normal')
  doc.setFontSize(5.8)
  setText(doc, C.dim)
  doc.text(note, M, Math.min(149, bottom + 8))
}

function sumarColumna(rows, key) {
  const values = rows.map(row => row[key]).filter(value => value != null && value !== '').map(Number).filter(Number.isFinite)
  return values.length ? values.reduce((total, value) => total + value, 0) : null
}

function filaTotalCompetencia(rows) {
  const partidos = sumarColumna(rows, 'partidos') ?? 0
  const minutos = sumarColumna(rows, 'minutos')
  const goles = sumarColumna(rows, 'goles')
  return {
    competencia: 'TOTAL',
    partidos,
    goles,
    asistencias: sumarColumna(rows, 'asistencias'),
    minutos,
    minutos_por_gol: goles && minutos != null ? Math.round(minutos / goles) : null,
    goles_encajados: sumarColumna(rows, 'goles_encajados'),
    porterias_cero: sumarColumna(rows, 'porterias_cero'),
    tarjetas_amarillas: sumarColumna(rows, 'tarjetas_amarillas'),
    tarjetas_rojas: sumarColumna(rows, 'tarjetas_rojas'),
  }
}

function dibujarPaginaRendimiento(doc, dossier, assets) {
  const { player } = dossier
  const rows = dossier.competitionStats || []
  const groups = new Map()
  rows.forEach(row => {
    const season = String(row.temporada || 'Sin temporada')
    if (!groups.has(season)) groups.set(season, [])
    groups.get(season).push(row)
  })
  const seasons = [...groups.keys()].sort((a, b) => {
    if (a === 'Carrera') return 1
    if (b === 'Carrera') return -1
    return Number(b) - Number(a) || b.localeCompare(a, 'es')
  })

  const columns = [
    { label: 'COMPETENCIA', width: 78, weight: 'bold', key: 'competencia' },
    { label: 'PJ', width: 20, align: 'center', key: 'partidos' },
    { label: 'G', width: 16, align: 'center', color: C.goldLight, key: 'goles' },
    { label: 'A', width: 16, align: 'center', color: C.goldLight, key: 'asistencias' },
    { label: 'MIN', width: 28, align: 'center', key: 'minutos' },
    {
      label: 'MIN/G', width: 28, align: 'center', color: C.muted,
      value: row => row.minutos_por_gol == null ? '—' : `${numero(row.minutos_por_gol)}'`,
    },
    { label: 'GC', width: 24, align: 'center', color: C.muted, key: 'goles_encajados' },
    { label: 'VALLAS 0', width: 26, align: 'center', color: C.muted, key: 'porterias_cero' },
    { label: 'AMAR.', width: 15, align: 'center', color: C.muted, key: 'tarjetas_amarillas' },
    { label: 'ROJAS', width: 14, align: 'center', color: C.goldLight, key: 'tarjetas_rojas' },
  ]

  let pageStarted = false
  const startPage = (continuation = false) => {
    if (pageStarted) doc.addPage()
    pageStarted = true
    dibujarFondo(doc)
    dibujarMarca(doc, assets)
    dibujarTag(doc, continuation ? 'RENDIMIENTO · TRANSFERMARKT · CONTINUACIÓN' : 'RENDIMIENTO · TRANSFERMARKT', M, 31.5)
    dibujarTitulo(doc, player.name.toUpperCase(), M, 44, 265, {
      maxSize: 20, minSize: 12, maxLines: 1, color: C.white,
    })
    doc.setFont(FONT, 'normal')
    doc.setFontSize(6)
    setText(doc, C.muted)
    doc.text('Resumen agregado por competencia · no es el registro partido a partido', 281, 31.5, { align: 'right' })
    return 52
  }

  let y = startPage(false)
  seasons.forEach((season, seasonIndex) => {
    const seasonRows = groups.get(season).slice().sort((a, b) => Number(b.partidos || 0) - Number(a.partidos || 0))
    const tableRows = seasonRows.length > 1
      ? [...seasonRows, { ...filaTotalCompetencia(seasonRows), esTotal: true }]
      : seasonRows
    const needed = 8 + 5.7 + tableRows.length * 5.25 + 5
    if (y + needed > 143 && y > 55) y = startPage(true)

    doc.setFont(FONT, 'bold')
    doc.setFontSize(7.2)
    setText(doc, C.gold)
    doc.text(
      season === 'Carrera' ? 'TODA LA CARRERA · TRANSFERMARKT' : `TEMPORADA ${season} · TRANSFERMARKT`,
      M, y + 2, { charSpace: 0.45 }
    )
    y = dibujarTabla(doc, {
      x: M, y: y + 5.5, width: 265, columns, rows: tableRows, rowHeight: 5.25,
      headerHeight: 5.7, fontSize: 5.65, emptyMessage: 'Sin registros de rendimiento',
    })
    y += 8.5
    if (seasonIndex < seasons.length - 1 && y > 128) y = startPage(true)
  })

  if (y > 132) y = startPage(true)
  const foot = 'Fuente: Transfermarkt · capturas 18-12-2026. PJ: partidos · G: goles · A: asistencias · MIN/G: minutos por gol · GC: goles encajados · VALLAS 0: porterías a cero.'
  doc.setFont(FONT, 'normal')
  doc.setFontSize(5.5)
  setText(doc, C.dim)
  const footLines = doc.splitTextToSize(foot, 265)
  footLines.forEach((line, index) => doc.text(line, M, Math.min(149, y + 1) + index * 3.2))
}

function dibujarMapaZonas(doc, x, y, width, title, zonas, accent) {
  dibujarTag(doc, title, x, y, 6.1)
  const labels = [['superior', 'SUPERIOR'], ['media', 'MEDIA'], ['inferior', 'INFERIOR']]
  const gap = 3
  const boxW = (width - gap * 2) / 3
  const top = y + 3.4
  const boxH = 18.5
  labels.forEach(([key, label], index) => {
    const raw = Number(zonas?.[key])
    const value = Number.isFinite(raw) ? raw : 0
    const intensity = Math.max(0.16, Math.min(1, value / 50))
    const fill = mix(C.panelSoft, accent, intensity)
    setFill(doc, fill)
    doc.roundedRect(x + index * (boxW + gap), top, boxW, boxH, 1.5, 1.5, 'F')
    const textColor = intensity > 0.63 ? C.dark : C.white
    doc.setFont(FONT, 'bold')
    doc.setFontSize(5.1)
    setText(doc, textColor)
    doc.text(label, x + index * (boxW + gap) + boxW / 2, top + 5.2, { align: 'center', charSpace: 0.2 })
    doc.setFontSize(14.5)
    doc.text(
      Number.isFinite(raw) ? `${raw.toLocaleString('es-CL', { maximumFractionDigits: 1 })}%` : '—',
      x + index * (boxW + gap) + boxW / 2, top + 13.4, { align: 'center' }
    )
  })
}

function dibujarPaginaEvolucionFisica(doc, dossier, assets) {
  const { player } = dossier
  const all = (dossier.physicalMeasurements || []).slice()
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
  const anthropometry = all.filter(item => item.tipo === 'antropometria')
  const loads = all.filter(item => item.tipo === 'carga_partido')
  const latestAnthro = anthropometry[anthropometry.length - 1] || null
  const latestLoad = loads[loads.length - 1] || null

  dibujarMarca(doc, assets)
  dibujarTag(doc, 'EVOLUCIÓN FÍSICA', M, 31.5)
  dibujarTitulo(doc, player.name.toUpperCase(), M, 44, 220, {
    maxSize: 20, minSize: 12, maxLines: 1, color: C.white,
  })
  doc.setFont(FONT, 'normal')
  doc.setFontSize(6)
  setText(doc, C.muted)
  doc.text('Datos internos · solo admin / agente', 281, 44, { align: 'right' })

  dibujarTag(doc, 'EVOLUCIÓN ANTROPOMÉTRICA', M, 56.5)
  const columns = [
    { label: 'FECHA', width: 29, color: C.gold, value: row => fechaCorta(row.fecha) },
    { label: 'PESO', width: 19, align: 'center', value: row => row.peso_kg == null ? '—' : numero(row.peso_kg) },
    { label: 'TALLA', width: 19, align: 'center', value: row => row.altura_cm == null ? '—' : numero(row.altura_cm) },
    { label: 'GRASA %', width: 21, align: 'center', color: C.goldLight, value: row => row.grasa_pct == null ? '—' : numero(row.grasa_pct) },
    { label: 'MÚSC. KG', width: 22, align: 'center', value: row => row.masa_muscular_kg == null ? '—' : numero(row.masa_muscular_kg) },
    { label: 'MÚSC. %', width: 22, align: 'center', color: C.goldLight, value: row => row.masa_muscular_pct == null ? '—' : numero(row.masa_muscular_pct) },
  ]
  const anthroRows = anthropometry.slice(-4)
  const tableBottom = dibujarTabla(doc, {
    x: M, y: 60.5, width: 132, columns, rows: anthroRows, rowHeight: 5.4,
    headerHeight: 5.5, fontSize: 5.65, emptyMessage: 'Sin mediciones antropométricas',
  })
  if (anthropometry.length > 4) {
    doc.setFont(FONT, 'normal')
    doc.setFontSize(5.5)
    setText(doc, C.dim)
    doc.text(`+${anthropometry.length - 4} medición(es) anteriores en la base NFC`, M, tableBottom + 4.3)
  }

  let detailY = tableBottom + (anthropometry.length > 4 ? 11 : 8.2)
  if (latestAnthro?.datos) {
    const data = latestAnthro.datos || {}
    dibujarTag(doc, 'PLIEGUES Y COMPOSICIÓN', M, detailY, 5.8)
    detailY += 5.2
    const sum3 = data.suma_3_pliegues_mm
    const sum6 = data.suma_6_pliegues_mm
    const sum8 = data.suma_8_pliegues_mm
    const somato = data.somatotipo || {}
    const lines = [
      `Suma 3 / 6 / 8 pliegues: ${sum3 ?? '—'} / ${sum6 ?? '—'} / ${sum8 ?? '—'} mm`,
      `Somatotipo: endo ${somato.endo ?? '—'} · meso ${somato.meso ?? '—'} · ecto ${somato.ecto ?? '—'}`,
      `Masa adiposa ${data.masa_adiposa_kg ?? '—'} kg · ósea ${data.masa_osea_kg ?? '—'} kg · residual ${data.masa_residual_kg ?? '—'} kg`,
      `Índice músculo-óseo: ${data.indice_musculo_oseo ?? '—'}`,
    ]
    doc.setFont(FONT, 'normal')
    doc.setFontSize(6.2)
    setText(doc, C.muted)
    lines.forEach((line, index) => doc.text(line, M, detailY + index * 4.0))
  }

  dibujarTag(doc, 'MAPA DE CALOR POR ZONA', 154, 56.5)
  const muscleZones = latestAnthro?.datos?.masa_muscular_zona_pct
  const fatZones = latestAnthro?.datos?.masa_adiposa_zona_pct
  if (muscleZones || fatZones) {
    if (muscleZones) dibujarMapaZonas(doc, 154, 62.8, 127, 'MÚSCULO POR ZONA', muscleZones, C.gold)
    if (fatZones) dibujarMapaZonas(doc, 154, 91.4, 127, 'ADIPOSO POR ZONA', fatZones, [214, 140, 90])
  } else {
    dibujarPanel(doc, 154, 60.5, 127, 40, { fill: C.panelSoft })
    doc.setFont(FONT, 'normal')
    doc.setFontSize(7.6)
    setText(doc, C.muted)
    doc.text('Sin distribución porcentual por zona en la última antropometría.', 217.5, 81.5, { align: 'center' })
  }

  if (latestLoad) {
    const data = latestLoad.datos || {}
    dibujarTag(doc, 'CARGA FÍSICA DE PARTIDO', M, 120.2, 6.2)
    doc.setFont(FONT, 'normal')
    doc.setFontSize(6.1)
    setText(doc, C.muted)
    doc.text(
      `${fechaCorta(latestLoad.fecha)} · vs ${data.rival || '—'} · ${data.campeonato || '—'}`,
      281, 120.2, { align: 'right' }
    )
    const metrics = [
      ['DISTANCIA TOTAL', data.distancia_total_m != null ? `${numero(data.distancia_total_m)} m` : '—'],
      ['14,4–19,8 KM/H', data.distancia_14_19_kmh_m != null ? `${numero(data.distancia_14_19_kmh_m)} m` : '—'],
      ['19,9–25,1 KM/H', data.distancia_19_25_kmh_m != null ? `${numero(data.distancia_19_25_kmh_m)} m` : '—'],
      ['DIST. SPRINT', data.distancia_sprint_m != null ? `${numero(data.distancia_sprint_m)} m` : '—'],
      ['SPRINTS', data.sprints != null ? numero(data.sprints) : '—'],
      ['ACELERACIONES', data.aceleraciones != null ? numero(data.aceleraciones) : '—'],
      ['DESACELERACIONES', data.desaceleraciones != null ? numero(data.desaceleraciones) : '—'],
      ['VEL. MÁXIMA', data.velocidad_max_kmh != null ? `${numero(data.velocidad_max_kmh)} km/h` : '—'],
    ]
    const gap = 2
    const boxW = (265 - gap * 7) / 8
    metrics.forEach(([label, value], index) => {
      const x = M + index * (boxW + gap)
      dibujarPanel(doc, x, 123.8, boxW, 21, { fill: C.panelSoft, radius: 1.5 })
      doc.setFont(FONT, 'bold')
      doc.setFontSize(10.8)
      setText(doc, C.goldLight)
      doc.text(String(value), x + boxW / 2, 134.6, { align: 'center' })
      doc.setFontSize(4.65)
      setText(doc, C.muted)
      doc.text(label, x + boxW / 2, 141.5, { align: 'center', charSpace: 0.12 })
    })
  } else {
    dibujarPanel(doc, M, 120.2, 265, 25, { fill: C.panel })
    doc.setFont(FONT, 'normal')
    doc.setFontSize(7.4)
    setText(doc, C.muted)
    doc.text('Sin registro de carga física de partido. La evolución se irá graficando con nuevas mediciones fechadas.', M + 8, 134.2)
  }
}

export async function construirFichaJugadorPDF(rawDossier, options = {}) {
  const dossier = buildPlayerProfile(rawDossier)
  const year = options.anio || new Date().getFullYear()
  const cache = crearCacheImagenes()
  const [logo, portrait] = await Promise.all([
    cache.getLogo(AGENCY.logoUrl),
    cargarRetrato(dossier, cache, 440),
  ])
  const gallery = await cargarGaleria(dossier, cache, portrait.url, 4)
  const assets = { logo, photo: portrait.asset, gallery }

  const doc = new jsPDF(PAGE_OPTIONS)
  doc.setProperties({
    title: `Ficha de ${dossier.player.name}`,
    subject: 'Ficha deportiva individual',
    author: AGENCY.name,
    creator: 'NFC Agency',
  })

  dibujarFondo(doc, { cover: true })
  dibujarPortadaFicha(doc, dossier, assets, year)

  doc.addPage()
  dibujarFondo(doc)
  dibujarPerfilFicha(doc, dossier, assets)

  doc.addPage()
  dibujarFondo(doc)
  dibujarTrayectoriaFicha(doc, dossier, assets)

  const transfers = dossier.transferHistory || []
  for (let offset = 0; offset < transfers.length; offset += 16) {
    doc.addPage()
    dibujarFondo(doc)
    dibujarPaginaTransferencias(doc, dossier, assets, transfers.slice(offset, offset + 16), offset === 0)
  }

  if ((dossier.competitionStats || []).length) {
    doc.addPage()
    dibujarPaginaRendimiento(doc, dossier, assets)
  }

  const hasPhysicalData = (dossier.physicalMeasurements || []).some(item =>
    item.tipo === 'antropometria' || item.tipo === 'carga_partido'
  )
  if (hasPhysicalData) {
    doc.addPage()
    dibujarFondo(doc)
    dibujarPaginaEvolucionFisica(doc, dossier, assets)
  }

  if (gallery.length) {
    doc.addPage()
    dibujarFondo(doc)
    dibujarGaleriaFicha(doc, dossier, assets)
  }

  dibujarFooters(doc)
  return doc
}

export async function generarFichaJugadorPDF(playerId, options = {}) {
  const [dossier] = await cargarDossiers([playerId])
  return construirFichaJugadorPDF(dossier, options)
}

// ---------------------------------------------------------------------------
// Portafolio de la agencia
// ---------------------------------------------------------------------------

function dibujarPortadaPortafolio(doc, assets, dossiers, year) {
  dibujarMarca(doc, assets, { large: true })

  dibujarTag(doc, `PORTAFOLIO · EDICIÓN ${year}`, M, 54, 7.2)
  dibujarTitulo(doc, 'TALENTO', M, 78, 165, {
    maxSize: 51, minSize: 40, maxLines: 1, color: C.white, lineHeight: 0.9,
  })
  dibujarTitulo(doc, 'EN JUEGO.', M, 98, 165, {
    maxSize: 51, minSize: 40, maxLines: 1, color: C.gold, lineHeight: 0.9,
  })
  dibujarParrafo(doc, 'Jugadores representados por Nueva Fútbol Chile SpA.', M, 113, 158, {
    size: 11.2, color: C.muted, lineHeight: 5,
  })

  const countLabel = `${dossiers.length} ${dossiers.length === 1 ? 'JUGADOR' : 'JUGADORES'} EN ESTA EDICIÓN`
  doc.setFont(FONT, 'bold')
  doc.setFontSize(7.2)
  const pillWidth = doc.getTextWidth(countLabel) + 15
  setFill(doc, C.gold)
  doc.roundedRect(M, 124, pillWidth, 10.5, 1.5, 1.5, 'F')
  doc.setFontSize(7.2)
  setText(doc, C.dark)
  doc.text(countLabel, M + 7.5, 130.6)

  // Monograma central de marca
  const cx = 230
  const cy = 84
  conOpacidad(doc, 0.28, () => {
    setDraw(doc, C.goldDeep)
    doc.setLineWidth(0.4)
    doc.circle(cx, cy, 43, 'S')
  })
  setDraw(doc, C.gold)
  doc.setLineWidth(0.65)
  doc.circle(cx, cy, 36, 'S')
  doc.setFont(FONT, 'bold')
  doc.setFontSize(49)
  setText(doc, C.gold)
  doc.text('NFC', cx, cy + 4.1, { align: 'center' })
  dibujarTag(doc, 'AGENCIA DE REPRESENTACIÓN', cx, cy + 16.2, 5.7, C.muted, 'center')
  dibujarTag(doc, 'CHILE · FÚTBOL PROFESIONAL', cx, cy + 22.4, 5.2, C.dim, 'center')
}

function dibujarQuienesSomos(doc, assets, dossiers, year) {
  dibujarMarca(doc, assets)
  dibujarTag(doc, 'QUIÉNES SOMOS', M, 36)

  dibujarTitulo(doc, 'REPRESENTAMOS', M, 55, 163, {
    maxSize: 30, minSize: 24, maxLines: 1, color: C.white, lineHeight: 0.94,
  })
  dibujarTitulo(doc, 'TALENTO.', M, 68.8, 163, {
    maxSize: 30, minSize: 24, maxLines: 1, color: C.gold, lineHeight: 0.94,
  })

  let textY = 84
  textY = dibujarParrafo(
    doc,
    'Nueva Fútbol Chile SpA nació en 2023 con la misión de representar el talento joven chileno con estándares profesionales FIFA.',
    M, textY, 149, { size: 9.3, color: C.white, lineHeight: 4.9 }
  ) + 3.3
  dibujarParrafo(
    doc,
    'Acompañamos a futbolistas en activo en Chile y el extranjero, combinando gestión deportiva, contratos y desarrollo de carrera.',
    M, textY, 149, { size: 9.3, color: C.muted, lineHeight: 4.9 }
  )

  const cardX = 181
  const cardY = 47
  const cardW = 100
  const cardH = 100
  dibujarPanel(doc, cardX, cardY, cardW, cardH, { fill: C.panel, stroke: C.border })
  dibujarTag(doc, 'LA AGENCIA EN CIFRAS', cardX + 9, cardY + 10, 6.2)
  const clubs = new Set(dossiers.map(dossier => dossier.profile.currentClub.name).filter(Boolean))
  const figures = [
    [String(Math.max(1, year - AGENCY.foundedYear)), 'AÑOS DE TRAYECTORIA'],
    [String(dossiers.length).padStart(2, '0'), dossiers.length === 1 ? 'JUGADOR EN ESTA EDICIÓN' : 'JUGADORES EN ESTA EDICIÓN'],
    [String(clubs.size).padStart(2, '0'), clubs.size === 1 ? 'CLUB ACTUAL' : 'CLUBES ACTUALES'],
  ]
  figures.forEach(([value, label], index) => {
    const y = cardY + 20 + index * 20.2
    doc.setFont(FONT, 'bold')
    doc.setFontSize(25)
    setText(doc, C.gold)
    doc.text(value, cardX + 9, y + 8.2)
    doc.setFontSize(5.9)
    setText(doc, C.muted)
    doc.text(label, cardX + 35, y + 4.4, { charSpace: 0.45 })
    if (index < figures.length - 1) {
      setDraw(doc, C.border)
      doc.setLineWidth(0.2)
      doc.line(cardX + 9, y + 12.8, cardX + cardW - 9, y + 12.8)
    }
  })
  doc.setFont(FONT, 'normal')
  doc.setFontSize(6.5)
  setText(doc, C.dim)
  doc.text('Liderada por Aldo Maldonado, Fundador y Agente FIFA.', cardX + 9, cardY + cardH - 8.5)
}

const SERVICIOS = [
  {
    title: 'Representación y negociación',
    detail: 'Gestión de contratos profesionales y acompañamiento ante clubes e intermediarios.',
  },
  {
    title: 'Desarrollo de carrera',
    detail: 'Planificación deportiva y acompañamiento en cada etapa de la trayectoria del jugador.',
  },
  {
    title: 'Gestión documental',
    detail: 'Contratos, anexos y documentación de representación centralizada en un solo lugar.',
  },
  {
    title: 'Seguimiento competitivo',
    detail: 'Estadísticas, trayectoria y rendimiento actualizados para apoyar cada decisión.',
  },
  {
    title: 'Imagen y comunicación',
    detail: 'Piezas gráficas y comunicación profesional para potenciar la visibilidad del jugador.',
  },
]

function dibujarServicios(doc, assets) {
  dibujarMarca(doc, assets)
  dibujarTag(doc, 'NUESTROS SERVICIOS', M, 36)
  dibujarTitulo(doc, 'ACOMPAÑAMIENTO INTEGRAL', M, 53, 265, {
    maxSize: 29, minSize: 20, maxLines: 1, color: C.white, lineHeight: 0.94,
  })
  dibujarParrafo(
    doc, 'Más que representar: ordenamos, proyectamos y acompañamos cada etapa de la carrera.',
    M, 62.5, 255, { size: 8.3, color: C.muted, lineHeight: 4.4 }
  )

  const startY = 70
  const rowH = 24.3
  const gapY = 3.6
  const colW = 129.5
  const gapX = 6
  SERVICIOS.forEach((service, index) => {
    const full = index === SERVICIOS.length - 1
    const width = full ? 265 : colW
    const x = full ? M : M + (index % 2) * (colW + gapX)
    const y = startY + Math.floor(index / 2) * (rowH + gapY)
    dibujarPanel(doc, x, y, width, rowH, { fill: C.panel, stroke: C.border, radius: 2 })
    doc.setFont(FONT, 'bold')
    doc.setFontSize(8.2)
    setText(doc, C.gold)
    doc.text(String(index + 1).padStart(2, '0'), x + 8, y + 10.2)
    doc.setFontSize(10.4)
    setText(doc, C.white)
    doc.text(service.title, x + 23, y + 10.3)
    dibujarParrafo(doc, service.detail, x + 23, y + 16.6, width - 31, {
      size: 6.7, color: C.muted, lineHeight: 3.65, maxLines: 2,
    })
  })
}

function dibujarLaminaPlantel(doc, assets, dossiers, portraits, from, to, total, year) {
  const count = dossiers.length
  const compact = count > 3
  dibujarMarca(doc, assets)
  dibujarTag(doc, 'NUESTROS REPRESENTADOS', M, 34)
  dibujarTitulo(doc, 'SELECCIÓN NFC', M, compact ? 47.5 : 51.5, 200, {
    maxSize: compact ? 23 : 28, minSize: compact ? 18 : 20, maxLines: 1, color: C.white,
  })
  doc.setFont(FONT, 'normal')
  doc.setFontSize(6.5)
  setText(doc, C.muted)
  doc.text(`EDICIÓN ${year} · ${String(from + 1).padStart(2, '0')}—${String(to).padStart(2, '0')} DE ${String(total).padStart(2, '0')}`, 281, compact ? 46.8 : 50.6, { align: 'right', charSpace: 0.45 })

  if (count <= 3) {
    const spacing = count === 3 ? 84 : count === 2 ? 92 : 0
    dossiers.forEach((dossier, index) => {
      const cx = W / 2 + (index - (count - 1) / 2) * spacing
      const radius = 26
      const centerY = 81
      dibujarRetratoCircular(doc, portraits[index], cx, centerY, radius, dossier.player.name)
      const title = dibujarTitulo(doc, dossier.player.name.toUpperCase(), cx, centerY + radius + 14, 80, {
        maxSize: 14.5, minSize: 9.5, maxLines: 2, color: C.white, align: 'center', lineHeight: 1.0,
      })
      const positionY = title.lastBaseline + 6.4
      doc.setFont(FONT, 'bold')
      doc.setFontSize(7.4)
      setText(doc, C.gold)
      doc.text(truncar(doc, (dossier.profile.positionDetail || dossier.profile.position || 'Jugador').toUpperCase(), 78), cx, positionY, { align: 'center', charSpace: 0.35 })
      doc.setFont(FONT, 'normal')
      doc.setFontSize(8.3)
      setText(doc, C.muted)
      doc.text(truncar(doc, dossier.profile.currentClub.name || 'Sin club', 78), cx, positionY + 5.3, { align: 'center' })
    })
    return
  }

  const rowCenters = [65.5, 115.5]
  const columnCenters = [60.2, 148.5, 236.8]
  dossiers.forEach((dossier, index) => {
    const row = Math.floor(index / 3)
    const column = index % 3
    const cx = columnCenters[column]
    const cy = rowCenters[row]
    const radius = 15.2
    dibujarRetratoCircular(doc, portraits[index], cx, cy, radius, dossier.player.name)
    const title = dibujarTitulo(doc, dossier.player.name.toUpperCase(), cx, cy + radius + 4.3, 80, {
      maxSize: 8.2, minSize: 6.6, maxLines: 2, color: C.white, align: 'center', lineHeight: 1.0,
    })
    const positionY = title.lastBaseline + 4.4
    doc.setFont(FONT, 'bold')
    doc.setFontSize(5.8)
    setText(doc, C.gold)
    doc.text(truncar(doc, (dossier.profile.positionDetail || dossier.profile.position || 'Jugador').toUpperCase(), 78), cx, positionY, { align: 'center', charSpace: 0.3 })
    doc.setFont(FONT, 'normal')
    doc.setFontSize(6.9)
    setText(doc, C.muted)
    doc.text(truncar(doc, dossier.profile.currentClub.name || 'Sin club', 78), cx, positionY + 4.1, { align: 'center' })
  })
}

function dibujarLaminaJugador(doc, assets, dossier, portrait, year) {
  const { player, profile } = dossier
  dibujarMarca(doc, assets)

  dibujarRetratoCircular(doc, portrait, 64.5, 82, 37.5, player.name)
  dibujarTag(doc, 'REPRESENTADO POR NUEVA FÚTBOL CHILE', 64.5, 133.3, 5.5, C.muted, 'center')

  const rightX = 122
  const rightW = 159
  dibujarTag(doc, `${(profile.positionDetail || profile.position || 'Jugador').toUpperCase()} · ${profile.currentClub.isLoan ? 'PRÉSTAMO' : 'PLANTEL NFC'}`, rightX, 39.5, 6.7)
  const title = dibujarTitulo(doc, player.name.toUpperCase(), rightX, 52.5, rightW, {
    maxSize: 29, minSize: 18, maxLines: 2, color: C.white, lineHeight: 0.94,
  })
  let cursorY = title.lastBaseline + 8.6
  medirConEstilo(doc, profile.currentClub.name || 'Sin club', rightX, cursorY, rightW, 'bold', C.white, 10.4)
  if (profile.currentClub.note) {
    cursorY += 5.8
    medirConEstilo(doc, profile.currentClub.note, rightX, cursorY, rightW, 'normal', C.gold, 7.0)
  }

  const metaY = 92
  const metaGap = 3
  const metaW = (rightW - metaGap * 3) / 4
  const meta = [
    ['EDAD', profile.age != null ? `${profile.age} años` : '—'],
    ['NACIONALIDAD', [profile.nationality, profile.nationalitySecondary].filter(Boolean).join(' / ') || '—'],
    ['ALTURA', player.height ? `${player.height} cm` : '—'],
    ['PIE HÁBIL', player.skill_foot || '—'],
  ]
  meta.forEach(([label, value], index) => {
    dibujarMiniDato(doc, rightX + index * (metaW + metaGap), metaY, metaW, 16.5, label, value)
  })

  const latest = profile.statsSummary.latest
  const statsLabelY = metaY + 24.5
  if (latest) {
    doc.setFont(FONT, 'bold')
    doc.setFontSize(5.8)
    setText(doc, C.gold)
    doc.text(`RENDIMIENTO · TEMPORADA ${latest.temporada}`, rightX, statsLabelY, { charSpace: 0.45 })
    const metrics = metricasPrincipales(latest)
    const statW = (rightW - metaGap * 3) / 4
    metrics.forEach((metric, index) => {
      dibujarStat(doc, rightX + index * (statW + metaGap), statsLabelY + 4.5, statW, 25.5, metric.value, metric.label)
    })
  } else {
    doc.setFont(FONT, 'bold')
    doc.setFontSize(5.8)
    setText(doc, C.gold)
    doc.text('RENDIMIENTO', rightX, statsLabelY, { charSpace: 0.45 })
    dibujarPanel(doc, rightX, statsLabelY + 4.5, rightW, 25.5, { fill: C.panelSoft })
    doc.setFont(FONT, 'normal')
    doc.setFontSize(8)
    setText(doc, C.muted)
    doc.text('Sin estadísticas registradas para este jugador.', rightX + rightW / 2, statsLabelY + 19.3, { align: 'center' })
  }
}

function dibujarCierrePortafolio(doc, assets) {
  dibujarMarca(doc, assets)
  dibujarTag(doc, 'CONTACTO', M, 42)
  dibujarTitulo(doc, 'HABLEMOS', M, 66, 160, {
    maxSize: 45, minSize: 34, maxLines: 1, color: C.white, lineHeight: 0.9,
  })
  dibujarTitulo(doc, 'DE TALENTO.', M, 87, 160, {
    maxSize: 45, minSize: 34, maxLines: 1, color: C.gold, lineHeight: 0.9,
  })
  dibujarParrafo(
    doc,
    '¿Te interesa conocer más sobre algún jugador de este portafolio? Escríbenos y conversemos sobre el siguiente paso.',
    M, 103, 145, { size: 9.4, color: C.muted, lineHeight: 4.9 }
  )
  dibujarParrafo(
    doc,
    'La información deportiva de este portafolio se actualiza desde la plataforma de Nueva Fútbol Chile SpA.',
    M, 134, 145, { size: 6.8, color: C.dim, lineHeight: 3.8 }
  )

  const panelX = 181
  const panelY = 48
  const panelW = 100
  const panelH = 101
  dibujarPanel(doc, panelX, panelY, panelW, panelH)
  dibujarTag(doc, 'NFC · CONTACTO', panelX + 10, panelY + 13, 6.2)
  doc.setFont(FONT, 'bold')
  doc.setFontSize(15)
  setText(doc, C.white)
  doc.text(AGENCY.founder, panelX + 10, panelY + 28)
  doc.setFont(FONT, 'normal')
  doc.setFontSize(7.2)
  setText(doc, C.gold)
  doc.text(AGENCY.founderRole, panelX + 10, panelY + 35)

  setDraw(doc, C.border)
  doc.setLineWidth(0.25)
  doc.line(panelX + 10, panelY + 42, panelX + panelW - 10, panelY + 42)
  dibujarTag(doc, 'EMAIL', panelX + 10, panelY + 52, 5.4, C.dim)
  medirConEstilo(doc, AGENCY.email, panelX + 10, panelY + 58.5, panelW - 20, 'bold', C.goldLight, 9.2)
  dibujarTag(doc, 'DIRECCIÓN', panelX + 10, panelY + 69.5, 5.4, C.dim)
  dibujarParrafo(doc, AGENCY.address, panelX + 10, panelY + 76, panelW - 20, {
    size: 7.4, color: C.white, lineHeight: 4,
  })
  dibujarTag(doc, 'LICENCIA', panelX + 10, panelY + 92, 5.4, C.dim)
  medirConEstilo(doc, AGENCY.license, panelX + 10, panelY + 98.5, panelW - 20, 'bold', C.white, 7.6)
}

export async function construirPortafolioPDF(rawDossiers, options = {}) {
  const dossiers = (rawDossiers || []).map(buildPlayerProfile)
  if (!dossiers.length) throw new Error('Selecciona al menos un jugador.')
  const year = options.anio || new Date().getFullYear()
  const incluirFichas = options.incluirFichasDetalladas !== false
  const cache = crearCacheImagenes()
  const logo = await cache.getLogo(AGENCY.logoUrl)
  const portraits = await Promise.all(dossiers.map(async dossier => (await cargarRetrato(dossier, cache, 380)).asset))
  const assets = { logo }

  const doc = new jsPDF(PAGE_OPTIONS)
  doc.setProperties({
    title: `Portafolio NFC ${year}`,
    subject: 'Portafolio de jugadores representados',
    author: AGENCY.name,
    creator: 'NFC Agency',
  })

  dibujarFondo(doc, { cover: true })
  dibujarPortadaPortafolio(doc, assets, dossiers, year)

  doc.addPage()
  dibujarFondo(doc)
  dibujarQuienesSomos(doc, assets, dossiers, year)

  doc.addPage()
  dibujarFondo(doc)
  dibujarServicios(doc, assets)

  for (let from = 0; from < dossiers.length; from += 6) {
    const slice = dossiers.slice(from, from + 6)
    const slicePortraits = portraits.slice(from, from + 6)
    doc.addPage()
    dibujarFondo(doc)
    dibujarLaminaPlantel(doc, assets, slice, slicePortraits, from, from + slice.length, dossiers.length, year)
  }

  if (incluirFichas) {
    dossiers.forEach((dossier, index) => {
      doc.addPage()
      dibujarFondo(doc)
      dibujarLaminaJugador(doc, assets, dossier, portraits[index], year)
    })
  }

  doc.addPage()
  dibujarFondo(doc)
  dibujarCierrePortafolio(doc, assets)

  dibujarFooters(doc)
  return doc
}

export async function generarPortafolioPDF(playerIds, options = {}) {
  const dossiers = await cargarDossiers(playerIds)
  return construirPortafolioPDF(dossiers, options)
}
