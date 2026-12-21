import { useState } from 'react'
import { createDocumentSignedUrl, isLegacyPublicDocument } from '../lib/privateDocuments'

// Enlace a un PDF interno. Abre una pestaña en blanco de forma síncrona para
// conservar el gesto del usuario, firma una URL temporal y navega a ella.
export default function DocumentLink({ value, children = 'Ver PDF', style, title }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleClick = async (event) => {
    event.preventDefault()
    if (!value || busy) return
    setBusy(true)
    setError('')
    try {
      if (isLegacyPublicDocument(value)) {
        window.open(value, '_blank', 'noopener,noreferrer')
        setBusy(false)
        return
      }

      const popup = window.open('', '_blank')
      if (popup) popup.opener = null
      const { signedUrl, error: signError } = await createDocumentSignedUrl(value, 300)
      if (signError || !signedUrl) {
        popup?.close()
        throw new Error(signError || 'No se pudo firmar el documento')
      }
      if (popup) popup.location.href = signedUrl
      else window.location.assign(signedUrl)
    } catch (openError) {
      console.error('No se pudo abrir el documento:', openError)
      setError(openError.message || 'No se pudo abrir el documento')
    } finally {
      setBusy(false)
    }
  }

  return (
    <a
      href="#"
      onClick={handleClick}
      title={error || title || 'Abrir documento'}
      aria-busy={busy}
      style={{ ...style, opacity: busy ? 0.55 : style?.opacity ?? 1 }}
    >
      {busy ? 'Abriendo...' : error ? 'No disponible' : children}
    </a>
  )
}
