---
name: nfc-landing-design
description: Diseña y rediseña la landing pública de Nueva Fútbol Chile para hacerla más atractiva, creíble y orientada a conversión, respetando la identidad visual y las reglas de datos del proyecto.
whenToUse: Úsalo cuando se pida rediseñar, auditar o mejorar la landing pública de NFC, su hero, plantel, tarjetas de jugadores, equipo, noticias, contacto, responsive o copy.
---

# NFC Landing Design

## Propósito

Esta skill guía el diseño y rediseño de la landing pública de Nueva Fútbol
Chile (React + Vite + Supabase). El objetivo no es solo “hacerla bonita”: debe
comunicar en pocos segundos qué hace la agencia, generar confianza y llevar al
visitante a ver jugadores o contactar.

No es una skill para la app interna ni para el harness de DSH.

## Leer primero

Antes de modificar el diseño, revisa:

- `src/pages/Landing.jsx` — composición, contenido, fetching y estados.
- `src/index.css` — tokens, utilidades y responsive existente.
- `src/components/Navbar.jsx` — navegación y coherencia visual.
- `src/pages/Noticias.jsx` — cómo se renderiza la sección pública de noticias.
- `CLAUDE.md` — contexto de marca, equipo y reglas del proyecto.
- `references/landing-audit-2026-12-22.md` — diagnóstico de la versión actual.

Si el pedido es un rediseño grande, presenta primero una propuesta breve de
dirección visual y estructura antes de reescribir toda la página.

## Reglas de datos y privacidad (no negociables)

- La landing solo puede consultar `players_public_landing` y `noticias` con
  `visible = true`. No cambiar esto por consultas directas a `players`,
  `contact_info`, `club_contracts`, `agency_contracts` u otras tablas privadas.
- Nunca mostrar RUT, teléfonos, correos personales, salarios, contratos,
  documentos, lesiones ni datos internos de representados.
- No inventar estadísticas, trayectoria, premios, clubes, testimonios, logos ni
  fotos. Si falta un dato, no se rellena con ficción.
- No afirmar que un jugador tiene contrato, que fue vendido, que pertenece a un
  club o que una institución es “socia” sin respaldo. Para los clubes, usar un
  texto como “Jugadores representados en” si corresponde.
- Mantener el comportamiento real del formulario de contacto (`mailto`): no
  simular un envío ni decir “mensaje enviado” si no existe backend.
- Si una foto falla, debe verse un fallback visible (iniciales o placeholder
  de marca), nunca un círculo vacío.
- No incorporar capturas de `docs/captures/`, `Claude outputs/` ni archivos de
  `img/` al sitio o al commit.

## Identidad de marca

La marca base es azul marino y dorado, con tipografía deportiva editorial:

| Uso | Valor |
|---|---|
| Fondo principal | `#080e1f` |
| Fondo de sección alterna | `#060d1f` |
| Superficie/card | `#0f1a3a` |
| Azul profundo de acento | `#0f1a3a` / `#1B2B5E` |
| Dorado principal | `#C9A84C` |
| Verde para cesión/estado positivo | `#34D399` |
| Display | `Bebas Neue` (mayúsculas, tracking 2–4px) |
| Cuerpo | `Barlow` |

Puedes refinar espaciado, jerarquía, texturas y contraste, pero no cambiar la
paleta, tipografías ni el logo sin autorización explícita. Evita que todo el
sitio se vea como una plantilla genérica de “dark mode deportivo”.

El logo público está en el bucket `player-media` y las fotos de jugadores se
leen desde `foto_url`. Las URLs de fotos deben seguir siendo de imagen pública,
nunca de documentos privados.

## Dirección creativa recomendada

Concepto: **editorial deportivo premium**. Debe sentirse como una agencia
profesional de representación, con fotografía real, tipografía grande,
contraste alto y detalles dorados, no como una tarjeta de presentación
genérica.

- **Hero:** una sola promesa clara de marca, jerarquía tipográfica fuerte,
  CTA principal (“Ver jugadores”) y secundario (“Contacto”), con prueba real
  (número de representados, contrato activo, trayectoria) sin duplicar el mismo
  contador dos veces en pantalla.
- **Prueba y plantel:** las caras de los jugadores son el activo principal.
  Prioriza un grid fotográfico limpio, con nombre, posición, club y estado
  (contrato/cesión) legibles.
- **Credibilidad:** equipo, licencia FIFA, clubes con los que hay relación real
  y noticias. No uses logos de clubes sin permiso ni afirmaciones infladas.
- **Ritmo:** alterna fondos y anchos de sección; deja respirar el contenido.
  Menos secciones repetidas y más jerarquía.
- **Detalle:** usa el dorado para foco y acción, no como texto decorativo en
  todo. La animación debe ser sutil y no puede tapar contenido ni afectar el
  rendimiento en móvil.
- **Estado vacío/carga/error:** deben verse intencionales, con el estilo de la
  marca. El visitante nunca debe ver una pantalla rota.

Ideas que suelen funcionar si los datos las respaldan: una historia destacada
de un jugador, una banda de “dónde están hoy” los representados, una sección
de proceso de trabajo en 3 pasos, y noticias antes del contacto para dar
contexto antes del CTA final.

## Proceso de trabajo

1. Revisar los archivos listados arriba y el estado real de los datos públicos.
2. Definir un brief corto: objetivo, audiencia, mensaje, CTA y cambio clave.
3. Tomar una referencia visual del estado actual (desktop y móvil) si es
   posible; si no, describir la estructura actual.
4. Implementar primero la jerarquía y el responsive; luego pulir color,
   tipografía, animaciones y detalles.
5. Extraer componentes reutilizables cuando una tarjeta o bloque se repita.
   Preferir CSS/clases y variables a seguir acumulando estilos inline.
6. Probar estados de carga, error, vacío y datos reales.
7. Verificar build y pruebas; revisar consola y enlaces.
8. Entregar un resumen de cambios y una lista corta de lo que falta si algo
   requiere contenido que no está en la base.

## Checklist de calidad

### Contenido y conversión

- ¿En 5 segundos se entiende quiénes son y qué ofrecen?
- ¿Hay un CTA principal claro y visible en el hero y en el cierre?
- ¿La información de jugadores coincide con `players_public_landing`?
- ¿La sección de equipo y contacto coincide con los datos reales?
- ¿No hay estadísticas duplicadas, ficticias ni promesas de contratos?
- ¿Las cesiones/préstamos se muestran como “de [club origen]” y no como si el
  jugador perteneciera al club actual?

### Diseño y accesibilidad

- ¿Hay contraste suficiente? Evita textos blancos con opacidad menor a 0.55
  sobre fondos navy para contenido importante.
- ¿Todos los botones/enlaces tienen foco visible, `aria-label` cuando
  corresponde y área táctil cómoda?
- ¿Las tarjetas de jugador se pueden abrir con teclado (Enter/Espacio)?
- ¿Las imágenes tienen `alt`, dimensiones o aspect-ratio estable y
  `loading="lazy"` si están fuera del primer pantallazo?
- ¿Se respeta `prefers-reduced-motion` en animaciones y canvas?
- ¿La tipografía no se corta ni hay scroll horizontal a 360px?
- ¿El sitio mantiene coherencia con la app interna sin copiar su densidad de
  tablas?

### Técnica

- Mantener React 18 + Vite + React Router; no agregar librerías pesadas por un
  efecto visual aislado.
- No consultar datos privados ni introducir claves en el cliente.
- No romper rutas de login, perfil público `/jugador/:id` ni el navbar.
- Evitar re-renders innecesarios y limpiar listeners/intervalos al desmontar.
- No dejar archivos temporales, builds ni capturas en el repo.
- Verificar con `npm test` y `npm run build`. Si Vite falla por permisos del
  sandbox (spawn EPERM), ejecutar el build con acceso completo y `TEMP`/`TMP`
  dentro de una carpeta temporal del workspace, y borrarla al terminar.

## Recursos

- `references/landing-audit-2026-12-22.md`: inventario y diagnóstico de la
  landing actual. Actualízalo si haces un rediseño que cambie la estructura.
