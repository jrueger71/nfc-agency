import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../App'
import { canAccess } from '../lib/access'
import './Navbar.css'

const LOGO_URL = '/logo-nfc-light.png'
const LANDING_LINKS = [
  { id: 'plantel', label: 'Plantel' },
  { id: 'nosotros', label: 'La agencia' },
  { id: 'noticias', label: 'Noticias' },
]

export default function Navbar() {
  const navigate = useNavigate()
  const location = useLocation()
  const { session, userRole, roleReady } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)

  const logout = async () => { await supabase.auth.signOut(); navigate('/'); setMenuOpen(false) }
  const is = (path) => location.pathname === path || location.pathname.startsWith(path + '/')

  const navItems = [
    { label: 'Jugadores',    path: '/',                show: true },
    { label: 'Dashboard',   path: '/dashboard',       show: !!session && roleReady && canAccess(userRole, 'dashboard') },
    { label: 'Home',        path: '/admin/home',     show: !!session && roleReady && canAccess(userRole, 'home') },
    { label: 'Finanzas',    path: '/finanzas',        show: !!session && roleReady && canAccess(userRole, 'finanzas') },
    { label: 'Plantel Admin', path: '/admin/jugadores', show: !!session && roleReady && canAccess(userRole, 'jugadores') },
    { label: 'Importar',     path: '/admin/importar-estadisticas', show: !!session && roleReady && canAccess(userRole, 'importar') },
    { label: 'Portafolio',   path: '/admin/portafolio', show: !!session && roleReady && canAccess(userRole, 'portafolio') },
    { label: 'Scouting',    path: '/admin/scouting',  show: !!session && roleReady && canAccess(userRole, 'scouting') },
    { label: 'Noticias',    path: '/admin/noticias',  show: !!session && roleReady && canAccess(userRole, 'noticias') },
    { label: 'RRSS',        path: '/admin/rrss',      show: !!session && roleReady && canAccess(userRole, 'rrss') },
    { label: 'Usuarios',    path: '/admin/usuarios',  show: !!session && roleReady && canAccess(userRole, 'usuarios') },
  ]

  const go = (path) => { navigate(path); setMenuOpen(false) }
  const isLanding = location.pathname === '/'
  const scrollToLanding = (id) => {
    setMenuOpen(false)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  if (isLanding) {
    return (
      <>
        <nav className="nfc-landing-nav" aria-label="Navegación principal">
          <div className="nfc-landing-nav-wrap">
            <button
              type="button"
              className="nfc-landing-brand"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              aria-label="Nueva Fútbol Chile, ir al inicio"
            >
              <img src={LOGO_URL} alt="Nueva Fútbol Chile" />
            </button>
            <div className="nfc-landing-links">
              {LANDING_LINKS.map(item => (
                <button key={item.id} type="button" onClick={() => scrollToLanding(item.id)}>
                  {item.label}
                </button>
              ))}
            </div>
            <div className="nfc-landing-actions">
              {session ? (
                <>
                  <button type="button" className="nfc-landing-private" onClick={() => go('/dashboard')}>Ir al panel</button>
                  <button type="button" className="nfc-landing-private" onClick={logout}>Salir</button>
                </>
              ) : (
                <button type="button" className="nfc-landing-private" onClick={() => go('/login')}>Área privada</button>
              )}
              <button type="button" className="nfc-landing-contact" onClick={() => scrollToLanding('contacto')}>Contacto</button>
              <button
                type="button"
                className="nfc-landing-burger"
                onClick={() => setMenuOpen(open => !open)}
                aria-expanded={menuOpen}
                aria-controls="nfc-landing-mobile-menu"
                aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
              >
                {menuOpen ? '✕' : '☰'}
              </button>
            </div>
          </div>
        </nav>
        {menuOpen && (
          <div id="nfc-landing-mobile-menu" className="nfc-landing-mobile-menu">
            {LANDING_LINKS.map(item => (
              <button key={item.id} type="button" onClick={() => scrollToLanding(item.id)}>{item.label}</button>
            ))}
            {session ? (
              <>
                <button type="button" onClick={() => go('/dashboard')}>Ir al panel</button>
                <button type="button" onClick={logout}>Salir</button>
              </>
            ) : (
              <button type="button" onClick={() => go('/login')}>Área privada</button>
            )}
            <button type="button" onClick={() => scrollToLanding('contacto')}>Contacto</button>
          </div>
        )}
      </>
    )
  }

  return (
    <>
      <nav style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'0 20px', height:56, background:'#0f1a3a', borderBottom:'1px solid rgba(201,168,76,0.3)', position:'sticky', top:0, zIndex:100 }}>
        <div style={{ cursor:'pointer', display:'flex', alignItems:'center', gap:10 }} onClick={() => go('/')}>
          <img
            src={LOGO_URL}
            alt="Nueva Fútbol Chile"
            style={{ height:42, width:'auto', objectFit:'contain' }}
          />
        </div>
        <div style={{ display:'flex', gap:6, alignItems:'center' }} className="desktop-nav">
          {navItems.filter(i => i.show).map(item => (
            <button key={item.path} onClick={() => go(item.path)} style={{
              padding:'7px 14px', fontSize:12, fontWeight:600, letterSpacing:.5,
              borderRadius:4, cursor:'pointer', fontFamily:'inherit', transition:'all .15s',
              background: is(item.path) ? '#C9A84C' : 'transparent',
              color: is(item.path) ? '#0f1a3a' : 'rgba(255,255,255,0.6)',
              border: is(item.path) ? '1px solid #C9A84C' : '1px solid rgba(201,168,76,0.25)',
            }}>{item.label}</button>
          ))}
          {session ? (
            <button onClick={logout} style={{ padding:'7px 14px', fontSize:12, fontWeight:600, borderRadius:4, cursor:'pointer', fontFamily:'inherit', background:'transparent', color:'rgba(255,255,255,0.4)', border:'1px solid rgba(255,255,255,0.1)' }}>Salir</button>
          ) : (
            <button onClick={() => go('/login')} style={{ padding:'7px 14px', fontSize:12, fontWeight:600, letterSpacing:.5, borderRadius:4, cursor:'pointer', fontFamily:'inherit', background:'transparent', color:'rgba(255,255,255,0.6)', border:'1px solid rgba(201,168,76,0.3)' }}>Admin 🔒</button>
          )}
        </div>
        <button onClick={() => setMenuOpen(!menuOpen)} style={{ display:'none', background:'none', border:'none', cursor:'pointer', padding:8, color:'#C9A84C', fontSize:22, lineHeight:1 }} className="hamburger">
          {menuOpen ? '✕' : '☰'}
        </button>
      </nav>
      {menuOpen && (
        <div style={{ position:'fixed', top:56, left:0, right:0, zIndex:99, background:'#0a1530', borderBottom:'1px solid rgba(201,168,76,0.2)', padding:'8px 0', boxShadow:'0 8px 24px rgba(0,0,0,0.4)' }}>
          {navItems.filter(i => i.show).map(item => (
            <button key={item.path} onClick={() => go(item.path)} style={{ display:'block', width:'100%', textAlign:'left', padding:'14px 20px', fontSize:15, fontWeight:600, background:is(item.path)?'rgba(201,168,76,0.1)':'transparent', color:is(item.path)?'#C9A84C':'rgba(255,255,255,0.7)', border:'none', borderBottom:'1px solid rgba(255,255,255,0.04)', cursor:'pointer', fontFamily:'inherit' }}>{item.label}</button>
          ))}
          {session ? (
            <button onClick={logout} style={{ display:'block', width:'100%', textAlign:'left', padding:'14px 20px', fontSize:15, fontWeight:600, background:'transparent', color:'rgba(255,255,255,0.4)', border:'none', cursor:'pointer', fontFamily:'inherit' }}>Salir</button>
          ) : (
            <button onClick={() => go('/login')} style={{ display:'block', width:'100%', textAlign:'left', padding:'14px 20px', fontSize:15, fontWeight:600, background:'transparent', color:'#C9A84C', border:'none', cursor:'pointer', fontFamily:'inherit' }}>Admin 🔒</button>
          )}
        </div>
      )}
      <style>{`@media(max-width:640px){.desktop-nav{display:none!important}.hamburger{display:block!important}}`}</style>
    </>
  )
}
