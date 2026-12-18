import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateAge,
  getActiveOrLatestContract,
  getCurrentClubInfo,
  getPlayerPosition,
  getRecentMatches,
  summarizeStats,
  buildPlayerProfile,
  fileSafeName,
  nombreArchivoFichaJugador,
  nombreArchivoPortafolio,
} from '../src/lib/portfolioModel.js'

test('calculateAge respeta el cumpleaños y no corre fechas por UTC', () => {
  const now = new Date(2026, 11, 17, 12, 0, 0)
  assert.equal(calculateAge('2009-12-17', now), 17)
  assert.equal(calculateAge('2009-12-18', now), 16)
  assert.equal(calculateAge('2006-01-03', now), 20)
  assert.equal(calculateAge(null, now), null)
  assert.equal(calculateAge('fecha-invalida', now), null)
})

test('contrato activo manda; un préstamo muestra club destino y origen', () => {
  const contracts = [
    { id: 'old', tipo: 'Contrato', club_name: 'Club Viejo', position: 'Defensa', contract_active: false, fecha_inicio: '2022-01-01' },
    { id: 'parent', tipo: 'Contrato', club_name: 'Club Origen', position: 'Defensa', contract_active: true, fecha_inicio: '2024-01-01' },
    { id: 'loan', tipo: 'Préstamo', club_name: 'Club Origen', club_destino: 'Club Destino', position: 'Defensa', contract_active: true, fecha_inicio: '2025-06-01' },
  ]
  const active = getActiveOrLatestContract(contracts)
  assert.equal(active.id, 'loan')
  assert.deepEqual(getCurrentClubInfo(active), {
    name: 'Club Destino',
    note: 'Préstamo de Club Origen',
    isLoan: true,
    position: 'Defensa',
    type: 'Préstamo',
  })
  assert.equal(getPlayerPosition(contracts), 'Defensa')
})

test('sin contrato activo usa el más reciente y tolera datos vacíos', () => {
  const contracts = [
    { id: 'a', tipo: 'Contrato', club_name: 'Club A', contract_active: false, fecha_inicio: '2021-01-01', position: 'Mediocampista' },
    { id: 'b', tipo: 'Cesión', club_name: 'Cedente', club_destino: 'Receptor', contract_active: false, fecha_inicio: '2023-01-01' },
  ]
  assert.equal(getActiveOrLatestContract(contracts).id, 'b')
  assert.equal(getCurrentClubInfo(contracts[1]).note, 'Cesión de Cedente')
  assert.deepEqual(getCurrentClubInfo(null), { name: null, note: null, isLoan: false, position: null, type: null })
  assert.equal(getPlayerPosition([]), null)
})

test('summarizeStats agrupa por temporada y ordena la más reciente primero', () => {
  const summary = summarizeStats([
    { temporada: '2025', minutos: '45', goles: 1, asistencias: 0, titular: false, tarjeta_amarilla: false, tarjeta_roja: false },
    { temporada: '2026', minutos: 90, goles: 2, asistencias: 1, titular: true, tarjeta_amarilla: true, tarjeta_roja: false },
    { temporada: 2026, minutos: 60, goles: '1', asistencias: null, titular: true, tarjeta_amarilla: false, tarjeta_roja: true },
  ])
  assert.equal(summary.latest.temporada, '2026')
  assert.deepEqual(summary.latest, {
    temporada: '2026', partidos: 2, minutos: 150, goles: 3, asistencias: 1, titulares: 2, amarillas: 1, rojas: 1,
  })
  assert.equal(summary.seasons[1].temporada, '2025')
  assert.equal(summary.total.goles, 4)
  assert.equal(summarizeStats([]).latest, null)
  assert.equal(summarizeStats([]).total.partidos, 0)
})

test('getRecentMatches ordena por fecha descendente y respeta el límite', () => {
  const rows = [
    { fecha: '2026-01-01', rival: 'A' },
    { fecha: '2026-03-01', rival: 'B' },
    { fecha: '2026-02-01', rival: 'C' },
  ]
  assert.deepEqual(getRecentMatches(rows, 2).map(row => row.rival), ['B', 'C'])
})

test('buildPlayerProfile integra club, posición, representación y estadísticas', () => {
  const dossier = buildPlayerProfile({
    player: { name: 'Prueba', birth_date: '2000-01-01', nationality: 'Chile', nationality_secondary: 'Brasil', position_detail: 'Extremo derecho' },
    contracts: [{ tipo: 'Préstamo', club_name: 'Origen FC', club_destino: 'Destino FC', position: 'Delantero', contract_active: true, fecha_inicio: '2026-01-01' }],
    agencyContracts: [{ contract_active: true, incorporation_date: '2024-02-01' }],
    stats: [{ temporada: '2026', minutos: 90, goles: 1, titular: true }],
  })
  assert.equal(dossier.profile.currentClub.name, 'Destino FC')
  assert.equal(dossier.profile.position, 'Delantero')
  assert.equal(dossier.profile.positionDetail, 'Extremo derecho')
  assert.equal(dossier.profile.nationalitySecondary, 'Brasil')
  assert.equal(dossier.profile.representedSince, '2024-02-01')
  assert.equal(dossier.profile.statsSummary.latest.goles, 1)
  assert.equal(dossier.profile.recentMatches.length, 1)
})

test('nombres de archivo son seguros y consistentes', () => {
  assert.equal(fileSafeName('  Oriana Cristancho Hernández  '), 'Oriana_Cristancho_Hernandez')
  assert.equal(fileSafeName('***'), 'jugador')
  assert.equal(nombreArchivoFichaJugador('Bastian Gómez', 2026), 'Ficha_NFC_Bastian_Gomez_2026.pdf')
  assert.equal(nombreArchivoPortafolio(5, 2026), 'Portafolio_NFC_2026_5_jugadores.pdf')
})
