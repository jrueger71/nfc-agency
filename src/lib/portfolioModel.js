// Transformaciones puras de los datos que alimentan las fichas y el portafolio.
// No depende de React ni de Supabase para poder probarse con Node.

const LOAN_RE = /(pr[eé]stamo|cesi[oó]n)/i

function asNumber(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function asDate(value) {
  if (!value) return null
  const raw = String(value)
  const parsed = new Date(raw.includes('T') ? raw : raw + 'T12:00:00')
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function timestamp(value) {
  return asDate(value)?.getTime() || 0
}

export function formatDateCL(value, options = { day: '2-digit', month: 'short', year: 'numeric' }) {
  const date = asDate(value)
  if (!date) return '—'
  return date.toLocaleDateString('es-CL', options)
}

export function calculateAge(birthDate, now = new Date()) {
  const birth = asDate(birthDate)
  if (!birth) return null
  let age = now.getFullYear() - birth.getFullYear()
  const monthDiff = now.getMonth() - birth.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) age -= 1
  return age >= 0 ? age : null
}

export function isLoanContract(contract) {
  return LOAN_RE.test(contract?.tipo || '')
}

export function sortContractsNewest(contracts = []) {
  return [...contracts].sort((a, b) =>
    timestamp(b.fecha_inicio || b.created_at) - timestamp(a.fecha_inicio || a.created_at)
  )
}

// La ficha actual de players_full_info usa el último contrato activo. Replicamos
// esa prioridad: primero un contrato activo; si no hay, el más reciente.
export function getActiveOrLatestContract(contracts = []) {
  const sorted = sortContractsNewest(contracts)
  return sorted.find((contract) => contract.contract_active === true) || sorted[0] || null
}

export function getCurrentClubInfo(contract) {
  if (!contract) return { name: null, note: null, isLoan: false, position: null, type: null }

  const loan = isLoanContract(contract)
  const origin = contract.club_name || null
  const destination = contract.club_destino || null
  let name = destination || origin
  let note = null

  if (loan) {
    name = destination || origin
    if (destination && origin) note = `${contract.tipo || 'Préstamo'} de ${origin}`
  }

  return {
    name: name || null,
    note,
    isLoan: loan,
    position: contract.position || null,
    type: contract.tipo || null,
  }
}

export function getPlayerPosition(contracts = []) {
  const sorted = sortContractsNewest(contracts)
  return sorted.find((contract) => contract.contract_active === true && contract.position)?.position
    || sorted.find((contract) => contract.position)?.position
    || null
}

function getAgencyRepresentation(agencyContracts = []) {
  if (!agencyContracts.length) return null
  const sorted = [...agencyContracts].sort((a, b) =>
    timestamp(b.incorporation_date || b.contract_date || b.created_at)
    - timestamp(a.incorporation_date || a.contract_date || a.created_at)
  )
  const current = sorted.find((contract) => contract.contract_active === true) || sorted[0]
  return current?.incorporation_date || current?.contract_date || null
}

function seasonYear(value) {
  const match = String(value ?? '').match(/\d{4}/)
  return match ? Number(match[0]) : -1
}

function emptyTotals() {
  return {
    partidos: 0,
    minutos: 0,
    goles: 0,
    asistencias: 0,
    titulares: 0,
    amarillas: 0,
    rojas: 0,
  }
}

export function summarizeStats(stats = []) {
  const bySeason = new Map()

  for (const row of Array.isArray(stats) ? stats : []) {
    const season = row.temporada == null || row.temporada === '' ? 'Sin temporada' : String(row.temporada)
    const totals = bySeason.get(season) || emptyTotals()
    totals.partidos += 1
    totals.minutos += asNumber(row.minutos)
    totals.goles += asNumber(row.goles)
    totals.asistencias += asNumber(row.asistencias)
    if (row.titular === true) totals.titulares += 1
    if (row.tarjeta_amarilla === true) totals.amarillas += 1
    if (row.tarjeta_roja === true) totals.rojas += 1
    bySeason.set(season, totals)
  }

  const seasons = [...bySeason.entries()]
    .map(([temporada, totals]) => ({ temporada, ...totals }))
    .sort((a, b) => seasonYear(b.temporada) - seasonYear(a.temporada))

  return {
    latest: seasons[0] || null,
    seasons,
    total: seasons.reduce((acc, season) => {
      for (const key of Object.keys(emptyTotals())) acc[key] += asNumber(season[key])
      return acc
    }, emptyTotals()),
  }
}

export function getRecentMatches(stats = [], limit = 5) {
  return [...stats]
    .sort((a, b) => timestamp(b.fecha) - timestamp(a.fecha))
    .slice(0, limit)
}

export function buildPlayerProfile(dossier) {
  const { player = {}, contracts = [], agencyContracts = [], stats = [] } = dossier || {}
  const currentContract = getActiveOrLatestContract(contracts)
  const currentClub = getCurrentClubInfo(currentContract)
  const position = currentClub.position || getPlayerPosition(contracts)
  return {
    ...dossier,
    profile: {
      age: calculateAge(player.birth_date),
      position,
      positionDetail: player.position_detail || position,
      nationality: player.nationality || null,
      nationalitySecondary: player.nationality_secondary || null,
      currentClub,
      currentContract,
      representedSince: getAgencyRepresentation(agencyContracts),
      statsSummary: summarizeStats(stats),
      recentMatches: getRecentMatches(stats),
    },
  }
}

// Nombre seguro para archivos en Windows/macOS/Linux.
export function fileSafeName(value = 'jugador') {
  const normalized = String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return normalized || 'jugador'
}

export function nombreArchivoFichaJugador(name, year = new Date().getFullYear()) {
  return `Ficha_NFC_${fileSafeName(name)}_${year}.pdf`
}

export function nombreArchivoPortafolio(count, year = new Date().getFullYear()) {
  return `Portafolio_NFC_${year}_${count}_jugadores.pdf`
}
