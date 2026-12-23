// Roles y accesos de la aplicación. La UI usa esta lista para no mostrar
// secciones ni controles que el usuario no puede utilizar. La autorización
// real debe vivir en Supabase (RLS); esto es solo la capa de presentación.

export const VALID_ROLES = Object.freeze([
  'admin',
  'agente',
  'socio',
  'digitador',
  'visor',
])

export const ROUTE_ROLES = Object.freeze({
  dashboard: VALID_ROLES,
  home: ['admin', 'agente'],
  finanzas: ['admin', 'agente', 'digitador'],
  jugadores: ['admin', 'agente'],
  importar: ['admin', 'agente'],
  portafolio: ['admin', 'agente'],
  noticias: ['admin'],
  documentos: ['admin', 'agente'],
  rrss: ['admin', 'agente'],
  usuarios: ['admin'],
  scouting: ['admin', 'agente', 'socio'],
})

const VALID_ROLE_SET = new Set(VALID_ROLES)

// Un rol ausente, desconocido o con otro formato nunca debe convertirse en un
// rol con más permisos. En particular, no existe un rol por defecto.
export function normalizeRole(role) {
  return typeof role === 'string' && VALID_ROLE_SET.has(role) ? role : null
}

export function hasAnyRole(role, allowedRoles) {
  const normalized = normalizeRole(role)
  return !!normalized && Array.isArray(allowedRoles) && allowedRoles.includes(normalized)
}

export function canAccess(role, area) {
  const allowedRoles = ROUTE_ROLES[area]
  if (!allowedRoles) return false
  return hasAnyRole(role, allowedRoles)
}

export function isStaff(role) {
  return normalizeRole(role) !== null
}
