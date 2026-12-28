import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  TEMPLATE_HEADERS,
  annotateImportItems,
  buildImportItems,
  buildPlayersCsv,
  buildTemplateCsv,
  normalizeLocalia,
  normalizeResultado,
  normalizeRut,
  parseBooleanCell,
  parseCardCell,
  parseDelimitedText,
  parseIntegerCell,
  parseStatsDate,
  rowsToRecords,
  summarizeImport,
} from '../src/lib/statsImport.js'

const PLAYERS = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'César Bernardo Dutra',
    rut: '12.345.678-9',
    api_football_id: 12345,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Bastián Gómez',
    rut: '20.123.456-K',
    api_football_id: 99999,
  },
]

function validRecord(overrides = {}) {
  return {
    _row: 2,
    rut: '12.345.678-9',
    nombre_jugador: 'César Dutra',
    jornada: '25',
    fecha: '25/10/26',
    localia: 'A',
    club: 'Limache',
    rival: 'U. Concepción',
    resultado: '0:1',
    competencia: 'Liga de Primera 2026',
    posicion: 'POR',
    minutos: "90'",
    goles: '0',
    asistencias: '0',
    tarjeta_amarilla: '',
    tarjeta_roja: '',
    ...overrides,
  }
}

test('normaliza RUT y acepta los alias de columnas del importador', () => {
  assert.equal(normalizeRut('12.345.678-9'), '123456789')
  assert.equal(normalizeRut('20.123.456-k'), '20123456K')
  const table = [
    ['Planilla de partidos'],
    ['Jugador ID', 'RUT', 'Jornada', 'Fecha', 'Localía', 'Club', 'Rival', 'Res', 'Posición', 'Minutos'],
    ['11111111-1111-4111-8111-111111111111', '12.345.678-9', '25', '25/10/26', 'A', 'Limache', 'U. Concepción', '0:1', 'POR', '90'],
  ]
  const parsed = rowsToRecords(table)
  assert.equal(parsed.records.length, 1)
  assert.equal(parsed.records[0]._row, 3)
  assert.equal(parsed.records[0].player_id, '11111111-1111-4111-8111-111111111111')
  assert.equal(parsed.records[0].resultado, '0:1')
  assert.equal(parsed.records[0].localia, 'A')
})

test('parsea fechas de planilla y de Excel sin correr el día', () => {
  assert.equal(parseStatsDate('25/10/26'), '2026-10-25')
  assert.equal(parseStatsDate('25-10-2026'), '2026-10-25')
  assert.equal(parseStatsDate('25.10.2026'), '2026-10-25')
  assert.equal(parseStatsDate('2026-10-25'), '2026-10-25')
  assert.equal(parseStatsDate(46320), '2026-10-25')
  assert.equal(parseStatsDate(new Date(Date.UTC(2026, 9, 25))), '2026-10-25')
  assert.equal(parseStatsDate('31/02/2026'), null)
  assert.equal(parseStatsDate(''), null)
})

test('normaliza minutos, booleanos, tarjetas, localía y resultado', () => {
  assert.equal(parseIntegerCell("90'"), 90)
  assert.equal(parseIntegerCell(' J25 '), 25)
  assert.equal(parseIntegerCell(''), null)
  assert.equal(parseBooleanCell('Sí'), true)
  assert.equal(parseBooleanCell('No'), false)
  assert.equal(parseBooleanCell(''), null)
  assert.equal(parseCardCell("51'"), true)
  assert.equal(parseCardCell('No'), false)
  assert.equal(parseCardCell(''), false)
  assert.equal(parseCardCell('quizás'), null)
  assert.equal(normalizeLocalia('A'), 'A')
  assert.equal(normalizeLocalia('Local'), 'H')
  assert.equal(normalizeLocalia('Visitante'), 'A')
  assert.equal(normalizeLocalia('otra'), null)
  assert.equal(normalizeResultado('0:1'), '0:1')
  assert.equal(normalizeResultado('0x1'), '0:1')
  assert.equal(normalizeResultado('0 - 1'), '0:1')
  assert.equal(normalizeResultado('ganó'), null)
})

test('lee CSV o texto pegado con punto y coma, coma o tabulador', () => {
  const rows = parseDelimitedText('id_jugador;rut;rival;notas\r\nA;B;"U. Concepción";"Línea 1\r\nLínea 2"\r\n')
  assert.equal(rows.length, 2)
  assert.equal(rows[1][2], 'U. Concepción')
  assert.equal(rows[1][3], 'Línea 1\r\nLínea 2')
  const tabs = parseDelimitedText('id_jugador\trut\trival\nA\tB\tC')
  assert.deepEqual(tabs[0], ['id_jugador', 'rut', 'rival'])
  assert.deepEqual(tabs[1], ['A', 'B', 'C'])
  const commas = parseDelimitedText('id_jugador,rut,rival\nA,B,C')
  assert.equal(commas.length, 2)
})

test('arma la carga válida por RUT y por UUID', () => {
  const [byRut] = buildImportItems([validRecord()], PLAYERS)
  assert.deepEqual(byRut.errors, [])
  assert.equal(byRut.playerId, PLAYERS[0].id)
  assert.deepEqual(byRut.payload, {
    player_id: PLAYERS[0].id,
    temporada: '2026',
    jornada: 25,
    fecha: '2026-10-25',
    localia: 'A',
    club: 'Limache',
    rival: 'U. Concepción',
    resultado: '0:1',
    competencia: 'Liga de Primera 2026',
    posicion: 'POR',
    titular: true,
    minutos: 90,
    goles: 0,
    asistencias: 0,
    tarjeta_amarilla: false,
    tarjeta_roja: false,
    notas: null,
    fuente: 'importado',
  })

  const [byId] = buildImportItems([validRecord({
    rut: '',
    player_id: PLAYERS[1].id.toUpperCase(),
    temporada: '',
    fecha: '2026-08-22',
    goles: '1',
    tarjeta_amarilla: "51'",
    titular: 'No',
  })], PLAYERS)
  assert.deepEqual(byId.errors, [])
  assert.equal(byId.playerId, PLAYERS[1].id)
  assert.equal(byId.payload.temporada, '2026')
  assert.equal(byId.payload.goles, 1)
  assert.equal(byId.payload.tarjeta_amarilla, true)
  assert.equal(byId.payload.titular, false)
})

test('rechaza filas sin jugador, con fecha inválida o sin minutos', () => {
  const [missingId] = buildImportItems([validRecord({ rut: '' })], PLAYERS)
  assert.match(missingId.errors.join(' '), /Falta id_jugador/)

  const [badDate] = buildImportItems([validRecord({ fecha: '31/02/2026' })], PLAYERS)
  assert.match(badDate.errors.join(' '), /Fecha inválida/)

  const [noMinutes] = buildImportItems([validRecord({ minutos: '' })], PLAYERS)
  assert.match(noMinutes.errors.join(' '), /Faltan los minutos/)

  const [conflict] = buildImportItems([validRecord({
    player_id: PLAYERS[1].id,
  })], PLAYERS)
  assert.match(conflict.errors.join(' '), /apuntan a jugadores distintos/)
})

test('detecta duplicados de la planilla y partidos existentes', () => {
  const existing = [{
    id: 'existing-1',
    player_id: PLAYERS[0].id,
    fecha: '2026-10-25',
    competencia: 'Liga de Primera 2026',
    rival: 'U. Concepción',
  }]
  const items = annotateImportItems(
    buildImportItems([validRecord(), validRecord({ _row: 3 })], PLAYERS),
    existing,
  )
  assert.equal(items[0].existing.id, 'existing-1')
  assert.match(items[1].errors.join(' '), /Partido repetido en la planilla/)
  assert.deepEqual(summarizeImport(items, true), {
    total: 2,
    nuevos: 0,
    actualizar: 1,
    omitidos: 0,
    errores: 1,
    importables: 1,
  })
  assert.deepEqual(summarizeImport(items, false), {
    total: 2,
    nuevos: 0,
    actualizar: 0,
    omitidos: 1,
    errores: 1,
    importables: 0,
  })
})

test('genera plantilla y lista de jugadores con identificadores', () => {
  const template = buildTemplateCsv()
  assert.ok(template.startsWith('\uFEFF'))
  const headers = template.replace('\uFEFF', '').trim().split(';')
  assert.deepEqual(headers, TEMPLATE_HEADERS)
  assert.ok(headers.includes('id_jugador'))
  assert.ok(headers.includes('rut'))
  assert.ok(headers.includes('jornada'))
  const players = buildPlayersCsv(PLAYERS)
  assert.match(players, /11111111-1111-4111-8111-111111111111;12\.345\.678-9;César Bernardo Dutra;12345/)
})

test('la matriz de ejemplo de César Dutra es importable y suma sus 13 partidos', () => {
  const csv = readFileSync(
    new URL('../public/ejemplos/matriz_ejemplo_cesar_dutra.csv', import.meta.url),
    'utf8',
  )
  const parsed = rowsToRecords(parseDelimitedText(csv))
  assert.equal(parsed.records.length, 13)
  const items = buildImportItems(parsed.records, [{
    id: '909831f4-d8c2-4816-a449-0a8389bc446a',
    name: 'Cesar Bernardo Dutra',
    rut: '',
  }])
  assert.deepEqual(items.flatMap(item => item.errors), [])
  assert.ok(items.every(item => item.playerId === '909831f4-d8c2-4816-a449-0a8389bc446a'))
  assert.ok(items.every(item => item.payload.titular === true))
  assert.ok(items.every(item => item.payload.minutos === 90))
  assert.equal(items.reduce((sum, item) => sum + item.payload.minutos, 0), 1170)
  assert.equal(items.filter(item => item.payload.tarjeta_amarilla).length, 1)
  assert.equal(items.find(item => item.payload.tarjeta_amarilla).payload.notas, "Amarilla al 31'")
})
