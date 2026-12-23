import { useState, useEffect, createContext, useContext } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { supabase } from './lib/supabase'
import Navbar from './components/Navbar'
import Landing from './pages/Landing'
import LandingAdmin from './pages/LandingAdmin'
import PlayerDetail from './pages/PlayerDetail'
import Login from './pages/Login'
import ActualizarPassword from './pages/ActualizarPassword'
import Dashboard from './pages/Dashboard'
import PlayersAdmin from './pages/PlayersAdmin'
import Finanzas from './pages/Finanzas'
import Noticias from './pages/Noticias'
import Documentos from './pages/Documentos'
import RRSS from './pages/RRSS'
import Usuarios from './pages/Usuarios'
import Scouting from './pages/Scouting'
import Portafolio from './pages/Portafolio'
import ImportarEstadisticas from './pages/ImportarEstadisticas'
import { normalizeRole, ROUTE_ROLES } from './lib/access'

export const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

function ProtectedRoute({ children, allowedRoles }) {
  const { session, userRole, roleReady } = useAuth()
  if (!session) return <Navigate to="/login" replace />
  if (!roleReady) {
    return (
      <div style={{ textAlign:'center', padding:60, color:'#C9A84C', fontFamily:'Bebas Neue', letterSpacing:3, fontSize:18 }}>
        VERIFICANDO PERMISOS...
      </div>
    )
  }
  if (allowedRoles && !allowedRoles.includes(userRole)) {
    return (
      <div style={{ textAlign:'center', padding:60, color:'#f87171', fontFamily:'Bebas Neue', letterSpacing:2, fontSize:18 }}>
        ACCESO RESTRINGIDO — SIN PERMISOS PARA ESTA SECCIÓN
      </div>
    )
  }
  return children
}

export default function App() {
  const [session, setSession] = useState(null)
  const [userRole, setUserRole] = useState(null)
  const [roleReady, setRoleReady] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    let currentUserId
    let latestRequest = 0

    // Sin fila en user_roles (o con un rol desconocido) no se asigna ningún
    // rol por defecto. La ausencia de rol debe cerrar el acceso, no abrirlo.
    const applySession = (nextSession) => {
      if (!active) return
      setSession(nextSession)
      const nextUserId = nextSession?.user?.id ?? null
      if (nextUserId === currentUserId) return
      currentUserId = nextUserId
      const requestId = ++latestRequest

      if (!nextUserId) {
        setUserRole(null)
        setRoleReady(true)
        return
      }

      setRoleReady(false)
      supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', nextUserId)
        .maybeSingle()
        .then(({ data, error }) => {
          if (!active || requestId !== latestRequest) return
          if (error) {
            console.error('No se pudo verificar el rol del usuario:', error.message)
            setUserRole(null)
          } else {
            setUserRole(normalizeRole(data?.role))
          }
          setRoleReady(true)
        })
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      applySession(nextSession)
    })

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      applySession(data.session)
      setLoading(false)
    })

    return () => {
      active = false
      latestRequest += 1
      subscription.unsubscribe()
    }
  }, [])

  if (loading) return (
    <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100vh', fontFamily:'Bebas Neue', color:'#C9A84C', fontSize:20, letterSpacing:3 }}>
      CARGANDO...
    </div>
  )

  return (
    <AuthContext.Provider value={{ session, userRole, roleReady }}>
      <Navbar />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/jugador/:id" element={<PlayerDetail />} />
        <Route path="/login" element={session ? <Navigate to="/dashboard" /> : <Login />} />
        <Route path="/actualizar-password" element={<ActualizarPassword />} />
        <Route path="/dashboard" element={<ProtectedRoute allowedRoles={ROUTE_ROLES.dashboard}><Dashboard /></ProtectedRoute>} />
        <Route path="/admin/home" element={<ProtectedRoute allowedRoles={ROUTE_ROLES.home}><LandingAdmin /></ProtectedRoute>} />
        <Route path="/finanzas" element={<ProtectedRoute allowedRoles={ROUTE_ROLES.finanzas}><Finanzas /></ProtectedRoute>} />
        <Route path="/admin/jugadores" element={<ProtectedRoute allowedRoles={ROUTE_ROLES.jugadores}><PlayersAdmin /></ProtectedRoute>} />
        <Route path="/admin/importar-estadisticas" element={<ProtectedRoute allowedRoles={ROUTE_ROLES.importar}><ImportarEstadisticas /></ProtectedRoute>} />
        <Route path="/admin/portafolio" element={<ProtectedRoute allowedRoles={ROUTE_ROLES.portafolio}><Portafolio /></ProtectedRoute>} />
        <Route path="/admin/noticias" element={<ProtectedRoute allowedRoles={ROUTE_ROLES.noticias}><Noticias /></ProtectedRoute>} />
        <Route path="/admin/documentos/:playerId" element={<ProtectedRoute allowedRoles={ROUTE_ROLES.documentos}><Documentos /></ProtectedRoute>} />
        <Route path="/admin/rrss" element={<ProtectedRoute allowedRoles={ROUTE_ROLES.rrss}><RRSS /></ProtectedRoute>} />
        <Route path="/admin/usuarios" element={<ProtectedRoute allowedRoles={ROUTE_ROLES.usuarios}><Usuarios /></ProtectedRoute>} />
        <Route path="/admin/scouting" element={<ProtectedRoute allowedRoles={ROUTE_ROLES.scouting}><Scouting /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthContext.Provider>
  )
}
