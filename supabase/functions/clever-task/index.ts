// Alta de usuarios internos de NFC.
// Reemplaza la versión anterior de clever-task: ahora exige un JWT de usuario
// real con rol admin en user_roles ANTES de usar la service role key.
//
// Deploy: supabase functions deploy clever-task --project-ref qgjdphqmwgrkwfbxbyhc
// Secrets opcionales: ALLOWED_APP_ORIGINS (lista separada por comas).

import { createClient } from 'npm:@supabase/supabase-js@2'

const ALLOWED_ROLES = new Set(['admin', 'agente', 'socio', 'digitador', 'visor'])
const DEFAULT_ALLOWED_ORIGINS = [
  'https://nfc-agency.vercel.app',
  'https://nfc-agency2.vercel.app',
  'https://nuevafutbolspa.cl',
  'https://www.nuevafutbolspa.cl',
]

function allowedOrigins() {
  const configured = Deno.env.get('ALLOWED_APP_ORIGINS')
  if (!configured) return DEFAULT_ALLOWED_ORIGINS
  return configured.split(',').map(origin => origin.trim()).filter(Boolean)
}

Deno.serve(async (req) => {
  const requestOrigin = req.headers.get('Origin') || ''
  const allowed = allowedOrigins()
  // Nunca usar un Origin arbitrario para el link del correo (evita invite
  // phishing): solo se refleja si está en la lista blanca configurada.
  const corsOrigin = allowed.includes(requestOrigin) ? requestOrigin : allowed[0]
  const corsHeaders = {
    'Access-Control-Allow-Origin': corsOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  }
  const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  })

  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return respond({ error: 'Método no permitido' }, 405)

  const authHeader = req.headers.get('Authorization') || ''
  const token = authHeader.replace(/^Bearer\s+/i, '').trim()
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

  if (!token || !supabaseUrl || !anonKey || !serviceKey) {
    return respond({ error: 'No autorizado' }, 401)
  }

  // 1. Verificar que el llamante es un usuario real, no un JWT anónimo.
  const callerClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const { data: { user }, error: userError } = await callerClient.auth.getUser(token)
  if (userError || !user) return respond({ error: 'No autorizado' }, 401)

  // 2. La comprobación de admin se hace en servidor, con service role, antes
  //    de validar el correo o crear cualquier usuario.
  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: callerRole, error: roleError } = await adminClient
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .maybeSingle()

  if (roleError) return respond({ error: 'No se pudo verificar el rol del administrador' }, 500)
  if (callerRole?.role !== 'admin') return respond({ error: 'Solo un administrador puede crear usuarios' }, 403)

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return respond({ error: 'Solicitud inválida' }, 400)
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : ''
  const rol = typeof body.rol === 'string' ? body.rol : ''

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return respond({ error: 'Email inválido' }, 400)
  if (nombre.length < 2 || nombre.length > 120) return respond({ error: 'Nombre inválido' }, 400)
  if (!ALLOWED_ROLES.has(rol)) return respond({ error: 'Rol inválido' }, 400)

  // 3. Crear la invitación y luego la fila de rol. Si falla el rol, se elimina
  //    el usuario recién invitado para no dejar una cuenta a medias.
  const redirectTo = `${corsOrigin}/actualizar-password`
  const { data: invited, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
    redirectTo,
    data: { nombre },
  })

  if (inviteError || !invited?.user?.id) {
    console.error('clever-task invite error:', inviteError?.message || 'sin usuario')
    return respond({ error: 'No se pudo invitar al usuario. Verifica que el correo no esté ya registrado.' }, 400)
  }

  const userId = invited.user.id
  const { error: insertError } = await adminClient.from('user_roles').insert({
    user_id: userId,
    email,
    role: rol,
    nombre,
  })

  if (insertError) {
    console.error('clever-task role insert error:', insertError.message)
    try { await adminClient.auth.admin.deleteUser(userId) } catch { /* limpieza best effort */ }
    return respond({ error: 'No se pudo asignar el rol. El usuario no quedó creado.' }, 500)
  }

  return respond({ ok: true, user_id: userId, email }, 201)
})
