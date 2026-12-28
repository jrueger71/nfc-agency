# Nueva Fútbol Chile SpA — Agencia de Representación

Aplicación web React + Vite conectada a Supabase.

## Requisitos
- Node.js v18 o superior
- npm v9 o superior

## Instalación

```bash
# 1. Clonar el repositorio
git clone https://github.com/jrueger71/nfc-agency.git
cd nfc-agency

# 2. Instalar dependencias
npm install

# 3. Crear archivo de variables de entorno
cp .env.example .env
# Editar .env con tus credenciales de Supabase

# 4. Iniciar en modo desarrollo
npm run dev
```

Abre http://localhost:5173 en tu navegador.

## Variables de entorno (.env)

```
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-key
```

## Estructura del proyecto

```
src/
├── lib/
│   └── supabase.js       # Cliente Supabase
├── components/
│   └── Navbar.jsx        # Navegación
├── pages/
│   ├── Landing.jsx       # Vista pública jugadores
│   ├── PlayerDetail.jsx  # Ficha individual
│   ├── Login.jsx         # Acceso admin
│   ├── Dashboard.jsx     # Panel financiero y contratos
│   └── PlayersAdmin.jsx  # Gestión del plantel
├── App.jsx               # Rutas y autenticación
├── main.jsx              # Entry point
└── index.css             # Estilos globales
```

## Tablas Supabase utilizadas
- `players` — datos básicos del jugador
- `players_full_info` — vista completa (vista, no tabla)
- `club_info` — contratos con clubes
- `agency_contracts` — contratos con la agencia
- `player_financial_summary` — resumen financiero (vista)
- `transactions` — movimientos de ingresos/gastos
- `player_media` — fotos e imágenes
- `contact_info` — datos de contacto

## Build para producción

```bash
npm run build
```

Los archivos quedan en `/dist` listos para subir a cualquier hosting.

## Pruebas

```bash
npm test
```

## Seguridad y revisión pendiente

La revisión de la landing pública, los roles y la autenticación está en
[`docs/REVISION_PUBLICA_Y_AUTH.md`](docs/REVISION_PUBLICA_Y_AUTH.md).
Incluye la migración SQL propuesta en `supabase/migrations/` — **no aplicada** —
y los pasos que faltan en Supabase Auth, Storage y Edge Functions.

## Fichas y portafolio

Los usuarios `admin` y `agente` pueden descargar una ficha PDF por jugador y
armar un portafolio con selección múltiple desde **Plantel Admin → Portafolio**
o `/admin/portafolio`. Ver [`docs/PORTAFOLIO_Y_FICHAS.md`](docs/PORTAFOLIO_Y_FICHAS.md).

La actualización de datos desde las capturas Transfermarkt y las mediciones
físicas está documentada en
[`docs/ACTUALIZACION_TRANSFERMARKT_Y_FISICO_2026-12-18.md`](docs/ACTUALIZACION_TRANSFERMARKT_Y_FISICO_2026-12-18.md);
el SQL consolidado para copiar está en
`supabase/scripts/APLICAR_EN_NFC_2026-12-18.sql`.

La separación de contratos y PDFs a un bucket privado (`nfc-docs`) y el script
para migrar los documentos existentes están en
[`docs/DOCUMENTOS_PRIVADOS.md`](docs/DOCUMENTOS_PRIVADOS.md).

## Skill de diseño de la landing

El repo incluye el skill [`nfc-landing-design`](.dsh/skills/nfc-landing-design/SKILL.md),
con identidad visual, reglas de privacidad, dirección creativa y checklist de
verificación para rediseñar la landing pública. Se activa pidiendo el rediseño
de la landing con ese skill; requiere el plugin de skills del filesystem
habilitado en el perfil de DeepSeek Harness.

El editor visual del home público está en `/admin/home` y se documenta en
[`docs/EDITOR_HOME.md`](docs/EDITOR_HOME.md).

## Importar estadísticas

Los usuarios `admin` y `agente` pueden cargar partidos desde una planilla CSV o
XLSX en `/admin/importar-estadisticas`, con vista previa, validación y
directorio de identificadores (UUID o RUT) de los jugadores de la agencia.
Ver [`docs/IMPORTAR_ESTADISTICAS.md`](docs/IMPORTAR_ESTADISTICAS.md).
Incluye una matriz de ejemplo con los 13 partidos jugados de César Dutra,
disponible como Excel y CSV desde la misma página.
Antes de importar, aplicar
`supabase/migrations/202612230001_importador_estadisticas.sql` en NFC.
