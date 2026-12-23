import test from 'node:test'
import assert from 'node:assert/strict'
import {
  VALID_ROLES,
  normalizeRole,
  hasAnyRole,
  canAccess,
  isStaff,
} from '../src/lib/access.js'

test('normalizeRole acepta solo los roles conocidos y nunca inventa uno', () => {
  for (const role of VALID_ROLES) assert.equal(normalizeRole(role), role)
  for (const role of [null, undefined, '', 'otro', 'ADMIN', ' admin ', 1, {}]) {
    assert.equal(normalizeRole(role), null)
  }
})

test('canAccess mantiene la matriz de rutas actual', () => {
  assert.equal(canAccess('admin', 'usuarios'), true)
  assert.equal(canAccess('agente', 'usuarios'), false)
  assert.equal(canAccess('admin', 'home'), true)
  assert.equal(canAccess('agente', 'home'), true)
  assert.equal(canAccess('socio', 'home'), false)
  assert.equal(canAccess('agente', 'jugadores'), true)
  assert.equal(canAccess('admin', 'importar'), true)
  assert.equal(canAccess('agente', 'importar'), true)
  assert.equal(canAccess('digitador', 'importar'), false)
  assert.equal(canAccess('socio', 'importar'), false)
  assert.equal(canAccess('agente', 'portafolio'), true)
  assert.equal(canAccess('socio', 'portafolio'), false)
  assert.equal(canAccess('digitador', 'portafolio'), false)
  assert.equal(canAccess('visor', 'portafolio'), false)
  assert.equal(canAccess('socio', 'scouting'), true)
  assert.equal(canAccess('socio', 'finanzas'), false)
  assert.equal(canAccess('digitador', 'finanzas'), true)
  assert.equal(canAccess('visor', 'finanzas'), false)
})

test('una cuenta sin rol o con rol desconocido no accede a ninguna sección', () => {
  for (const role of [null, '', 'desconocido']) {
    assert.equal(isStaff(role), false)
    for (const area of ['dashboard', 'finanzas', 'jugadores', 'scouting']) {
      assert.equal(canAccess(role, area), false)
    }
  }
  assert.equal(canAccess('admin', 'no-existe'), false)
  assert.equal(canAccess('admin', 'toString'), false)
})

test('hasAnyRole exige un arreglo de roles y un rol válido', () => {
  assert.equal(hasAnyRole('admin', ['admin', 'agente']), true)
  assert.equal(hasAnyRole(null, ['admin']), false)
  assert.equal(hasAnyRole('admin', 'admin'), false)
})
