import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import ImageCropper from '../components/ImageCropper'
import {
  DEFAULT_LANDING_FEATURED_PLAYER_IDS,
  DEFAULT_LANDING_FLOATING_PLAYER_ID,
  DEFAULT_LANDING_HERO_PLAYER_ID,
} from '../lib/landingLayout'
import './LandingAdmin.css'

const PLAYER_COLUMNS = 'id,name,foto_url,position'

function initials(name) {
  if (!name) return '?'
  const words = name.trim().split(/\s+/)
  return (words[0][0] + (words[1] ? words[1][0] : '')).toUpperCase()
}

function sortPhotos(rows) {
  return [...(rows || [])].sort((a, b) => (a.display_order || 0) - (b.display_order || 0))
}

async function fetchPeople() {
  const { data: players, error: playersError } = await supabase
    .from('players_public_landing')
    .select(PLAYER_COLUMNS)
    .order('name')
  if (playersError) throw new Error(playersError.message)

  const playerIds = (players || []).map(player => player.id)
  if (!playerIds.length) return { players: [], media: [] }

  const { data: media, error: mediaError } = await supabase
    .from('player_media')
    .select('id,player_id,url,media_type,display_order')
    .in('player_id', playerIds)
    .eq('media_type', 'photo')
    .order('display_order')
  if (mediaError) throw new Error(mediaError.message)

  return { players: players || [], media: media || [] }
}

function buildInitialForm(settings, players) {
  const publicIds = new Set(players.map(player => player.id))
  const withPhoto = players.find(player => player.foto_url)

  const fallbackHero = publicIds.has(DEFAULT_LANDING_HERO_PLAYER_ID)
    ? DEFAULT_LANDING_HERO_PLAYER_ID
    : (withPhoto?.id || players[0]?.id || '')
  const hero = settings?.hero_player_id && publicIds.has(settings.hero_player_id)
    ? settings.hero_player_id
    : fallbackHero
  let floating = settings?.floating_player_id && publicIds.has(settings.floating_player_id)
    ? settings.floating_player_id
    : ''
  if (!floating) {
    const candidates = [
      DEFAULT_LANDING_FLOATING_PLAYER_ID,
      ...players.filter(player => player.foto_url).map(player => player.id),
      ...players.map(player => player.id),
    ]
    floating = candidates.find(id => id && id !== hero && publicIds.has(id)) || ''
  }

  let featured = Array.isArray(settings?.featured_player_ids)
    ? settings.featured_player_ids.filter(id => publicIds.has(id))
    : DEFAULT_LANDING_FEATURED_PLAYER_IDS.filter(id => publicIds.has(id))
  featured = [...new Set(featured)].slice(0, 4)
  while (featured.length < 4) featured.push('')

  return { hero, floating, featured }
}

export default function LandingAdmin() {
  const [players, setPlayers] = useState([])
  const [media, setMedia] = useState([])
  const [form, setForm] = useState({ hero: '', floating: '', featured: ['', '', '', ''] })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [settingsError, setSettingsError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState('')
  const [photoPlayerId, setPhotoPlayerId] = useState(null)
  const [cropperOpen, setCropperOpen] = useState(false)
  const [cropPath, setCropPath] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const [modalMsg, setModalMsg] = useState('')
  const [photoMsg, setPhotoMsg] = useState('')
  const [search, setSearch] = useState('')
  const [previewKey, setPreviewKey] = useState(0)
  const [previewMode, setPreviewMode] = useState('desktop')
  const [previewScale, setPreviewScale] = useState(0.5)
  const previewWindowRef = useRef(null)

  const photoPlayer = players.find(player => player.id === photoPlayerId) || null
  const photoImages = photoPlayer
    ? sortPhotos(media.filter(item => item.player_id === photoPlayer.id))
    : []

  const load = async () => {
    setLoading(true)
    setLoadError('')
    try {
      const people = await fetchPeople()
      const { data: settingsData, error: settingsQueryError } = await supabase
        .from('landing_settings')
        .select('hero_player_id,floating_player_id,featured_player_ids')
        .eq('id', 1)
        .maybeSingle()

      setPlayers(people.players)
      setMedia(people.media)
      setSettingsError(settingsQueryError
        ? 'Falta crear la configuración del home en Supabase. Aplica supabase/migrations/202612220001_landing_settings.sql y recarga esta pantalla.'
        : '')
      setForm(buildInitialForm(settingsQueryError ? null : settingsData, people.players))
    } catch (error) {
      console.error('No se pudo cargar el editor del home:', error)
      setLoadError('No se pudo cargar el editor del home: ' + error.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    if (previewMode !== 'desktop' || !previewWindowRef.current) return
    const node = previewWindowRef.current
    const updateScale = () => {
      if (!node.clientWidth || !node.clientHeight) return
      setPreviewScale(Math.min(node.clientWidth / 1440, node.clientHeight / 1500))
    }
    updateScale()
    const observer = new ResizeObserver(updateScale)
    observer.observe(node)
    return () => observer.disconnect()
  }, [previewMode, loading])

  const refreshPeople = async () => {
    try {
      const people = await fetchPeople()
      setPlayers(people.players)
      setMedia(people.media)
      setPreviewKey(key => key + 1)
      return true
    } catch (error) {
      setPhotoMsg('No se pudo refrescar el plantel: ' + error.message)
      return false
    }
  }

  const setFeaturedSlot = (index, value) => {
    setForm(previous => {
      const next = [...previous.featured]
      if (value) {
        const duplicateIndex = next.findIndex((id, itemIndex) => itemIndex !== index && id === value)
        if (duplicateIndex !== -1) next[duplicateIndex] = next[index] || ''
      }
      next[index] = value
      return { ...previous, featured: next }
    })
  }

  const saveSettings = async () => {
    if (settingsError) return
    if (!form.hero) {
      setSaveMsg('Elige un jugador para el hero.')
      return
    }
    setSaving(true)
    setSaveMsg('')
    const featuredPlayerIds = [...new Set(form.featured.filter(Boolean))]
    const payload = {
      id: 1,
      hero_player_id: form.hero,
      floating_player_id: form.floating || null,
      featured_player_ids: featuredPlayerIds,
      updated_at: new Date().toISOString(),
    }
    const { error } = await supabase
      .from('landing_settings')
      .upsert(payload, { onConflict: 'id' })
    setSaving(false)
    if (error) {
      setSaveMsg('No se pudo guardar: ' + error.message)
      return
    }
    setSettingsError('')
    setSaveMsg('✓ Selección guardada. La vista previa se actualizó.')
    setPreviewKey(key => key + 1)
  }

  const resetToDefaults = () => {
    setForm(buildInitialForm(null, players))
    setSaveMsg('Selección por defecto cargada en el formulario. Guarda para aplicarla.')
  }

  const openPhotoPicker = (player) => {
    setPhotoPlayerId(player.id)
    setCropperOpen(false)
    setCropPath('')
    setModalMsg('')
    setPhotoMsg('')
  }

  const closePhotoPicker = () => {
    if (photoBusy) return
    setPhotoPlayerId(null)
    setCropperOpen(false)
    setCropPath('')
    setModalMsg('')
  }

  const applyExistingPhoto = async (photo) => {
    if (!photoPlayer || photoBusy) return
    setPhotoBusy(true)
    setModalMsg('')
    try {
      const { data: rows, error: rowsError } = await supabase
        .from('player_media')
        .select('id,url,display_order')
        .eq('player_id', photoPlayer.id)
        .eq('media_type', 'photo')
        .order('display_order')
      if (rowsError) throw rowsError

      const currentRows = rows || []
      const profileRow = currentRows.find(row => row.display_order === 1)

      if (profileRow && profileRow.id !== photo.id) {
        // Intercambia las URLs: la fila de perfil (orden 1) pasa a usar la foto
        // elegida y la foto elegida conserva la anterior en la galería.
        const { error: firstError } = await supabase
          .from('player_media')
          .update({ url: photo.url })
          .eq('id', profileRow.id)
        if (firstError) throw firstError
        const { error: secondError } = await supabase
          .from('player_media')
          .update({ url: profileRow.url })
          .eq('id', photo.id)
        if (secondError) throw secondError
      } else if (!profileRow) {
        const { error: orderError } = await supabase
          .from('player_media')
          .update({ display_order: 1 })
          .eq('id', photo.id)
        if (orderError) throw orderError
      }

      const { error: playerError } = await supabase
        .from('players')
        .update({ foto_url: photo.url })
        .eq('id', photoPlayer.id)
      if (playerError) throw playerError

      setPhotoPlayerId(null)
      setPhotoMsg('✓ Foto actualizada. La vista previa ya la está usando.')
      await refreshPeople()
    } catch (error) {
      setModalMsg('No se pudo aplicar la foto: ' + error.message)
    } finally {
      setPhotoBusy(false)
    }
  }

  const applyNewPhoto = async (uploadedUrl) => {
    if (!photoPlayer || photoBusy) return
    setPhotoBusy(true)
    setModalMsg('')
    try {
      const { data: rows, error: rowsError } = await supabase
        .from('player_media')
        .select('id,url,display_order')
        .eq('player_id', photoPlayer.id)
        .eq('media_type', 'photo')
        .order('display_order')
      if (rowsError) throw rowsError

      const currentRows = rows || []
      const profileRow = currentRows.find(row => row.display_order === 1)
        || currentRows.find(row => row.url === photoPlayer.foto_url)

      if (profileRow) {
        const maxOrder = currentRows.reduce((max, row) => Math.max(max, row.display_order || 0), 0)
        const { error: oldPhotoError } = await supabase
          .from('player_media')
          .insert({
            player_id: photoPlayer.id,
            media_type: 'photo',
            url: profileRow.url,
            display_order: maxOrder + 1,
          })
        if (oldPhotoError) throw oldPhotoError

        const { error: profileError } = await supabase
          .from('player_media')
          .update({ url: uploadedUrl })
          .eq('id', profileRow.id)
        if (profileError) throw profileError
      } else {
        const { error: insertError } = await supabase
          .from('player_media')
          .insert({
            player_id: photoPlayer.id,
            media_type: 'photo',
            url: uploadedUrl,
            display_order: 1,
          })
        if (insertError) throw insertError
      }

      const { error: playerError } = await supabase
        .from('players')
        .update({ foto_url: uploadedUrl })
        .eq('id', photoPlayer.id)
      if (playerError) throw playerError

      setPhotoPlayerId(null)
      setCropperOpen(false)
      setCropPath('')
      setPhotoMsg('✓ Foto nueva subida y aplicada. La vista previa ya la está usando.')
      await refreshPeople()
    } catch (error) {
      setModalMsg('No se pudo guardar la foto nueva: ' + error.message)
    } finally {
      setPhotoBusy(false)
    }
  }

  const filteredPlayers = players.filter(player =>
    player.name.toLowerCase().includes(search.trim().toLowerCase())
  )

  if (loading) {
    return <div className="home-admin" style={{ textAlign: 'center', padding: 80 }}>CARGANDO EDITOR DEL HOME...</div>
  }

  if (loadError) {
    return (
      <div className="home-admin" style={{ maxWidth: 680, padding: 40 }}>
        <div style={{ color: '#f87171', marginBottom: 16 }}>{loadError}</div>
        <button type="button" className="home-admin-btn home-admin-btn-gold" onClick={load}>REINTENTAR</button>
      </div>
    )
  }

  return (
    <div className="home-admin">
      <div className="home-admin-header">
        <div>
          <div className="home-admin-kicker">Administración · Home público</div>
          <h1 className="home-admin-title">DISEÑO DEL HOME</h1>
          <p className="home-admin-subtitle">
            Elige quién abre la portada, qué fotos usan las tarjetas y cómo se ordena el plantel destacado. La vista previa es el home real.
          </p>
        </div>
        <div className="home-admin-header-actions">
          <a className="home-admin-btn home-admin-btn-line" href="/" target="_blank" rel="noreferrer">Abrir home ↗</a>
          <a className="home-admin-btn home-admin-btn-line" href="/admin/jugadores">Plantel Admin</a>
        </div>
      </div>

      {settingsError && (
        <div className="home-admin-notice">
          {settingsError}{' '}
          <button type="button" className="home-admin-inline-link" onClick={load}>Recargar</button>
        </div>
      )}

      <div className="home-admin-layout">
        <div className="home-admin-controls">
          <section className="home-admin-panel">
            <div className="home-admin-panel-head">
              <div>
                <div className="home-admin-panel-kicker">Portada</div>
                <h2>HERO Y TARJETA FLOTANTE</h2>
              </div>
            </div>
            <div className="home-admin-fields">
              <label className="home-admin-field">
                <span>JUGADOR PRINCIPAL · HERO</span>
                <select value={form.hero} onChange={(event) => setForm(previous => ({ ...previous, hero: event.target.value }))}>
                  {players.map(player => <option key={player.id} value={player.id}>{player.name}</option>)}
                </select>
              </label>
              <label className="home-admin-field">
                <span>TARJETA FLOTANTE</span>
                <select value={form.floating} onChange={(event) => setForm(previous => ({ ...previous, floating: event.target.value }))}>
                  <option value="">Automático (otro jugador con foto)</option>
                  {players.map(player => <option key={player.id} value={player.id}>{player.name}</option>)}
                </select>
              </label>
            </div>
            <p className="home-admin-help">El hero usa la foto pública del jugador. La tarjeta flotante aparece sobre el hero en escritorio.</p>
          </section>

          <section className="home-admin-panel">
            <div className="home-admin-panel-head">
              <div>
                <div className="home-admin-panel-kicker">Plantel</div>
                <h2>ORDEN DE DESTACADOS</h2>
              </div>
            </div>
            <p className="home-admin-help">Estos cuatro lugares definen las primeras tarjetas del plantel. Si repites un jugador, se intercambia con el lugar anterior.</p>
            <div className="home-admin-featured-grid">
              {form.featured.map((playerId, index) => (
                <label key={index} className="home-admin-field">
                  <span>TARJETA {index + 1}</span>
                  <select value={playerId} onChange={(event) => setFeaturedSlot(index, event.target.value)}>
                    <option value="">Sin destacar</option>
                    {players.map(player => <option key={player.id} value={player.id}>{player.name}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <div className="home-admin-save-row">
              <button type="button" className="home-admin-btn home-admin-btn-gold" onClick={saveSettings} disabled={saving || !!settingsError}>
                {saving ? 'GUARDANDO...' : 'GUARDAR SELECCIÓN'}
              </button>
              <button type="button" className="home-admin-btn home-admin-btn-line" onClick={resetToDefaults} disabled={saving}>
                Cargar selección por defecto
              </button>
              {saveMsg && <span className={`home-admin-save-msg${saveMsg.startsWith('✓') ? ' is-ok' : ''}`}>{saveMsg}</span>}
            </div>
          </section>

          <section className="home-admin-panel">
            <div className="home-admin-panel-head">
              <div>
                <div className="home-admin-panel-kicker">Fotografías</div>
                <h2>FOTOS DE LAS TARJETAS</h2>
              </div>
              <input
                className="home-admin-search"
                type="search"
                placeholder="Buscar jugador..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Buscar jugador para cambiar foto"
              />
            </div>
            <p className="home-admin-help">Elige una foto de la galería o sube una nueva recortada en 3:4. La elegida se convierte en la foto pública principal del jugador.</p>
            {photoMsg && <div className={`home-admin-inline-msg${photoMsg.startsWith('✓') ? ' is-ok' : ''}`}>{photoMsg}</div>}
            {filteredPlayers.length === 0 ? (
              <div className="home-admin-empty">No hay jugadores públicos que coincidan con la búsqueda.</div>
            ) : (
              <div className="home-admin-photo-grid">
                {filteredPlayers.map(player => {
                  const isHero = form.hero === player.id
                  const isFloating = form.floating === player.id
                  return (
                    <article key={player.id} className="home-admin-photo-card">
                      <div className="home-admin-photo-thumb">
                        {player.foto_url
                          ? <img src={player.foto_url} alt="" onError={(event) => { event.currentTarget.style.display = 'none' }} />
                          : <div className="home-admin-photo-fallback">{initials(player.name)}</div>}
                        {isHero && <span className="home-admin-photo-flag">HERO</span>}
                        {isFloating && <span className="home-admin-photo-flag is-floating">FLOTANTE</span>}
                      </div>
                      <div className="home-admin-photo-info">
                        <strong>{player.name}</strong>
                        <small>{player.position || 'Jugador'}</small>
                        <button type="button" onClick={() => openPhotoPicker(player)}>Elegir foto</button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        </div>

        <aside className="home-admin-preview" aria-label="Previsualización del home">
          <div className="home-admin-preview-head">
            <div>
              <div className="home-admin-panel-kicker">Vista previa</div>
              <h2>HOME PÚBLICO</h2>
            </div>
            <div className="home-admin-preview-tools">
              <div className="home-admin-device-toggle" role="group" aria-label="Tamaño de vista previa">
                <button type="button" className={previewMode === 'desktop' ? 'is-active' : ''} aria-pressed={previewMode === 'desktop'} onClick={() => setPreviewMode('desktop')}>Escritorio</button>
                <button type="button" className={previewMode === 'mobile' ? 'is-active' : ''} aria-pressed={previewMode === 'mobile'} onClick={() => setPreviewMode('mobile')}>Móvil</button>
              </div>
              <button type="button" className="home-admin-btn home-admin-btn-line home-admin-refresh" onClick={() => setPreviewKey(key => key + 1)}>Recargar</button>
            </div>
          </div>
          <div ref={previewWindowRef} className={`home-admin-preview-window is-${previewMode}`}>
            {previewMode === 'desktop' ? (
              <div
                className="home-admin-preview-scaler"
                style={{
                  width: `${Math.round(1440 * previewScale)}px`,
                  height: `${Math.round(1500 * previewScale)}px`,
                }}
              >
                <iframe
                  key={previewKey}
                  src="/"
                  title="Previsualización del home de Nueva Fútbol Chile"
                  loading="lazy"
                  style={{ transform: `scale(${previewScale})` }}
                />
              </div>
            ) : (
              <iframe
                key={previewKey}
                src="/"
                title="Previsualización móvil del home de Nueva Fútbol Chile"
                loading="lazy"
              />
            )}
          </div>
          <p className="home-admin-preview-help">La vista previa usa el home real y puedes desplazarte dentro de ella. Los cambios de foto se aplican al instante; la selección de hero y destacados se aplica al guardar.</p>
        </aside>
      </div>

      {photoPlayer && (
        <div className="home-admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closePhotoPicker() }}>
          <div className="home-admin-modal" role="dialog" aria-modal="true" aria-labelledby="home-admin-photo-title">
            <div className="home-admin-modal-head">
              <div>
                <div className="home-admin-panel-kicker">Fotografía pública</div>
                <h2 id="home-admin-photo-title">{photoPlayer.name}</h2>
              </div>
              <button type="button" className="home-admin-modal-close" onClick={closePhotoPicker} disabled={photoBusy} aria-label="Cerrar selector de fotos">✕</button>
            </div>

            {cropperOpen ? (
              <div>
                <p className="home-admin-help">Sube y recorta una foto nueva en formato 3:4 para la tarjeta y la ficha pública.</p>
                <ImageCropper
                  shape="rect"
                  aspectRatio={3 / 4}
                  storagePath={cropPath}
                  label="Subir nueva foto para el home"
                  onSave={applyNewPhoto}
                  onCancel={() => setCropperOpen(false)}
                />
              </div>
            ) : (
              <>
                <div className="home-admin-current-photo">
                  {photoPlayer.foto_url
                    ? <img src={photoPlayer.foto_url} alt={`Foto actual de ${photoPlayer.name}`} onError={(event) => { event.currentTarget.style.display = 'none' }} />
                    : <div className="home-admin-photo-fallback">{initials(photoPlayer.name)}</div>}
                  <div>
                    <div className="home-admin-panel-kicker">Foto pública actual</div>
                    <strong>{photoPlayer.name}</strong>
                    <small>{photoPlayer.position || 'Jugador'}</small>
                  </div>
                </div>

                {photoImages.length > 0 ? (
                  <div className="home-admin-gallery">
                    {photoImages.map(photo => {
                      const isCurrent = photo.url === photoPlayer.foto_url
                      return (
                        <button
                          key={photo.id}
                          type="button"
                          className={`home-admin-gallery-item${isCurrent ? ' is-current' : ''}`}
                          onClick={() => applyExistingPhoto(photo)}
                          disabled={photoBusy}
                        >
                          <img src={photo.url} alt="" loading="lazy" />
                          <span>{isCurrent ? 'Actual' : 'Usar esta foto'}</span>
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <div className="home-admin-empty">Este jugador todavía no tiene fotos en su galería.</div>
                )}

                <div className="home-admin-modal-actions">
                  <button
                    type="button"
                    className="home-admin-btn home-admin-btn-gold"
                    onClick={() => { setCropPath(`${photoPlayer.id}/landing_${Date.now()}.jpg`); setCropperOpen(true) }}
                    disabled={photoBusy}
                  >
                    + SUBIR NUEVA FOTO
                  </button>
                  <button type="button" className="home-admin-btn home-admin-btn-line" onClick={closePhotoPicker} disabled={photoBusy}>Cerrar</button>
                </div>
              </>
            )}

            {photoBusy && <div className="home-admin-inline-msg">Aplicando foto...</div>}
            {modalMsg && <div className="home-admin-inline-msg is-error">{modalMsg}</div>}
          </div>
        </div>
      )}
    </div>
  )
}
