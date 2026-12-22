import { Fragment, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import {
  DEFAULT_LANDING_FEATURED_PLAYER_IDS,
  DEFAULT_LANDING_FLOATING_PLAYER_ID,
  DEFAULT_LANDING_HERO_PLAYER_ID,
} from '../lib/landingLayout'
import './Landing.css'

const TEAM = [
  {
    name: 'Aldo Maldonado',
    role: 'Fundador · Agente FIFA',
    license: 'Licencia FIFA 202406-7288',
    bio: 'Agente FIFA certificado con amplia trayectoria en representación de futbolistas. Fundó Nueva Fútbol Chile SpA en 2023 con el objetivo de profesionalizar la representación del talento joven chileno.',
    initials: 'AM',
    color: '#1B2B5E',
    photo: 'https://qgjdphqmwgrkwfbxbyhc.supabase.co/storage/v1/object/public/player-media/equipo_aldo.jpg',
  },
  {
    name: 'Marcos González',
    role: 'Socio · Scout',
    license: 'Scouting & Desarrollo',
    bio: 'Especialista en detección y desarrollo de talento. Responsable de identificar promesas del fútbol masculino y femenino en todo Chile, construyendo el pipeline de jugadores de la agencia.',
    initials: 'MG',
    color: '#243580',
    photo: 'https://qgjdphqmwgrkwfbxbyhc.supabase.co/storage/v1/object/public/player-media/equipo_marcos.jpg',
  },
  {
    name: 'Jorge Rueger',
    role: 'Asesor',
    license: 'Gestión & Estrategia',
    bio: 'Asesor estratégico de la agencia. Apoya la gestión operacional, el desarrollo tecnológico y la planificación de largo plazo para consolidar a Nueva Fútbol Chile como referente regional.',
    initials: 'JR',
    color: '#7a6025',
    photo: 'https://qgjdphqmwgrkwfbxbyhc.supabase.co/storage/v1/object/public/player-media/equipo_jorge.jpg',
  },
]

const POSITION_FILTERS = ['Todos', 'Portero', 'Defensa', 'Mediocampista', 'Delantero']

const NEWS_TYPES = {
  noticia: { label: 'Noticia', color: '#60a5fa' },
  cumpleanos: { label: 'Cumpleaños', color: '#f59e0b' },
  contrato: { label: 'Contrato firmado', color: '#C9A84C' },
  gol: { label: 'Primer gol', color: '#4ade80' },
  premio: { label: 'Premio / Distinción', color: '#C9A84C' },
  hito: { label: 'Hito destacado', color: '#a78bfa' },
}

const TICKER_ITEMS = [
  { text: 'TALENTO CHILENO' },
  { text: '→', arrow: true },
  { text: 'PROYECCIÓN INTERNACIONAL', strong: true },
  { text: '→', arrow: true },
  { text: 'EL FUTURO SE REPRESENTA HOY' },
  { text: '→', arrow: true },
  { text: 'REPRESENTACIÓN' },
  { text: '→', arrow: true },
  { text: 'DESARROLLO' },
  { text: '→', arrow: true },
]

function initials(name) {
  if (!name) return '?'
  const words = name.trim().split(/\s+/)
  return (words[0][0] + (words[1] ? words[1][0] : '')).toUpperCase()
}

function clubDisplay(player) {
  if (!player.club_name && !player.loan_club_name) return null
  if (player.loan_club_name) {
    const tipo = player.loan_tipo?.toLowerCase() || 'préstamo'
    return {
      principal: player.loan_club_name,
      secundario: `${tipo} de ${player.loan_club_origen || player.club_name}`,
    }
  }
  return { principal: player.club_name, secundario: null }
}

function normalizePosition(position) {
  if (!position) return ''
  const clean = position.trim()
  return clean === 'Volante' ? 'Mediocampista' : clean
}

function formatCount(value) {
  return String(Math.max(0, value)).padStart(2, '0')
}

function shortName(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (words.length <= 2) return words.join(' ')
  if (words.length === 3) return `${words[0]} ${words[2]}`
  return `${words[0]} ${words[words.length - 2]}`
}

function fmtDate(value) {
  if (!value) return ''
  const date = new Date(String(value).includes('T') ? value : `${value}T12:00:00`)
  return date.toLocaleDateString('es-CL', { day: '2-digit', month: 'short', year: 'numeric' })
}

function newsType(tipo) {
  return NEWS_TYPES[tipo] || NEWS_TYPES.noticia
}

function sortForLanding(list, featuredIds) {
  const rank = (id) => {
    const index = featuredIds.indexOf(id)
    return index === -1 ? featuredIds.length : index
  }
  return [...list].sort((a, b) => {
    const byFeature = rank(a.id) - rank(b.id)
    return byFeature || (a.name || '').localeCompare(b.name || '', 'es')
  })
}

function TickerGroup() {
  return (
    <div className="nfc-ticker-group">
      {TICKER_ITEMS.map((item, index) => (
        <Fragment key={`${item.text}-${index}`}>
          <span className={item.strong ? 'is-strong' : ''}>{item.text}</span>
          <i aria-hidden="true" />
        </Fragment>
      ))}
    </div>
  )
}

export default function Landing() {
  const [players, setPlayers] = useState([])
  const [noticias, setNoticias] = useState([])
  const [landingSettings, setLandingSettings] = useState(null)
  const [filter, setFilter] = useState('Todos')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [contactForm, setContactForm] = useState({ nombre: '', email: '', mensaje: '' })
  const [contactMsg, setContactMsg] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    Promise.all([
      // players_public_landing: vista pública curada, sin RUT ni datos internos.
      supabase.from('players_public_landing')
        .select('id,name,foto_url,position,club_name,club_contract_active,loan_club_name,loan_tipo,loan_club_origen')
        .order('name'),
      supabase.from('noticias')
        .select('*,players(name,foto_url)')
        .eq('visible', true)
        .order('fecha', { ascending: false })
        .limit(6),
      // Configuración editable desde /admin/home. Si la migración aún no está
      // aplicada, se usa la selección por defecto sin romper la landing.
      supabase.from('landing_settings')
        .select('hero_player_id,floating_player_id,featured_player_ids')
        .eq('id', 1)
        .maybeSingle(),
    ]).then(([playersResult, newsResult, settingsResult]) => {
      if (!active) return
      if (playersResult.error) {
        console.error('No se pudo cargar el plantel público:', playersResult.error.message)
        setPlayers([])
        setLoadError('No pudimos cargar el plantel en este momento.')
      } else {
        setPlayers(playersResult.data || [])
      }
      if (newsResult.error) {
        console.error('No se pudieron cargar las noticias públicas:', newsResult.error.message)
      } else {
        setNoticias(newsResult.data || [])
      }
      setLandingSettings(settingsResult.error ? null : (settingsResult.data || null))
      setLoading(false)
    }).catch((error) => {
      if (!active) return
      console.error('Error de red al cargar la landing:', error.message)
      setPlayers([])
      setLoadError('No pudimos cargar el plantel en este momento.')
      setLoading(false)
    })
    return () => { active = false }
  }, [reloadKey])

  // Permite enlaces profundos tipo /#plantel después de que cargan los datos.
  useEffect(() => {
    if (loading) return
    const target = window.location.hash.slice(1)
    if (!target) return
    const timer = setTimeout(() => {
      document.getElementById(target)?.scrollIntoView({ block: 'start' })
    }, 80)
    return () => clearTimeout(timer)
  }, [loading, reloadKey])

  const yearsOfExperience = Math.max(1, new Date().getFullYear() - 2023)
  const activeContracts = players.filter(player => player.club_contract_active === true).length
  const statsReady = !loading && !loadError
  const featuredIds = landingSettings
    ? (landingSettings.featured_player_ids || [])
    : DEFAULT_LANDING_FEATURED_PLAYER_IDS
  const heroId = landingSettings?.hero_player_id || DEFAULT_LANDING_HERO_PLAYER_ID
  const floatingId = landingSettings?.floating_player_id || DEFAULT_LANDING_FLOATING_PLAYER_ID
  const sortedPlayers = sortForLanding(players, featuredIds)
  const filteredPlayers = filter === 'Todos'
    ? sortedPlayers
    : sortedPlayers.filter(player => normalizePosition(player.position) === filter)
  const heroPlayer = sortedPlayers.find(player => player.id === heroId && player.foto_url)
    || sortedPlayers.find(player => player.foto_url)
    || null
  const floatingPlayer = sortedPlayers.find(player => player.id === floatingId && player.foto_url && player.id !== heroPlayer?.id)
    || sortedPlayers.find(player => player.foto_url && player.id !== heroPlayer?.id)
    || null
  const currentClubs = [...new Set(
    players
      .map(player => player.loan_club_name || player.club_name)
      .filter(Boolean)
  )].sort((a, b) => a.localeCompare(b, 'es'))

  const scrollToId = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handleContact = (event) => {
    event.preventDefault()
    const subject = encodeURIComponent(`Contacto web — ${contactForm.nombre.trim()}`)
    const body = encodeURIComponent(
      `Nombre: ${contactForm.nombre.trim()}\nCorreo: ${contactForm.email.trim()}\n\n${contactForm.mensaje.trim()}`
    )
    // No hay buzón conectado: abrimos el cliente de correo del visitante en
    // vez de simular un envío que nunca ocurrió.
    setContactMsg('Abrimos tu cliente de correo con el mensaje. Si no se abre, escríbenos directo al correo de abajo.')
    window.location.href = `mailto:aldo.maldonado@nuevafutbolspa.com?subject=${subject}&body=${body}`
  }

  const featuredNews = noticias[0] || null
  const sideNews = noticias.slice(1, 5)
  const featuredNewsType = featuredNews ? newsType(featuredNews.tipo) : NEWS_TYPES.noticia

  return (
    <div className="nfc-landing">
      <section className="nfc-hero" aria-labelledby="nfc-hero-title">
        <div className={`nfc-hero-photo${heroPlayer?.foto_url ? '' : ' is-empty'}`}>
          {heroPlayer?.foto_url && (
            <img
              src={heroPlayer.foto_url}
              alt={heroPlayer.name}
              onError={(event) => { event.currentTarget.style.display = 'none' }}
            />
          )}
        </div>
        <div className="nfc-wrap nfc-hero-inner">
          <div className="nfc-hero-copy">
            <div className="nfc-hero-tag"><span className="nfc-tag-box">NFC</span><span>AGENCIA DE REPRESENTACIÓN · CHILE</span></div>
            <h1 id="nfc-hero-title" className="nfc-hero-title">
              <span>NUEVA</span>
              <span className="is-gold">FÚTBOL</span>
              <span className="is-outline">CHILE</span>
            </h1>
            <div className="nfc-hero-subline">
              <i aria-hidden="true" /><span>Representación</span>
              <i aria-hidden="true" /><span>Desarrollo</span>
              <i aria-hidden="true" /><span>Proyección internacional</span>
            </div>
            <p className="nfc-hero-lede">
              Representamos y desarrollamos carreras de futbolistas en Chile y el mundo. Talento, estrategia y acompañamiento profesional.
            </p>
            <div className="nfc-hero-actions">
              <a className="nfc-btn nfc-btn-gold" href="#plantel" onClick={(event) => { event.preventDefault(); scrollToId('plantel') }}>
                VER JUGADORES <span className="arr">↗</span>
              </a>
              <a className="nfc-btn nfc-btn-line" href="#contacto" onClick={(event) => { event.preventDefault(); scrollToId('contacto') }}>
                HABLEMOS
              </a>
            </div>
          </div>

          <div className="nfc-scoreboard" aria-label="Cifras de la agencia">
            <div className="nfc-score"><strong className="is-gold">{statsReady ? formatCount(players.length) : '—'}</strong><span>Jugadores representados</span></div>
            <div className="nfc-score"><strong>{statsReady ? formatCount(activeContracts) : '—'}</strong><span>Con contrato activo</span></div>
            <div className="nfc-score"><strong>{formatCount(yearsOfExperience)}</strong><span>Años de trayectoria</span></div>
          </div>

          {floatingPlayer && (
            <Link
              className="nfc-floating"
              to={`/jugador/${floatingPlayer.id}`}
              aria-label={`Ver perfil de ${floatingPlayer.name}`}
            >
              <img
                src={floatingPlayer.foto_url}
                alt=""
                onError={(event) => { event.currentTarget.style.display = 'none' }}
              />
              <span className="nfc-floating-name">{shortName(floatingPlayer.name)}</span>
            </Link>
          )}
          <span className="nfc-hero-vertical" aria-hidden="true">Temporada 2026 · Talento chileno</span>
        </div>
      </section>

      <div className="nfc-gold-band" aria-hidden="true">
        <div className="nfc-ticker-track">
          <TickerGroup />
          <TickerGroup />
        </div>
      </div>

      <section id="plantel" className="nfc-roster" aria-labelledby="nfc-roster-title">
        <div className="nfc-wrap">
          <div className="nfc-section-head">
            <div>
              <div className="nfc-kicker">Nuestros representados</div>
              <h2 id="nfc-roster-title" className="nfc-h2">EL PLANTEL</h2>
            </div>
            <div className="nfc-section-side">
              <strong>{statsReady ? `${players.length} JUGADORES · ${activeContracts} CON CONTRATO ACTIVO` : 'CARGANDO EL PLANTEL'}</strong>
              {statsReady && 'Actualizado con los datos públicos del plantel'}
            </div>
          </div>

          <div className="nfc-filters" role="group" aria-label="Filtrar jugadores por posición">
            {POSITION_FILTERS.map(position => (
              <button
                key={position}
                type="button"
                className={`nfc-filter${filter === position ? ' is-active' : ''}`}
                aria-pressed={filter === position}
                onClick={() => setFilter(position)}
              >
                {position}
              </button>
            ))}
          </div>

          {loadError ? (
            <div className="nfc-state">
              {loadError}
              <br />
              <button type="button" className="nfc-btn nfc-btn-gold" onClick={() => setReloadKey(key => key + 1)}>
                REINTENTAR
              </button>
            </div>
          ) : loading ? (
            <div className="nfc-state nfc-state-loading">CARGANDO EL PLANTEL...</div>
          ) : filteredPlayers.length === 0 ? (
            <div className="nfc-state">No hay jugadores en esta categoría por ahora.</div>
          ) : (
            <div className="nfc-player-grid">
              {filteredPlayers.map(player => {
                const club = clubDisplay(player)
                const loanLabel = player.loan_tipo || (player.loan_club_name ? 'Préstamo' : null)
                const statusLabel = loanLabel || (player.club_contract_active ? 'Contrato activo' : 'Sin contrato activo')
                const statusClass = loanLabel ? 'is-loan' : player.club_contract_active ? '' : 'is-off'
                const playerIndex = sortedPlayers.findIndex(item => item.id === player.id) + 1
                return (
                  <Link
                    key={player.id}
                    className="nfc-player-card"
                    to={`/jugador/${player.id}`}
                    aria-label={`Ver perfil de ${player.name}`}
                  >
                    <div className="nfc-player-photo">
                      <div className="nfc-player-fallback" aria-hidden="true">{initials(player.name)}</div>
                      {player.foto_url && (
                        <img
                          src={player.foto_url}
                          alt=""
                          loading="lazy"
                          onError={(event) => { event.currentTarget.style.display = 'none' }}
                        />
                      )}
                    </div>
                    <span className={`nfc-player-badge${statusClass ? ` ${statusClass}` : ''}`}>{statusLabel}</span>
                    <span className="nfc-player-no">{formatCount(playerIndex)}</span>
                    <div className="nfc-player-info">
                      <div className="nfc-player-pos">{player.position || 'Jugador'}</div>
                      <h3 className="nfc-player-name">{player.name}</h3>
                      <p className="nfc-player-club">{club?.principal || 'Sin club informado'}</p>
                      {club?.secundario && <span className="nfc-player-loan">{club.secundario}</span>}
                      <div className="nfc-player-more">Ver perfil <b>↗</b></div>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      </section>

      {currentClubs.length > 0 && (
        <section className="nfc-clubs" aria-label="Dónde juegan hoy los jugadores representados">
          <div className="nfc-wrap nfc-clubs-inner">
            <div className="nfc-clubs-label">DÓNDE JUEGAN HOY</div>
            <div className="nfc-club-list">
              {currentClubs.map(club => <span key={club} className="nfc-club-chip">{club}</span>)}
            </div>
          </div>
        </section>
      )}

      <section id="nosotros" className="nfc-team" aria-labelledby="nfc-team-title">
        <div className="nfc-wrap">
          <div className="nfc-team-head">
            <div>
              <div className="nfc-kicker">Quiénes somos</div>
              <h2 id="nfc-team-title" className="nfc-h2">EL EQUIPO</h2>
            </div>
            <p className="nfc-team-intro">
              Fundada en 2023, Nueva Fútbol Chile SpA nació con la misión de representar el talento joven chileno con estándares profesionales. Hoy acompañamos a futbolistas en distintas categorías del fútbol chileno.
            </p>
          </div>
          <div className="nfc-team-grid">
            {TEAM.map(member => (
              <article key={member.name} className="nfc-team-card">
                <div className="nfc-team-photo">
                  <div className="nfc-team-fallback" aria-hidden="true" style={{ background: member.color }}>{member.initials}</div>
                  {member.photo && (
                    <img
                      src={member.photo}
                      alt={member.name}
                      loading="lazy"
                      onError={(event) => { event.currentTarget.style.display = 'none' }}
                    />
                  )}
                </div>
                <div className="nfc-team-info">
                  <h3 className="nfc-team-name">{member.name}</h3>
                  <div className="nfc-team-role">{member.role}</div>
                  <div className="nfc-team-license">{member.license}</div>
                  <p className="nfc-team-bio">{member.bio}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="noticias" className="nfc-news" aria-labelledby="nfc-news-title">
        <div className="nfc-wrap">
          <div className="nfc-section-head">
            <div>
              <div className="nfc-kicker">Últimas novedades</div>
              <h2 id="nfc-news-title" className="nfc-h2">NOTICIAS & HITOS</h2>
            </div>
            <div className="nfc-section-side">Historias que se juegan<br />fuera de la cancha</div>
          </div>

          {!featuredNews ? (
            <div className="nfc-news-empty">Pronto publicaremos novedades del equipo y sus jugadores.</div>
          ) : (
            <div className={`nfc-news-layout${sideNews.length === 0 ? ' is-single' : ''}`}>
              <article className="nfc-news-feature">
                <div className="nfc-news-feature-media">
                  {featuredNews.imagen_url && (
                    <img src={featuredNews.imagen_url} alt={featuredNews.titulo} loading="lazy" />
                  )}
                </div>
                <div className="nfc-news-feature-body">
                  <div className="nfc-news-meta">
                    <span className="nfc-news-badge" style={{ color: featuredNewsType.color, borderColor: `${featuredNewsType.color}88`, backgroundColor: `${featuredNewsType.color}1a` }}>
                      {featuredNewsType.label}
                    </span>
                    <span className="nfc-news-date">{fmtDate(featuredNews.fecha)}</span>
                  </div>
                  <h3 className="nfc-news-title">{featuredNews.titulo}</h3>
                  {featuredNews.contenido && <p className="nfc-news-excerpt">{featuredNews.contenido}</p>}
                </div>
              </article>
              {sideNews.length > 0 && (
                <div className="nfc-news-side">
                  {sideNews.map(item => {
                    const type = newsType(item.tipo)
                    return (
                      <article key={item.id} className="nfc-news-item">
                        <div className="nfc-news-item-media">
                          {item.imagen_url && <img src={item.imagen_url} alt="" loading="lazy" />}
                        </div>
                        <div className="nfc-news-item-body">
                          <div className="nfc-news-meta">
                            <span className="nfc-news-badge" style={{ color: type.color, borderColor: `${type.color}88`, backgroundColor: `${type.color}1a` }}>
                              {type.label}
                            </span>
                          </div>
                          <h3 className="nfc-news-item-title">{item.titulo}</h3>
                          <div className="nfc-news-date" style={{ marginTop: 8 }}>{fmtDate(item.fecha)}</div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <section id="contacto" className="nfc-contact" aria-labelledby="nfc-contact-title">
        <div className="nfc-wrap nfc-contact-grid">
          <div className="nfc-contact-copy">
            <div className="nfc-kicker">¿Eres jugador o representante?</div>
            <h2 id="nfc-contact-title" className="nfc-h2">ESCRÍBENOS.</h2>
            <p>Cuéntanos dónde estás y qué buscas. El siguiente capítulo también se juega en equipo.</p>
            <div className="nfc-contact-details">
              <div className="nfc-contact-detail"><b>Dirección</b> Avda. Larraín 5682, Piso 13, La Reina, Santiago.</div>
              <div className="nfc-contact-detail"><b>Correo</b> aldo.maldonado@nuevafutbolspa.com</div>
              <div className="nfc-contact-detail"><b>Licencia FIFA</b> 202406-7288</div>
            </div>
          </div>
          <form className="nfc-contact-form" onSubmit={handleContact} aria-label="Formulario de contacto">
            <div className="nfc-form-title">CUÉNTANOS DE TI</div>
            <div className="nfc-form-row">
              <div className="nfc-field">
                <label htmlFor="nfc-contact-nombre">NOMBRE</label>
                <input
                  id="nfc-contact-nombre"
                  required
                  type="text"
                  placeholder="Tu nombre completo"
                  value={contactForm.nombre}
                  onChange={(event) => setContactForm(form => ({ ...form, nombre: event.target.value }))}
                />
              </div>
              <div className="nfc-field">
                <label htmlFor="nfc-contact-email">EMAIL</label>
                <input
                  id="nfc-contact-email"
                  required
                  type="email"
                  placeholder="tu@email.com"
                  value={contactForm.email}
                  onChange={(event) => setContactForm(form => ({ ...form, email: event.target.value }))}
                />
              </div>
            </div>
            <div className="nfc-field">
              <label htmlFor="nfc-contact-mensaje">MENSAJE</label>
              <textarea
                id="nfc-contact-mensaje"
                required
                placeholder="Cuéntanos sobre ti — posición, edad, club actual..."
                value={contactForm.mensaje}
                onChange={(event) => setContactForm(form => ({ ...form, mensaje: event.target.value }))}
              />
            </div>
            <button type="submit" className="nfc-form-submit">ENVIAR MENSAJE</button>
            {contactMsg && <div className="nfc-form-msg" role="status">{contactMsg}</div>}
            <div className="nfc-form-note">El botón abre tu cliente de correo; este formulario no guarda ni envía datos por sí solo.</div>
          </form>
        </div>
      </section>

      <section className="nfc-closing" aria-labelledby="nfc-closing-title">
        <div className="nfc-wrap nfc-closing-inner">
          <div>
            <div className="nfc-closing-kicker">¿Eres jugador o representante?</div>
            <h2 id="nfc-closing-title">CONVERSEMOS.</h2>
            <p>El siguiente capítulo también se juega en equipo.</p>
          </div>
          <a className="nfc-closing-cta" href="mailto:aldo.maldonado@nuevafutbolspa.com" aria-label="Escribir a Nueva Fútbol Chile">
            <span>Escríbenos</span><b aria-hidden="true">↗</b>
          </a>
        </div>
      </section>

      <footer className="nfc-footer">
        <div className="nfc-wrap nfc-footer-inner">
          <div className="nfc-footer-brand">
            <img src="/logo-nfc-light.png" alt="Nueva Fútbol Chile" />
            <p>Agente FIFA Licencia 202406-7288<br />Avda. Larraín 5682 · La Reina · Santiago</p>
          </div>
          <p>Nueva Fútbol Chile SpA · Todos los derechos reservados</p>
        </div>
      </footer>
    </div>
  )
}
