import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../App'

const GOLD = '#C9A84C'
const INPUT = {
  width: '100%', background: 'rgba(255,255,255,0.06)',
  border: '1px solid rgba(201,168,76,0.2)', borderRadius: 5,
  padding: '8px 10px', fontSize: 12, color: '#fff', fontFamily: 'inherit', outline: 'none',
}
const LABEL = {
  fontSize: 9, color: 'rgba(255,255,255,0.42)', letterSpacing: 1,
  display: 'block', marginBottom: 4, fontWeight: 600,
}

function hoyLocal() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function fmtFecha(value) {
  if (!value) return '—'
  const date = new Date(String(value).includes('T') ? value : String(value) + 'T12:00:00')
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('es-CL', { day: '2-digit', month: 'short', year: 'numeric' })
}

function fmtNum(value, suffix = '') {
  if (value == null || value === '') return '—'
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  return number.toLocaleString('es-CL', { maximumFractionDigits: 1 }) + suffix
}

function numONull(value) {
  if (value === '' || value == null) return null
  const number = Number(String(value).replace(',', '.'))
  return Number.isFinite(number) ? number : null
}

function emptyForm() {
  return {
    fecha: hoyLocal(), peso_kg: '', altura_cm: '', grasa_pct: '',
    masa_muscular_kg: '', masa_muscular_pct: '', notas: '',
    musculo_superior: '', musculo_media: '', musculo_inferior: '',
    adiposo_superior: '', adiposo_media: '', adiposo_inferior: '',
  }
}

function zonasDe(datos) {
  const muscle = datos?.masa_muscular_zona_pct || null
  const fat = datos?.masa_adiposa_zona_pct || null
  return { muscle, fat }
}

function MapaZonas({ title, zonas, accent }) {
  if (!zonas) return null
  const filas = [['superior', 'Superior'], ['media', 'Media'], ['inferior', 'Inferior']]
  return (
    <div style={{ flex: '1 1 200px', minWidth: 0 }}>
      <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.42)', fontWeight: 600, letterSpacing: .7, marginBottom: 6 }}>{title}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
        {filas.map(([key, label]) => {
          const raw = Number(zonas[key])
          const value = Number.isFinite(raw) ? raw : 0
          const intensity = Math.max(0.16, Math.min(1, value / 50))
          return (
            <div key={key} title={`${label}: ${value}% del total`}
              style={{
                borderRadius: 6, padding: '9px 5px 8px', textAlign: 'center',
                background: `rgba(${accent}, ${(0.16 + intensity * 0.64).toFixed(2)})`,
                border: '1px solid rgba(255,255,255,0.09)',
              }}>
              <div style={{ fontSize: 8.5, letterSpacing: .5, color: 'rgba(255,255,255,0.62)', marginBottom: 2 }}>{label.toUpperCase()}</div>
              <div style={{ fontFamily: 'Bebas Neue', fontSize: 22, color: '#fff', lineHeight: 1 }}>
                {Number.isFinite(raw) ? `${raw.toLocaleString('es-CL', { maximumFractionDigits: 1 })}%` : '—'}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function MapaEvolucion({ mediciones }) {
  const filas = [
    ['peso_kg', 'Peso (kg)', ''],
    ['grasa_pct', 'Grasa (%)', ''],
    ['masa_muscular_kg', 'Músculo (kg)', ''],
    ['masa_muscular_pct', 'Músculo (%)', ''],
  ].map(([key, label, suffix]) => {
    const activos = mediciones.filter(m => m[key] != null && m[key] !== '')
    return { key, label, suffix, activos, values: activos.map(m => Number(m[key])) }
  }).filter(row => row.activos.length > 0)

  if (!filas.length) return null
  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.42)', fontWeight: 600, letterSpacing: .7, marginBottom: 3 }}>
        MAPA DE CALOR DE EVOLUCIÓN
      </div>
      <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.28)', marginBottom: 7, lineHeight: 1.5 }}>
        Intensidad relativa de cada indicador entre las mediciones antropométricas registradas. No implica que un valor alto sea mejor.
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ minWidth: 340 }}>
          <thead>
            <tr>
              <th style={{ paddingLeft: 0 }}>INDICADOR</th>
              {mediciones.map(m => <th key={m.id} style={{ textAlign: 'center' }}>{fmtFecha(m.fecha)}</th>)}
            </tr>
          </thead>
          <tbody>
            {filas.map(fila => {
              const min = Math.min(...fila.values)
              const max = Math.max(...fila.values)
              return (
                <tr key={fila.key}>
                  <td style={{ color: 'rgba(255,255,255,0.55)', fontSize: 11, whiteSpace: 'nowrap', paddingLeft: 0 }}>{fila.label}</td>
                  {mediciones.map(m => {
                    const raw = m[fila.key]
                    const has = raw != null && raw !== ''
                    const value = Number(raw)
                    const intensity = has ? (max === min ? 0.5 : (value - min) / (max - min)) : 0
                    return (
                      <td key={m.id} style={{ textAlign: 'center', padding: 3 }}>
                        <div style={{
                          borderRadius: 4, padding: '6px 4px', fontSize: 12, fontWeight: 600,
                          color: has ? '#fff' : 'rgba(255,255,255,0.2)',
                          background: has ? `rgba(201,168,76, ${(0.12 + intensity * 0.62).toFixed(2)})` : 'rgba(255,255,255,0.025)',
                          border: '1px solid rgba(255,255,255,0.05)',
                        }}>
                          {has ? value.toLocaleString('es-CL', { maximumFractionDigits: 1 }) : '—'}
                        </div>
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function EvolucionFisica({ playerId, playerName, canEdit = false }) {
  const { session } = useAuth()
  const [measurements, setMeasurements] = useState([])
  const [loading, setLoading] = useState(true)
  const [available, setAvailable] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    supabase.from('player_physical_measurements')
      .select('*').eq('player_id', playerId)
      .order('fecha', { ascending: false }).order('created_at', { ascending: false })
      .then(({ data, error: loadError }) => {
        if (!active) return
        if (loadError) {
          const missing = loadError.code === '42P01' || loadError.code === 'PGRST205' || /schema cache|does not exist/i.test(loadError.message)
          setAvailable(!missing)
          if (!missing) setError('No se pudo cargar la evolución física: ' + loadError.message)
          setLoading(false)
          return
        }
        setAvailable(true)
        setMeasurements(data || [])
        setLoading(false)
      })
    return () => { active = false }
  }, [playerId, reloadKey])

  const anthropometry = useMemo(
    () => measurements.filter(m => m.tipo === 'antropometria' && ['peso_kg', 'altura_cm', 'grasa_pct', 'masa_muscular_kg', 'masa_muscular_pct'].some(key => m[key] != null)),
    [measurements]
  )
  const loads = useMemo(() => measurements.filter(m => m.tipo === 'carga_partido'), [measurements])
  const latestAnthro = anthropometry[0] || null
  const oldestAnthro = anthropometry[anthropometry.length - 1] || null
  const latestLoad = loads[0] || null
  const zones = zonasDe(latestAnthro?.datos)

  const setF = (key, value) => setForm(prev => ({ ...prev, [key]: value }))

  const handleSave = async () => {
    if (!canEdit) return
    if (!form.fecha) { setMsg('Ingresa la fecha de la medición.'); return }
    if (![form.peso_kg, form.altura_cm, form.grasa_pct, form.masa_muscular_kg, form.masa_muscular_pct].some(v => v !== '')) {
      setMsg('Ingresa al menos un indicador físico.'); return
    }
    setSaving(true)
    setMsg('')

    const datos = {}
    const muscle = {
      superior: numONull(form.musculo_superior),
      media: numONull(form.musculo_media),
      inferior: numONull(form.musculo_inferior),
    }
    const fat = {
      superior: numONull(form.adiposo_superior),
      media: numONull(form.adiposo_media),
      inferior: numONull(form.adiposo_inferior),
    }
    if (Object.values(muscle).every(value => value != null)) datos.masa_muscular_zona_pct = muscle
    if (Object.values(fat).every(value => value != null)) datos.masa_adiposa_zona_pct = fat

    const payload = {
      player_id: playerId,
      fecha: form.fecha,
      tipo: 'antropometria',
      peso_kg: numONull(form.peso_kg),
      altura_cm: numONull(form.altura_cm),
      grasa_pct: numONull(form.grasa_pct),
      masa_muscular_kg: numONull(form.masa_muscular_kg),
      masa_muscular_pct: numONull(form.masa_muscular_pct),
      datos,
      notas: form.notas.trim() || null,
      fuente: 'Manual',
      creado_por_email: session?.user?.email || null,
    }
    const { error: saveError } = await supabase.from('player_physical_measurements')
      .upsert(payload, { onConflict: 'player_id,fecha,tipo' })
    setSaving(false)
    if (saveError) { setMsg('No se pudo guardar: ' + saveError.message); return }
    setMsg('✓ Medición guardada')
    setForm(emptyForm())
    setShowForm(false)
    setReloadKey(key => key + 1)
  }

  if (!canEdit) return null

  return (
    <div className="card" style={{ border: '1px solid rgba(201,168,76,0.18)', marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 11, color: GOLD, fontWeight: 600, letterSpacing: 1.5 }}>EVOLUCIÓN FÍSICA</div>
          <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.32)', marginTop: 2, lineHeight: 1.5 }}>
            Mediciones fechadas de {playerName} · información interna, no visible en el perfil público
          </div>
        </div>
        {available && (
          <button type="button" className="btn-gold" onClick={() => setShowForm(v => !v)} disabled={saving}
            style={{ padding: '6px 12px', fontSize: 12 }}>
            {showForm ? 'CANCELAR' : '+ AGREGAR MEDICIÓN'}
          </button>
        )}
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 22, color: GOLD, fontSize: 12 }}>CARGANDO EVOLUCIÓN FÍSICA...</div>
      ) : !available ? (
        <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.4)', lineHeight: 1.65 }}>
          Módulo pendiente de activar en Supabase (migración de historial, rendimiento y evolución física).
        </div>
      ) : (
        <>
          {error && <div style={{ color: '#fca5a5', fontSize: 11.5, marginBottom: 10 }}>{error}</div>}
          {measurements.length === 0 ? (
            <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.38)', lineHeight: 1.65 }}>
              Aún no hay mediciones físicas cargadas para este jugador.
            </div>
          ) : (
            <>
              {latestAnthro && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(92px, 1fr))', gap: 8, marginBottom: 12 }}>
                  {[
                    ['ÚLTIMA MEDICIÓN', fmtFecha(latestAnthro.fecha)],
                    ['PESO', fmtNum(latestAnthro.peso_kg, ' kg')],
                    ['ALTURA', fmtNum(latestAnthro.altura_cm, ' cm')],
                    ['GRASA', fmtNum(latestAnthro.grasa_pct, ' %')],
                    ['MÚSCULO', fmtNum(latestAnthro.masa_muscular_kg, ' kg')],
                  ].map(([label, value]) => (
                    <div key={label} style={{ background: 'rgba(255,255,255,0.035)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 6, padding: '9px 10px' }}>
                      <div style={{ fontSize: 8, color: 'rgba(255,255,255,0.32)', letterSpacing: .7, marginBottom: 2 }}>{label}</div>
                      <div style={{ fontSize: 15, color: '#fff', fontFamily: 'Bebas Neue', letterSpacing: .5 }}>{value}</div>
                    </div>
                  ))}
                </div>
              )}

              {anthropometry.length > 1 && latestAnthro && oldestAnthro && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, alignItems: 'center', marginBottom: 10 }}>
                  <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.32)' }}>Cambio desde {fmtFecha(oldestAnthro.fecha)}:</span>
                  {[
                    ['peso_kg', 'kg', 'Peso'],
                    ['grasa_pct', 'pp', 'Grasa'],
                    ['masa_muscular_kg', 'kg', 'Músculo'],
                  ].map(([key, suffix, label]) => {
                    if (latestAnthro[key] == null || oldestAnthro[key] == null) return null
                    const diff = Number(latestAnthro[key]) - Number(oldestAnthro[key])
                    return (
                      <span key={key} style={{ fontSize: 10, color: diff === 0 ? 'rgba(255,255,255,0.45)' : GOLD, border: '1px solid rgba(201,168,76,0.18)', borderRadius: 4, padding: '2px 7px' }}>
                        {label}: {diff > 0 ? '+' : ''}{diff.toLocaleString('es-CL', { maximumFractionDigits: 1 })} {suffix}
                      </span>
                    )
                  })}
                </div>
              )}

              {zones.muscle || zones.fat ? (
                <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginBottom: 8 }}>
                  <MapaZonas title="MAPA DE CALOR · MÚSCULO POR ZONA" zonas={zones.muscle} accent="201,168,76" />
                  <MapaZonas title="MAPA DE CALOR · ADIPOSO POR ZONA" zonas={zones.fat} accent="214,140,90" />
                </div>
              ) : (
                <div style={{ fontSize: 10.5, color: 'rgba(255,255,255,0.3)', marginTop: 4, marginBottom: 6 }}>
                  La última antropometría no tiene distribución muscular/adiposa por zona. Puedes agregarla al cargar una nueva medición.
                </div>
              )}

              <MapaEvolucion mediciones={[...anthropometry].reverse().slice(-6)} />

              {latestLoad && (
                <div style={{ marginTop: 14 }}>
                  <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.42)', fontWeight: 600, letterSpacing: .7, marginBottom: 3 }}>
                    CARGA FÍSICA DE PARTIDO · {fmtFecha(latestLoad.fecha)}
                  </div>
                  <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', marginBottom: 7 }}>
                    {latestLoad.datos?.rival ? `vs ${latestLoad.datos.rival}` : ''}{latestLoad.datos?.campeonato ? ` · ${latestLoad.datos.campeonato}` : ''}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(115px, 1fr))', gap: 7 }}>
                    {[
                      ['Distancia total', latestLoad.datos?.distancia_total_m != null ? fmtNum(latestLoad.datos.distancia_total_m, ' m') : '—'],
                      ['Velocidad máxima', latestLoad.datos?.velocidad_max_kmh != null ? fmtNum(latestLoad.datos.velocidad_max_kmh, ' km/h') : '—'],
                      ['Aceleraciones', latestLoad.datos?.aceleraciones != null ? fmtNum(latestLoad.datos.aceleraciones) : '—'],
                      ['Desaceleraciones', latestLoad.datos?.desaceleraciones != null ? fmtNum(latestLoad.datos.desaceleraciones) : '—'],
                    ].map(([label, value]) => (
                      <div key={label} style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: 6, padding: '7px 9px' }}>
                        <div style={{ fontSize: 8.5, color: 'rgba(255,255,255,0.32)', marginBottom: 2 }}>{label}</div>
                        <div style={{ fontSize: 14, color: GOLD, fontWeight: 600 }}>{value}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="table-wrap" style={{ marginTop: 14, overflowX: 'auto' }}>
                <table style={{ minWidth: 560 }}>
                  <thead>
                    <tr><th>Fecha</th><th>Tipo</th><th>Peso</th><th>Altura</th><th>Grasa</th><th>Músculo</th><th>Fuente</th></tr>
                  </thead>
                  <tbody>
                    {measurements.map(item => (
                      <tr key={item.id}>
                        <td style={{ color: '#fff', whiteSpace: 'nowrap' }}>{fmtFecha(item.fecha)}</td>
                        <td style={{ color: GOLD, whiteSpace: 'nowrap' }}>{item.tipo === 'carga_partido' ? 'Carga de partido' : item.tipo === 'antropometria' ? 'Antropometría' : item.tipo}</td>
                        <td>{fmtNum(item.peso_kg, ' kg')}</td>
                        <td>{fmtNum(item.altura_cm, ' cm')}</td>
                        <td>{fmtNum(item.grasa_pct, ' %')}</td>
                        <td>{fmtNum(item.masa_muscular_kg, ' kg')}</td>
                        <td style={{ fontSize: 10, color: 'rgba(255,255,255,0.38)' }}>{item.fuente || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {showForm && (
            <div style={{ marginTop: 16, borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 14 }}>
              <div style={{ fontSize: 11, color: GOLD, fontWeight: 600, letterSpacing: 1, marginBottom: 3 }}>REGISTRAR MEDICIÓN ANTROPOMÉTRICA</div>
              <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.32)', marginBottom: 12, lineHeight: 1.5 }}>
                Se guarda con fecha. Si repites la fecha de una antropometría existente, se actualizará esa medición.
              </div>
              <div className="grid-3" style={{ gap: 10 }}>
                <div><label style={LABEL}>FECHA *</label><input type="date" value={form.fecha} onChange={e => setF('fecha', e.target.value)} style={INPUT} /></div>
                <div><label style={LABEL}>PESO (KG)</label><input type="number" step="0.1" value={form.peso_kg} onChange={e => setF('peso_kg', e.target.value)} style={INPUT} /></div>
                <div><label style={LABEL}>ALTURA (CM)</label><input type="number" step="0.1" value={form.altura_cm} onChange={e => setF('altura_cm', e.target.value)} style={INPUT} /></div>
                <div><label style={LABEL}>GRASA CORPORAL (%)</label><input type="number" step="0.1" value={form.grasa_pct} onChange={e => setF('grasa_pct', e.target.value)} style={INPUT} /></div>
                <div><label style={LABEL}>MASA MUSCULAR (KG)</label><input type="number" step="0.1" value={form.masa_muscular_kg} onChange={e => setF('masa_muscular_kg', e.target.value)} style={INPUT} /></div>
                <div><label style={LABEL}>MASA MUSCULAR (%)</label><input type="number" step="0.1" value={form.masa_muscular_pct} onChange={e => setF('masa_muscular_pct', e.target.value)} style={INPUT} /></div>
              </div>

              <div style={{ marginTop: 14, fontSize: 10, color: 'rgba(255,255,255,0.4)', marginBottom: 6 }}>
                Zonas musculares (%) — opcional, completa las tres para activar el mapa de calor
              </div>
              <div className="grid-3" style={{ gap: 10 }}>
                <div><label style={LABEL}>SUPERIOR</label><input type="number" step="0.1" value={form.musculo_superior} onChange={e => setF('musculo_superior', e.target.value)} style={INPUT} /></div>
                <div><label style={LABEL}>MEDIA</label><input type="number" step="0.1" value={form.musculo_media} onChange={e => setF('musculo_media', e.target.value)} style={INPUT} /></div>
                <div><label style={LABEL}>INFERIOR</label><input type="number" step="0.1" value={form.musculo_inferior} onChange={e => setF('musculo_inferior', e.target.value)} style={INPUT} /></div>
              </div>
              <div style={{ marginTop: 10, fontSize: 10, color: 'rgba(255,255,255,0.4)', marginBottom: 6 }}>
                Zonas adiposas (%) — opcional
              </div>
              <div className="grid-3" style={{ gap: 10 }}>
                <div><label style={LABEL}>SUPERIOR</label><input type="number" step="0.1" value={form.adiposo_superior} onChange={e => setF('adiposo_superior', e.target.value)} style={INPUT} /></div>
                <div><label style={LABEL}>MEDIA</label><input type="number" step="0.1" value={form.adiposo_media} onChange={e => setF('adiposo_media', e.target.value)} style={INPUT} /></div>
                <div><label style={LABEL}>INFERIOR</label><input type="number" step="0.1" value={form.adiposo_inferior} onChange={e => setF('adiposo_inferior', e.target.value)} style={INPUT} /></div>
              </div>
              <div style={{ marginTop: 10 }}>
                <label style={LABEL}>NOTAS</label>
                <textarea value={form.notas} onChange={e => setF('notas', e.target.value)} rows={2} style={{ ...INPUT, resize: 'vertical' }} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
                <button type="button" className="btn-gold" onClick={handleSave} disabled={saving} style={{ padding: '7px 14px', fontSize: 13 }}>
                  {saving ? 'GUARDANDO...' : 'GUARDAR MEDICIÓN'}
                </button>
                {msg && <span role="status" className="mensaje-medicion" style={{ fontSize: 11, color: msg.startsWith('✓') ? '#86efac' : '#fca5a5' }}>{msg}</span>}
              </div>
            </div>
          )}

          {!showForm && msg && <div style={{ marginTop: 10, fontSize: 11, color: msg.startsWith('✓') ? '#86efac' : '#fca5a5' }}>{msg}</div>}
        </>
      )}
    </div>
  )
}
