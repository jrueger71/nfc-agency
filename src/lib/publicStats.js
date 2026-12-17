// Campos que la agencia puede decidir publicar en la ficha de un jugador.
// El perfil público solo muestran totales derivados de estos campos; nunca
// rivales, notas, tarjetas, fuente ni observaciones internas.

export const PUBLIC_STAT_OPTIONS = Object.freeze([
  { key: 'partidos', label: 'Partidos jugados' },
  { key: 'minutos', label: 'Minutos' },
  { key: 'goles', label: 'Goles' },
  { key: 'asistencias', label: 'Asistencias' },
])

const PUBLIC_STAT_KEYS = PUBLIC_STAT_OPTIONS.map((field) => field.key)

export function normalizePublicStatFields(fields) {
  const selected = new Set(Array.isArray(fields) ? fields : [])
  return PUBLIC_STAT_KEYS.filter((key) => selected.has(key))
}

export function hasPublicStats(player) {
  return !!player?.stats_visible
    && normalizePublicStatFields(player.stats_campos_publicos).length > 0
}

export function summarizePublicStats(stats) {
  const rows = Array.isArray(stats) ? stats : []
  const number = (value) => {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : 0
  }

  return {
    partidos: rows.length,
    minutos: rows.reduce((total, row) => total + number(row.minutos), 0),
    goles: rows.reduce((total, row) => total + number(row.goles), 0),
    asistencias: rows.reduce((total, row) => total + number(row.asistencias), 0),
  }
}
