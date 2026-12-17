import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import {
  calculateAge,
  getActiveOrLatestContract,
  getCurrentClubInfo,
  getPlayerPosition,
} from '../lib/portfolioModel'
import {
  generarFichaJugadorPDF,
  generarPortafolioPDF,
  nombreArchivoFichaJugador,
  nombreArchivoPortafolio,
} from '../lib/generarPortafolio'

const GOLD = '#C9A84C'
const PAGE_SIZE = 6

function iniciales(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return '?'
  return ((words[0][0] || '?') + (words.length > 1 ? words[words.length - 1][0] || '' : '')).toUpperCase()
}

function normalizar(text) {
  return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

const BTN_MINI = {
  fontSize: 10, padding: '5px 9px', borderRadius: 3, border: '1px solid rgba(201,168,76,0.3)',
  background: 'transparent', color: GOLD, cursor: 'pointer', fontFamily: 'inherit',
}

export default function Portafolio() {
  const navigate = useNavigate()
  const [players, setPlayers] = useState([])
  const [contracts, setContracts] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [search, setSearch] = useState('')
  const [positionFilter, setPositionFilter] = useState('Todos')
  const [selectedIds, setSelectedIds] = useState([])
  const [incluirFichas, setIncluirFichas] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [exportingId, setExportingId] = useState(null)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    Promise.all([
      supabase.from('players').select('id,name,birth_date,nationality,foto_url').order('name'),
      supabase.from('club_contracts')
        .select('id,player_id,tipo,club_name,club_destino,position,fecha_inicio,fecha_fin,contract_active,created_at')
        .order('fecha_inicio', { ascending: false }),
    ]).then(([playersResult, contractsResult]) => {
      if (!active) return
      if (playersResult.error || contractsResult.error) {
        throw new Error(playersResult.error?.message || contractsResult.error?.message || 'Error cargando jugadores')
      }
      setPlayers(playersResult.data || [])
      setContracts(contractsResult.data || [])
      setLoading(false)
    }).catch(error => {
      if (!active) return
      console.error('No se pudo cargar el selector de portafolio:', error.message)
      setLoadError('No pudimos cargar los jugadores. Revisa tu conexión e inténtalo nuevamente.')
      setLoading(false)
    })
    return () => { active = false }
  }, [reloadKey])

  const enriquecidos = useMemo(() => {
    const byPlayer = new Map()
    for (const contract of contracts) {
      if (!byPlayer.has(contract.player_id)) byPlayer.set(contract.player_id, [])
      byPlayer.get(contract.player_id).push(contract)
    }
    return players.map(player => {
      const playerContracts = byPlayer.get(player.id) || []
      const contract = getActiveOrLatestContract(playerContracts)
      const club = getCurrentClubInfo(contract)
      return {
        ...player,
        posicion: club.position || getPlayerPosition(playerContracts),
        club: club.name,
        notaClub: club.note,
        edad: calculateAge(player.birth_date),
      }
    })
  }, [players, contracts])

  const byId = useMemo(() => new Map(enriquecidos.map(player => [player.id, player])), [enriquecidos])
  const posiciones = useMemo(
    () => ['Todos', ...new Set(enriquecidos.map(player => player.posicion).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')),
    [enriquecidos]
  )
  const filtered = useMemo(() => {
    const needle = normalizar(search.trim())
    return enriquecidos.filter(player => {
      const matchPosition = positionFilter === 'Todos' || player.posicion === positionFilter
      const matchSearch = !needle || normalizar(player.name).includes(needle)
      return matchPosition && matchSearch
    })
  }, [enriquecidos, search, positionFilter])

  const rosterPages = Math.ceil(selectedIds.length / PAGE_SIZE)
  const estimatedPages = selectedIds.length
    ? 4 + rosterPages + (incluirFichas ? selectedIds.length : 0)
    : 0

  const toggle = (id) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id])
  }

  const addAllFiltered = () => {
    setSelectedIds(prev => {
      const next = [...prev]
      for (const player of filtered) if (!next.includes(player.id)) next.push(player.id)
      return next
    })
  }

  const move = (id, direction) => {
    setSelectedIds(prev => {
      const from = prev.indexOf(id)
      const to = from + direction
      if (from < 0 || to < 0 || to >= prev.length) return prev
      const next = [...prev]
      ;[next[from], next[to]] = [next[to], next[from]]
      return next
    })
  }

  const handleGenerate = async () => {
    if (!selectedIds.length) {
      setMsg('Selecciona al menos un jugador para armar el portafolio.')
      return
    }
    setGenerating(true)
    setMsg(`Generando portafolio de ${selectedIds.length} jugador${selectedIds.length === 1 ? '' : 'es'}...`)
    try {
      const doc = await generarPortafolioPDF(selectedIds, { incluirFichasDetalladas: incluirFichas })
      doc.save(nombreArchivoPortafolio(selectedIds.length))
      setMsg(`✓ Portafolio generado y descargado con ${selectedIds.length} jugador${selectedIds.length === 1 ? '' : 'es'}.`)
    } catch (error) {
      console.error('No se pudo generar el portafolio:', error)
      setMsg('No se pudo generar el portafolio: ' + error.message)
    }
    setGenerating(false)
  }

  const handleIndividual = async (player) => {
    if (exportingId) return
    setExportingId(player.id)
    setMsg(`Generando ficha de ${player.name}...`)
    try {
      const doc = await generarFichaJugadorPDF(player.id)
      doc.save(nombreArchivoFichaJugador(player.name))
      setMsg(`✓ Ficha de ${player.name} generada y descargada.`)
    } catch (error) {
      console.error('No se pudo generar la ficha:', error)
      setMsg('No se pudo generar la ficha: ' + error.message)
    }
    setExportingId(null)
  }

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 80, fontFamily: 'Bebas Neue', color: GOLD, letterSpacing: 3, fontSize: 20 }}>
        CARGANDO JUGADORES...
      </div>
    )
  }

  return (
    <div className="page" style={{ maxWidth: 1180 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 18 }}>
        <div>
          <button onClick={() => navigate('/admin/jugadores')}
            style={{ fontSize: 11, color: GOLD, background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600, letterSpacing: .5, fontFamily: 'inherit', padding: 0, marginBottom: 8 }}>
            ← VOLVER AL PLANTEL
          </button>
          <div className="bebas" style={{ fontSize: 31, lineHeight: 1.05, color: '#fff', letterSpacing: 2 }}>PORTAFOLIO DE JUGADORES</div>
          <p style={{ margin: '7px 0 0', fontSize: 12, color: 'rgba(255,255,255,0.42)', lineHeight: 1.6, maxWidth: 610 }}>
            Elige a los jugadores y el orden en que aparecerán. El PDF se arma en tu navegador con la información actualizada de la plataforma.
          </p>
        </div>
        <div style={{ fontSize: 9, letterSpacing: 1.2, color: GOLD, border: '1px solid rgba(201,168,76,0.3)', background: 'rgba(201,168,76,0.07)', borderRadius: 4, padding: '7px 11px', whiteSpace: 'nowrap' }}>
          USO INTERNO · ADMIN / AGENTE
        </div>
      </div>

      {loadError && (
        <div className="card" style={{ textAlign: 'center', padding: 40, marginBottom: 16 }}>
          <div style={{ color: '#f87171', fontSize: 13, marginBottom: 14 }}>{loadError}</div>
          <button className="btn-gold" onClick={() => setReloadKey(value => value + 1)}>REINTENTAR</button>
        </div>
      )}

      {!loadError && (
        <div className="portfolio-layout">
          <div>
            <div className="card" style={{ padding: 12, marginBottom: 14, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                value={search} onChange={event => setSearch(event.target.value)}
                placeholder="Buscar jugador por nombre..."
                aria-label="Buscar jugador por nombre"
                style={{ flex: '1 1 200px', minWidth: 160, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(201,168,76,0.2)', borderRadius: 5, padding: '8px 11px', fontSize: 13, color: '#fff', fontFamily: 'inherit', outline: 'none' }}
              />
              <select value={positionFilter} onChange={event => setPositionFilter(event.target.value)} aria-label="Filtrar por posición"
                style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(201,168,76,0.2)', borderRadius: 5, padding: '8px 10px', fontSize: 12, color: '#fff', fontFamily: 'inherit', outline: 'none' }}>
                {posiciones.map(position => <option key={position} value={position} style={{ color: '#111' }}>{position}</option>)}
              </select>
              <button onClick={addAllFiltered} disabled={!filtered.length}
                style={{ ...BTN_MINI, opacity: filtered.length ? 1 : .35 }}>
                + AÑADIR FILTRADOS ({filtered.length})
              </button>
            </div>

            {filtered.length === 0 ? (
              <div className="card" style={{ textAlign: 'center', padding: 48, color: 'rgba(255,255,255,0.4)', fontSize: 13 }}>
                No hay jugadores que coincidan con los filtros.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(158px, 1fr))', gap: 12 }}>
                {filtered.map(player => {
                  const selected = selectedIds.includes(player.id)
                  const order = selectedIds.indexOf(player.id) + 1
                  return (
                    <button
                      key={player.id}
                      type="button"
                      className="portfolio-player-card"
                      aria-pressed={selected}
                      aria-label={`${selected ? 'Quitar' : 'Agregar'} a ${player.name} ${selected ? 'del' : 'al'} portafolio`}
                      onClick={() => toggle(player.id)}
                      style={{
                        padding: 0, overflow: 'hidden', borderRadius: 9, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit',
                        background: selected ? '#132340' : '#0f1a3a',
                        border: selected ? `1px solid ${GOLD}` : '1px solid rgba(255,255,255,0.07)',
                        boxShadow: selected ? '0 0 0 1px rgba(201,168,76,0.14)' : 'none',
                      }}
                    >
                      <div style={{ position: 'relative', aspectRatio: '3/4', background: '#1a2540', overflow: 'hidden' }}>
                        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'Bebas Neue', fontSize: 34, color: 'rgba(201,168,76,0.42)' }}>
                          {iniciales(player.name)}
                        </div>
                        {player.foto_url && (
                          <img src={player.foto_url} alt="" loading="lazy"
                            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top' }}
                            onError={event => { event.currentTarget.style.display = 'none' }}
                          />
                        )}
                        <span style={{
                          position: 'absolute', top: 8, right: 8, minWidth: 24, height: 24, padding: '0 6px',
                          borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontFamily: 'Bebas Neue', fontSize: 14, letterSpacing: .5,
                          background: selected ? GOLD : 'rgba(4,10,24,0.72)', color: selected ? '#0f1a3a' : 'rgba(255,255,255,0.65)',
                          border: selected ? 'none' : '1px solid rgba(255,255,255,0.22)',
                        }}>{selected ? `✓ ${order}` : '+'}</span>
                      </div>
                      <div style={{ padding: '10px 11px 11px' }}>
                        <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.42)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 3 }}>
                          {player.posicion || 'Sin posición'}
                        </div>
                        <div style={{ fontSize: 13, color: '#fff', fontWeight: 600, lineHeight: 1.3, minHeight: 34 }}>
                          {player.name}
                        </div>
                        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.48)', marginTop: 5, lineHeight: 1.4 }}>
                          {player.club || 'Sin club'}
                        </div>
                        {player.notaClub && (
                          <div style={{ fontSize: 10, color: 'rgba(52,211,153,0.75)', marginTop: 2, lineHeight: 1.35 }}>{player.notaClub}</div>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <aside className="card portfolio-aside" style={{ padding: 17, border: '1px solid rgba(201,168,76,0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
              <div className="section-title" style={{ fontSize: 18, margin: 0 }}>PORTAFOLIO</div>
              <div style={{ fontFamily: 'Bebas Neue', fontSize: 22, color: GOLD }}>{String(selectedIds.length).padStart(2, '0')}</div>
            </div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', lineHeight: 1.55, marginBottom: 12 }}>
              El orden de esta lista es el orden de aparición en el PDF.
            </div>

            {selectedIds.length === 0 ? (
              <div style={{ border: '1px dashed rgba(201,168,76,0.22)', borderRadius: 7, padding: '18px 12px', fontSize: 12, color: 'rgba(255,255,255,0.35)', lineHeight: 1.7, textAlign: 'center', marginBottom: 14 }}>
                Selecciona jugadores de la grilla para comenzar tu portafolio.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 335, overflowY: 'auto', paddingRight: 3, marginBottom: 14 }}>
                {selectedIds.map((id, index) => {
                  const player = byId.get(id)
                  if (!player) return null
                  return (
                    <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '7px 8px', background: 'rgba(255,255,255,0.035)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 6 }}>
                      <span style={{ fontFamily: 'Bebas Neue', fontSize: 17, color: GOLD, width: 21, flexShrink: 0 }}>{String(index + 1).padStart(2, '0')}</span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 12, color: '#fff', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', title: player.name }}>{player.name}</div>
                        <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.38)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {player.posicion || 'Sin posición'} · {player.club || 'Sin club'}
                        </div>
                      </div>
                      <button type="button" className="portfolio-icon-btn" title="Subir" aria-label={`Subir a ${player.name}`} disabled={index === 0} onClick={() => move(id, -1)}>↑</button>
                      <button type="button" className="portfolio-icon-btn" title="Bajar" aria-label={`Bajar a ${player.name}`} disabled={index === selectedIds.length - 1} onClick={() => move(id, 1)}>↓</button>
                      <button type="button" className="portfolio-icon-btn" title="Descargar ficha individual" aria-label={`Descargar ficha individual de ${player.name}`} disabled={!!exportingId || generating} onClick={() => handleIndividual(player)}>
                        {exportingId === id ? '…' : 'PDF'}
                      </button>
                      <button type="button" className="portfolio-icon-btn" title="Quitar del portafolio" aria-label={`Quitar a ${player.name} del portafolio`} disabled={generating} onClick={() => toggle(id)}>✕</button>
                    </div>
                  )
                })}
              </div>
            )}

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9, cursor: 'pointer', marginBottom: 12, fontSize: 12, color: 'rgba(255,255,255,0.65)', lineHeight: 1.5 }}>
              <input type="checkbox" checked={incluirFichas} onChange={event => setIncluirFichas(event.target.checked)} disabled={generating}
                style={{ accentColor: GOLD, width: 15, height: 15, marginTop: 2, flexShrink: 0 }} />
              <span>Incluir una <strong style={{ color: '#fff' }}>lámina ampliada por jugador</strong> después del índice de retratos.</span>
            </label>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'rgba(255,255,255,0.38)', marginBottom: 12, borderTop: '1px solid rgba(255,255,255,0.07)', paddingTop: 10 }}>
              <span>Extensión estimada</span>
              <strong style={{ color: GOLD, fontWeight: 600 }}>{selectedIds.length ? `${estimatedPages} pág.` : '—'}</strong>
            </div>

            <button type="button" className="btn-gold" onClick={handleGenerate} disabled={generating || !!exportingId || !selectedIds.length}
              style={{ width: '100%', padding: '12px 14px', fontSize: 16, opacity: (generating || !!exportingId || !selectedIds.length) ? .5 : 1, cursor: (generating || !!exportingId || !selectedIds.length) ? 'not-allowed' : 'pointer' }}>
              {generating ? 'GENERANDO PORTAFOLIO...' : 'GENERAR PORTAFOLIO PDF'}
            </button>
            {selectedIds.length > 0 && !generating && !exportingId && (
              <button type="button" onClick={() => { setSelectedIds([]); setMsg('') }}
                style={{ width: '100%', background: 'none', border: 'none', color: 'rgba(255,255,255,0.35)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit', padding: '9px 0 0' }}>
                Vaciar selección
              </button>
            )}

            {msg && (
              <div role="status" aria-live="polite" style={{ marginTop: 13, padding: '9px 10px', borderRadius: 5, fontSize: 11.5, lineHeight: 1.55,
                color: msg.startsWith('✓') ? '#86efac' : msg.startsWith('No se pudo') || msg.startsWith('Selecciona') ? '#fca5a5' : GOLD,
                background: msg.startsWith('✓') ? 'rgba(74,222,128,0.07)' : 'rgba(201,168,76,0.07)',
                border: `1px solid ${msg.startsWith('✓') ? 'rgba(74,222,128,0.2)' : 'rgba(201,168,76,0.2)'}` }}>
                {msg}
              </div>
            )}

            <div style={{ marginTop: 14, fontSize: 10.5, color: 'rgba(255,255,255,0.3)', lineHeight: 1.65 }}>
              La ficha usa los datos deportivos cargados en la plataforma: foto, posición, club, trayectoria, estadísticas y galería. No incluye RUT, sueldos, comisiones ni contacto personal.
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
