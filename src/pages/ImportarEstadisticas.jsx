import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import {
  TEMPLATE_HEADERS,
  annotateImportItems,
  buildImportItems,
  buildPlayersCsv,
  buildTemplateCsv,
  normalizeHeaderKey,
  parseDelimitedText,
  rowsToRecords,
  summarizeImport,
} from '../lib/statsImport'
import './ImportarEstadisticas.css'

const MAX_PREVIEW = 150

function downloadFile(filename, content) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

function friendlyError(message = '') {
  if (/column.*(jornada|localia|club|resultado|posicion)|schema cache|does not exist/i.test(message)) {
    return `${message} · Si faltan las columnas nuevas, aplica la migración 202612230001_importador_estadisticas.sql.`
  }
  return message
}

export default function ImportarEstadisticas() {
  const [players, setPlayers] = useState([])
  const [playersLoading, setPlayersLoading] = useState(true)
  const [playersError, setPlayersError] = useState('')
  const [schemaIssue, setSchemaIssue] = useState('')

  const [items, setItems] = useState([])
  const [sourceLabel, setSourceLabel] = useState('')
  const [analyzeMessage, setAnalyzeMessage] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [failures, setFailures] = useState([])
  const [unknownHeaders, setUnknownHeaders] = useState([])

  const [mode, setMode] = useState('update')
  const [pasted, setPasted] = useState('')
  const [playerQuery, setPlayerQuery] = useState('')
  const [copyMessage, setCopyMessage] = useState('')
  const [fileBusy, setFileBusy] = useState(false)
  const [importBusy, setImportBusy] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const fileInputRef = useRef(null)

  useEffect(() => {
    let active = true
    ;(async () => {
      const [playersResult, schemaResult] = await Promise.all([
        supabase
          .from('players')
          .select('id,name,rut,api_football_id')
          .order('name'),
        supabase
          .from('player_stats')
          .select('jornada,localia,club,resultado,posicion')
          .limit(1),
      ])
      if (!active) return

      if (playersResult.error) {
        setPlayersError(playersResult.error.message)
      } else {
        setPlayers(playersResult.data || [])
      }
      if (
        schemaResult.error
        && /(jornada|localia|club|resultado|posicion)/i.test(schemaResult.error.message)
      ) {
        setSchemaIssue('Falta aplicar la migración 202612230001_importador_estadisticas.sql para guardar los campos nuevos (jornada, localía, club, resultado y posición).')
      }
      setPlayersLoading(false)
    })()
    return () => { active = false }
  }, [])

  const summary = useMemo(() => summarizeImport(items, mode === 'update'), [items, mode])

  const visiblePlayers = useMemo(() => {
    const query = normalizeHeaderKey(playerQuery)
    const list = players.filter(player => {
      if (!query) return true
      return [player.name, player.rut, player.id, player.api_football_id]
        .some(value => normalizeHeaderKey(value).includes(query))
    })
    return list.slice(0, 12)
  }, [players, playerQuery])

  const previewItems = items.slice(0, MAX_PREVIEW)

  async function attachExisting(nextItems) {
    const playerIds = [...new Set(nextItems.map(item => item.playerId).filter(Boolean))]
    if (!playerIds.length) return annotateImportItems(nextItems, [])

    const { data, error: existingError } = await supabase
      .from('player_stats')
      .select('id,player_id,fecha')
      .in('player_id', playerIds)

    if (existingError) {
      throw new Error(`No se pudieron revisar los partidos existentes: ${existingError.message}`)
    }
    return annotateImportItems(nextItems, data || [])
  }

  async function analyzeRows(rows, label) {
    setError('')
    setSuccess('')
    setFailures([])
    setAnalyzeMessage('')
    setUnknownHeaders([])
    setItems([])
    setProgress({ done: 0, total: 0 })

    if (!Array.isArray(rows) || !rows.length) {
      throw new Error('La planilla está vacía o no tiene filas legibles.')
    }

    const parsed = rowsToRecords(rows)
    const requiredGroups = [
      { label: 'fecha', fields: ['fecha'] },
      { label: 'rival', fields: ['rival'] },
      { label: 'competencia', fields: ['competencia'] },
      { label: 'minutos', fields: ['minutos'] },
      { label: 'id_jugador o rut', fields: ['player_id', 'rut', 'api_football_id'] },
    ]
    const missing = requiredGroups
      .filter(group => !group.fields.some(field => parsed.headers.includes(field)))
      .map(group => group.label)
    if (missing.length) {
      throw new Error(`Faltan columnas obligatorias en la planilla: ${missing.join(', ')}.`)
    }
    if (!parsed.records.length) {
      throw new Error('La planilla no tiene filas de datos debajo del encabezado.')
    }

    const built = buildImportItems(parsed.records, players)
    const nextItems = await attachExisting(built)
    setItems(nextItems)
    setSourceLabel(label)
    setUnknownHeaders(parsed.unknownHeaders)
    setAnalyzeMessage(`${parsed.records.length} fila(s) leída(s) · ${parsed.headers.length} columna(s) reconocida(s).`)
  }

  async function handleFile(file) {
    if (!file) return
    setFileBusy(true)
    setError('')
    setSuccess('')
    setFailures([])
    setAnalyzeMessage('')
    try {
      if (playersLoading) throw new Error('Los jugadores todavía se están cargando. Intenta nuevamente en un momento.')
      if (file.size > 8 * 1024 * 1024) throw new Error('La planilla supera los 8 MB permitidos.')
      const name = file.name.toLowerCase()
      let rows
      if (name.endsWith('.csv')) {
        rows = parseDelimitedText(await file.text())
      } else if (name.endsWith('.xlsx')) {
        const { readSheet } = await import('read-excel-file/browser')
        rows = await readSheet(file, { worker: false })
      } else if (name.endsWith('.xls')) {
        throw new Error('El formato .xls antiguo no se puede leer. Guarda la planilla como .xlsx o CSV.')
      } else {
        throw new Error('Formato no soportado. Sube un archivo .xlsx o .csv.')
      }
      await analyzeRows(rows, file.name)
    } catch (err) {
      setItems([])
      setSourceLabel('')
      setError(friendlyError(err?.message || 'No se pudo leer la planilla.'))
    } finally {
      setFileBusy(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handlePasted() {
    if (!pasted.trim()) {
      setError('Pega primero las filas copiadas desde Excel o Google Sheets.')
      return
    }
    setFileBusy(true)
    try {
      await analyzeRows(parseDelimitedText(pasted), 'Texto pegado desde Excel')
    } catch (err) {
      setItems([])
      setSourceLabel('')
      setError(friendlyError(err?.message || 'No se pudo leer el texto pegado.'))
    } finally {
      setFileBusy(false)
    }
  }

  async function handleLoadExample() {
    if (playersLoading) {
      setError('Los jugadores todavía se están cargando. Intenta nuevamente en un momento.')
      return
    }
    setFileBusy(true)
    setError('')
    setSuccess('')
    setFailures([])
    setAnalyzeMessage('')
    try {
      const response = await fetch('/ejemplos/matriz_ejemplo_cesar_dutra.csv', { cache: 'no-store' })
      if (!response.ok) {
        throw new Error(`No se pudo cargar la matriz de ejemplo (HTTP ${response.status}).`)
      }
      const rows = parseDelimitedText(await response.text())
      await analyzeRows(rows, 'Matriz de ejemplo · César Dutra')
    } catch (err) {
      setItems([])
      setSourceLabel('')
      setError(friendlyError(err?.message || 'No se pudo cargar la matriz de ejemplo.'))
    } finally {
      setFileBusy(false)
    }
  }

  async function handleImport() {
    if (schemaIssue) {
      setError(schemaIssue)
      return
    }
    const actionable = items.filter(item =>
      !item.errors?.length && (!item.existing || mode === 'update')
    )
    if (!actionable.length) {
      setError('No hay filas listas para importar con la opción seleccionada.')
      return
    }

    setImportBusy(true)
    setError('')
    setSuccess('')
    setFailures([])
    setProgress({ done: 0, total: actionable.length })

    let inserted = 0
    let updated = 0
    const failed = []

    for (let i = 0; i < actionable.length; i++) {
      const item = actionable[i]
      const operation = item.existing
        ? supabase.from('player_stats').update(item.payload).eq('id', item.existing.id)
        : supabase.from('player_stats').insert(item.payload)
      const { error: saveError } = await operation
      if (saveError) {
        failed.push({ row: item.row, message: friendlyError(saveError.message) })
      } else if (item.existing) {
        updated += 1
      } else {
        inserted += 1
      }
      setProgress({ done: i + 1, total: actionable.length })
    }

    setImportBusy(false)
    if (failed.length) {
      setError(`Se procesaron ${inserted + updated} fila(s), pero ${failed.length} fallaron.`)
      setFailures(failed)
    } else {
      setSuccess(`Listo: ${inserted} partido(s) nuevo(s) y ${updated} partido(s) actualizado(s).`)
    }
    setItems([])
    setSourceLabel('')
    setAnalyzeMessage('')
    setUnknownHeaders([])
    setPasted('')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(String(text))
      setCopyMessage(`${label} copiado`)
      window.setTimeout(() => setCopyMessage(''), 2200)
    } catch {
      setCopyMessage('No se pudo copiar al portapapeles')
    }
  }

  function downloadTemplate() {
    downloadFile('plantilla_estadisticas_nfc.csv', buildTemplateCsv())
  }

  function downloadPlayers() {
    downloadFile('jugadores_nfc_identificadores.csv', buildPlayersCsv(players))
  }

  const busy = fileBusy || importBusy || playersLoading
  const canImport = !schemaIssue && !busy && summary.importables > 0

  return (
    <div className="import-page">
      <div className="import-header">
        <div>
          <div className="import-kicker">NFC · ADMINISTRACIÓN</div>
          <h1>IMPORTAR ESTADÍSTICAS</h1>
          <p>
            Sube una planilla con una fila por partido o pega las celdas directamente desde Excel.
            Se revisan los jugadores, fechas y duplicados antes de guardar.
          </p>
        </div>
        <Link className="btn-ghost import-back" to="/admin/jugadores">← Volver al plantel</Link>
      </div>

      {playersLoading && <div className="import-notice">Cargando jugadores de la agencia…</div>}
      {playersError && (
        <div className="import-alert import-alert-error">
          No se pudo cargar la lista de jugadores: {playersError}
        </div>
      )}
      {schemaIssue && (
        <div className="import-alert import-alert-warn">
          {schemaIssue}
        </div>
      )}

      <div className="import-grid">
        <section className="import-card">
          <div className="import-step">1 · CARGA LA PLANILLA</div>
          <h2 className="import-card-title">Archivo o pegado desde Excel</h2>
          <p className="import-muted">
            Una fila = un partido. Acepta <strong>.xlsx</strong> y <strong>.csv</strong>. Si copias un rango de Excel o Google Sheets, incluye la fila de encabezados y pégalo abajo.
          </p>

          <label className="import-drop" htmlFor="import-file">
            <span className="import-drop-icon">📥</span>
            <span>
              <strong>Seleccionar planilla</strong>
              <small>XLSX o CSV · hasta 8 MB</small>
            </span>
            <input
              ref={fileInputRef}
              id="import-file"
              type="file"
              accept=".xlsx,.csv"
              onChange={event => handleFile(event.target.files?.[0])}
              disabled={busy || playersLoading}
            />
          </label>

          <div className="import-or"><span>o pega celdas desde Excel</span></div>

          <textarea
            className="import-paste"
            value={pasted}
            onChange={event => setPasted(event.target.value)}
            placeholder={`id_jugador;rut;jornada;fecha;localia;club;rival;resultado;competencia;posicion;minutos\n...;12.345.678-9;25;25/10/26;A;Limache;U. Concepción;0:1;Liga de Primera;POR;90`}
            rows={5}
            spellCheck="false"
          />
          <div className="import-inline-actions">
            <button type="button" className="btn-ghost import-small-btn" onClick={handlePasted} disabled={busy}>
              {fileBusy ? 'Leyendo…' : 'Analizar pegado'}
            </button>
            <span className="import-muted import-small">
              También puedes descargar la plantilla desde el panel derecho.
            </span>
          </div>

          {analyzeMessage && (
            <div className="import-notice import-notice-tight">
              {analyzeMessage}
              {sourceLabel ? ` · ${sourceLabel}` : ''}
            </div>
          )}
          {unknownHeaders.length > 0 && (
            <div className="import-warning-line">
              Columnas no reconocidas (se ignoran): {unknownHeaders.join(', ')}
            </div>
          )}
          {error && (
            <div className="import-alert import-alert-error">{error}</div>
          )}
          {success && (
            <div className="import-alert import-alert-ok">{success}</div>
          )}
          {failures.length > 0 && (
            <div className="import-alert import-alert-error">
              <strong>Filas con error:</strong>
              <ul className="import-failure-list">
                {failures.slice(0, 8).map(failure => (
                  <li key={`${failure.row}-${failure.message}`}>Fila {failure.row}: {failure.message}</li>
                ))}
              </ul>
              {failures.length > 8 && <div>… y {failures.length - 8} más.</div>}
            </div>
          )}
        </section>

        <aside className="import-side">
          <section className="import-card">
            <div className="import-step">PLANTILLA</div>
            <h2 className="import-card-title">Empieza con las columnas correctas</h2>
            <p className="import-muted">
              Descarga la plantilla CSV y ábrela en Excel. Las columnas van separadas por punto y coma.
            </p>
            <div className="import-downloads">
              <button type="button" className="btn-gold import-download-btn" onClick={downloadTemplate}>
                Descargar plantilla CSV
              </button>
              <button type="button" className="btn-ghost import-download-btn" onClick={downloadPlayers}>
                Descargar jugadores (IDs y RUT)
              </button>
            </div>
            <ul className="import-help-list">
              <li><strong>Jugador:</strong> usa <code>id_jugador</code> (UUID) o <code>rut</code>. También se acepta <code>api_football_id</code>.</li>
              <li><strong>Fecha:</strong> <code>DD/MM/AAAA</code>, <code>DD-MM-AA</code> o <code>AAAA-MM-DD</code>.</li>
              <li><strong>Localía:</strong> <code>A</code> = visita, <code>H</code> = local.</li>
              <li><strong>Posición:</strong> texto libre; ejemplo <code>POR</code>.</li>
              <li><strong>Tarjetas:</strong> <code>Sí</code>/<code>No</code> o el minuto (ej. <code>51'</code>).</li>
              <li><strong>Titular:</strong> si se deja vacío, se asume <code>Sí</code> cuando hay minutos.</li>
              <li><strong>Goles y asistencias:</strong> si se dejan vacíos, quedan en <code>0</code>.</li>
              <li>La <strong>fuente</strong> se guarda como <code>importado</code>.</li>
            </ul>
          </section>

          <section className="import-card import-example">
            <div className="import-step">MATRIZ DE EJEMPLO</div>
            <h2 className="import-card-title">César Dutra · 13 partidos</h2>
            <p className="import-muted">
              Ejemplo real armado desde las capturas de Transfermarkt: 13 partidos jugados
              de Liga de Primera, todos como titular y con 90 minutos. Excluye lesionado,
              suplente y no convocado. No incluye Copa de la Liga.
            </p>
            <div className="import-downloads">
              <a
                className="btn-gold import-download-btn"
                href="/ejemplos/matriz_ejemplo_cesar_dutra.xlsx"
                download
              >
                Descargar Excel de ejemplo
              </a>
              <button
                type="button"
                className="btn-ghost import-download-btn"
                onClick={handleLoadExample}
                disabled={busy || playersLoading}
              >
                Cargar ejemplo en la vista previa
              </button>
            </div>
            <a
              className="import-example-csv"
              href="/ejemplos/matriz_ejemplo_cesar_dutra.csv"
              download
            >
              Descargar también en CSV
            </a>
          </section>

          <section className="import-card">
            <div className="import-step">IDENTIFICADORES</div>
            <h2 className="import-card-title">Jugadores de la agencia</h2>
            <p className="import-muted">
              Busca por nombre, RUT o ID y copia el dato que necesitas para la planilla.
            </p>
            <input
              className="import-search"
              type="search"
              placeholder="Buscar jugador…"
              value={playerQuery}
              onChange={event => setPlayerQuery(event.target.value)}
            />
            {copyMessage && <div className="import-copy-msg">{copyMessage}</div>}
            <div className="import-directory">
              {visiblePlayers.length === 0 ? (
                <div className="import-muted import-small">Sin coincidencias.</div>
              ) : (
                <table>
                  <thead>
                    <tr><th>Jugador</th><th>RUT</th><th>ID</th></tr>
                  </thead>
                  <tbody>
                    {visiblePlayers.map(player => (
                      <tr key={player.id}>
                        <td>
                          <strong>{player.name}</strong>
                        </td>
                        <td>
                          {player.rut ? (
                            <button type="button" className="import-copy" onClick={() => copyText(player.rut, 'RUT')}>
                              {player.rut}
                            </button>
                          ) : '—'}
                        </td>
                        <td>
                          <button type="button" className="import-copy import-copy-id" title={player.id} onClick={() => copyText(player.id, 'ID jugador')}>
                            {player.id.slice(0, 8)}…
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            {players.length > visiblePlayers.length && (
              <div className="import-muted import-small">
                Mostrando {visiblePlayers.length} de {players.length}. Escribe para filtrar o descarga la lista completa.
              </div>
            )}
          </section>
        </aside>
      </div>

      {items.length > 0 && (
        <section className="import-card import-preview">
          <div className="import-preview-head">
            <div>
              <div className="import-step">2 · REVISA Y CONFIRMA</div>
              <h2 className="import-card-title">Vista previa</h2>
              {sourceLabel && <div className="import-muted import-small">Planilla: {sourceLabel}</div>}
            </div>
            <div className="import-summary">
              <span className="import-chip import-chip-total">{summary.total} fila(s)</span>
              <span className="import-chip import-chip-new">{summary.nuevos} nuevo(s)</span>
              <span className="import-chip import-chip-update">{summary.actualizar} actualizar</span>
              {summary.omitidos > 0 && <span className="import-chip import-chip-skip">{summary.omitidos} omitir</span>}
              {summary.errores > 0 && <span className="import-chip import-chip-error">{summary.errores} con error</span>}
            </div>
          </div>

          <div className="import-mode-row">
            <span className="import-muted">Si el jugador ya tiene un partido en esa fecha:</span>
            <div className="import-mode">
              <button
                type="button"
                className={mode === 'update' ? 'is-active' : ''}
                onClick={() => setMode('update')}
              >
                Actualizar existente
              </button>
              <button
                type="button"
                className={mode === 'skip' ? 'is-active' : ''}
                onClick={() => setMode('skip')}
              >
                Omitir
              </button>
            </div>
          </div>

          <div className="import-table-wrap">
            <table className="import-table">
              <thead>
                <tr>
                  <th>Fila</th>
                  <th>Estado</th>
                  <th>Jugador</th>
                  <th>Fecha</th>
                  <th>Jor.</th>
                  <th>Localía</th>
                  <th>Club</th>
                  <th>Rival</th>
                  <th>Resultado</th>
                  <th>Competencia</th>
                  <th>Pos.</th>
                  <th>Tit.</th>
                  <th>Min</th>
                  <th>G</th>
                  <th>A</th>
                  <th>Tarj.</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {previewItems.map(item => {
                  const hasErrors = item.errors?.length > 0
                  const state = hasErrors
                    ? 'error'
                    : item.existing
                      ? (mode === 'update' ? 'update' : 'skip')
                      : 'new'
                  const payload = item.payload
                  return (
                    <tr key={`${item.row}-${item.playerId || 'sin-jugador'}`}>
                      <td>{item.row}</td>
                      <td>
                        <span className={`import-state import-state-${state}`}>
                          {state === 'error' ? 'Error' : state === 'new' ? 'Nuevo' : state === 'update' ? 'Actualizar' : 'Omitir'}
                        </span>
                      </td>
                      <td>{item.playerName || (item.playerProvidedName ? `${item.playerProvidedName} (sin resolver)` : '—')}</td>
                      <td>{payload?.fecha || '—'}</td>
                      <td>{payload?.jornada ?? '—'}</td>
                      <td>{payload?.localia || '—'}</td>
                      <td>{payload?.club || '—'}</td>
                      <td>{payload?.rival || '—'}</td>
                      <td>{payload?.resultado || '—'}</td>
                      <td>{payload?.competencia || '—'}</td>
                      <td>{payload?.posicion || '—'}</td>
                      <td>{payload ? (payload.titular ? 'Sí' : 'No') : '—'}</td>
                      <td>{payload?.minutos ?? '—'}</td>
                      <td>{payload?.goles ?? '—'}</td>
                      <td>{payload?.asistencias ?? '—'}</td>
                      <td>
                        {!payload ? '—' : payload.tarjeta_roja ? 'Roja' : payload.tarjeta_amarilla ? 'Amarilla' : '—'}
                      </td>
                      <td className="import-detail-cell">
                        {hasErrors ? (
                          <span className="import-error-text">{item.errors.join(' · ')}</span>
                        ) : item.warnings?.length ? (
                          <span className="import-warning-text">{item.warnings.join(' · ')}</span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {items.length > MAX_PREVIEW && (
            <div className="import-muted import-small">
              Mostrando las primeras {MAX_PREVIEW} de {items.length} filas. Se importarán todas las filas válidas.
            </div>
          )}

          <div className="import-confirm">
            <div className="import-muted">
              {schemaIssue
                ? 'El botón se habilita cuando esté aplicada la migración en Supabase.'
                : `Se procesarán ${summary.importables} fila(s). Los errores no se importan.`}
            </div>
            <button
              type="button"
              className="btn-gold import-confirm-btn"
              disabled={!canImport}
              onClick={handleImport}
            >
              {importBusy
                ? `IMPORTANDO ${progress.done}/${progress.total}…`
                : `IMPORTAR ${summary.importables} PARTIDO(S)`}
            </button>
          </div>
        </section>
      )}

      <div className="import-footer-note">
        <strong>Columnas de la plantilla:</strong> {TEMPLATE_HEADERS.join(' · ')}
      </div>
    </div>
  )
}
