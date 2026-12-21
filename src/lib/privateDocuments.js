// Documentos internos (contratos, anexos, PDFs generados).
// Los binarios se guardan en el bucket privado "nfc-docs"; las columnas
// contract_pdf_url/pdf_url contienen el path interno. Los valores antiguos son
// URLs públicas de "player-media" y se siguen abriendo mientras se migran.
import { supabase } from './supabase'

export const PRIVATE_DOCUMENTS_BUCKET = 'nfc-docs'
export const LEGACY_PUBLIC_BUCKET = 'player-media'
const LEGACY_PUBLIC_MARKER = '/storage/v1/object/public/player-media/'

export function isLegacyPublicDocument(value) {
  return typeof value === 'string' && /^https?:\/\//i.test(value)
}

export function isPrivateDocumentPath(value) {
  return typeof value === 'string' && value.length > 0 && !isLegacyPublicDocument(value)
}

export function documentDisplayName(value) {
  if (!value) return null
  const parts = String(value).split('?')[0].split('/')
  try {
    return decodeURIComponent(parts[parts.length - 1])
  } catch {
    return parts[parts.length - 1]
  }
}

// Devuelve el path dentro de player-media a partir de una URL pública antigua.
export function legacyDocumentPath(value) {
  if (!isLegacyPublicDocument(value)) return null
  try {
    const url = new URL(value)
    const index = url.pathname.indexOf(LEGACY_PUBLIC_MARKER)
    if (index === -1) return null
    return decodeURIComponent(url.pathname.slice(index + LEGACY_PUBLIC_MARKER.length))
  } catch {
    return null
  }
}

// Sube un PDF al bucket privado y devuelve el path que debe guardarse en la BD.
export async function uploadPrivateDocument(path, fileOrBlob) {
  const { error } = await supabase.storage
    .from(PRIVATE_DOCUMENTS_BUCKET)
    .upload(path, fileOrBlob, {
      contentType: fileOrBlob?.type || 'application/pdf',
      upsert: false,
    })
  if (error) throw error
  return path
}

export async function removeDocument(value) {
  if (!value) return
  if (isLegacyPublicDocument(value)) {
    const path = legacyDocumentPath(value)
    if (!path) return
    const { error } = await supabase.storage.from(LEGACY_PUBLIC_BUCKET).remove([path])
    if (error) throw error
    return
  }
  const { error } = await supabase.storage.from(PRIVATE_DOCUMENTS_BUCKET).remove([value])
  if (error) throw error
}

export async function createDocumentSignedUrl(value, expiresIn = 300) {
  if (!value) return { signedUrl: null, error: 'Documento sin referencia' }
  // Compatibilidad con documentos todavía no migrados.
  if (isLegacyPublicDocument(value)) return { signedUrl: value, error: null }
  const { data, error } = await supabase.storage
    .from(PRIVATE_DOCUMENTS_BUCKET)
    .createSignedUrl(value, expiresIn)
  if (error) return { signedUrl: null, error: error.message }
  return { signedUrl: data?.signedUrl || null, error: data?.signedUrl ? null : 'No se pudo firmar el documento' }
}
