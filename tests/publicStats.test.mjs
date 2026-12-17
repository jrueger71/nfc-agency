import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PUBLIC_STAT_OPTIONS,
  normalizePublicStatFields,
  hasPublicStats,
  summarizePublicStats,
} from '../src/lib/publicStats.js'

test('normalizePublicStatFields conserva solo campos permitidos y sin duplicados', () => {
  assert.deepEqual(
    normalizePublicStatFields(['goles', 'nombre', 'partidos', 'goles', 'minutos']),
    ['partidos', 'minutos', 'goles'],
  )
  assert.deepEqual(normalizePublicStatFields(null), [])
  assert.deepEqual(normalizePublicStatFields('goles'), [])
  assert.deepEqual(
    PUBLIC_STAT_OPTIONS.map((field) => field.key),
    ['partidos', 'minutos', 'goles', 'asistencias'],
  )
})

test('hasPublicStats exige el interruptor y al menos un campo autorizado', () => {
  assert.equal(hasPublicStats({ stats_visible: false, stats_campos_publicos: ['goles'] }), false)
  assert.equal(hasPublicStats({ stats_visible: true, stats_campos_publicos: [] }), false)
  assert.equal(hasPublicStats({ stats_visible: true, stats_campos_publicos: ['nombre'] }), false)
  assert.equal(hasPublicStats({ stats_visible: true, stats_campos_publicos: ['goles'] }), true)
  assert.equal(hasPublicStats(null), false)
})

test('summarizePublicStats calcula totales sin dejar pasar columnas internas', () => {
  const result = summarizePublicStats([
    { goles: 2, asistencias: 1, minutos: 90, tarjeta_roja: true, notas: 'privado' },
    { goles: '1', asistencias: null, minutos: 45 },
    { goles: 'no-numero', minutos: undefined },
  ])
  assert.deepEqual(result, {
    partidos: 3,
    minutos: 135,
    goles: 3,
    asistencias: 1,
  })
  assert.equal('tarjeta_roja' in result, false)
  assert.equal('notas' in result, false)
  assert.deepEqual(summarizePublicStats(null), {
    partidos: 0,
    minutos: 0,
    goles: 0,
    asistencias: 0,
  })
})
