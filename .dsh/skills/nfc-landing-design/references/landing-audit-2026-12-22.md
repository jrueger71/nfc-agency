# Auditoría de la landing pública — actualizada 22-12-2026

Este documento describe el estado de la landing después del rediseño
**Matchday / Broadcast** con titular tipográfico de la opción A. La primera
versión de la auditoría, previa al rediseño, quedó reemplazada por este estado.

## Estructura actual

Archivos principales:

- `src/pages/Landing.jsx` — datos, lógica, secciones y estados.
- `src/pages/Landing.css` — estilos de la landing, responsivos y animaciones.
- `src/components/Navbar.jsx` + `Navbar.css` — rama de navegación para `/`.
- `public/logo-nfc-light.png` — variante clara del logo para fondos oscuros.

Secciones:

1. **Navbar de landing** (76 px, sticky): logo claro, enlaces “Plantel”,
   “La agencia” y “Noticias”, “Área privada” o acciones de sesión, botón
   “Contacto” y menú móvil.
2. **Hero**: foto full-bleed de un jugador destacado a la derecha, titular
   “NUEVA / FÚTBOL / CHILE” con “FÚTBOL” dorado y “CHILE” en contorno,
   subtítulo de servicios, CTA, scoreboard de 3 métricas y tarjeta flotante de
   otro jugador.
3. **Banda dorada tipo broadcast**: mensajes de marca con animación de marquee
   (desactivada con `prefers-reduced-motion`).
4. **Plantel**: filtros por posición, grid de tarjetas full-bleed con foto,
   estado de contrato/cesión, club, número editorial y fallback de iniciales.
   Muestra todos los jugadores de `players_public_landing` (4 columnas en
   escritorio, 3 en tablet, 2 en móvil).
5. **Dónde juegan hoy**: tira dinámica con clubes actuales derivados de los
   jugadores públicos (reemplaza la lista estática de “clubes asociados”).
6. **El equipo**: 3 tarjetas con foto, rol, licencia y bio; fallback de
   iniciales si la foto falla.
7. **Noticias & hitos**: la primera noticia se muestra como feature
   horizontal y el resto como lista lateral; estado vacío con mensaje.
8. **Contacto**: formulario `mailto` sobre panel navy con etiquetas
   accesibles, datos de dirección/correo/licencia y aclaración de que el
   formulario no envía datos por sí solo.
9. **Banda de cierre** crema con CTA “Conversemos” y bloque dorado diagonal.
10. **Footer** oscuro con logo claro y datos institucionales.

## Selección editorial

- El hero usa `César Dutra` por su foto de arquero y las primeras tarjetas
  priorizan a Daniela Acevedo, César Dutra, Bastián Escobar y Grettel Suazo.
  La selección está en `HERO_PLAYER_ID` y `FEATURED_PLAYER_IDS`; si algún
  jugador deja de estar en la vista pública, se completa con otros jugadores
  con foto.
- Las métricas son reales: cantidad de jugadores, con `club_contract_active`
  verdadero y años desde 2023.
- Enlaces profundos como `/#plantel` se resuelven después de cargar los datos.

## Fortalezas del rediseño

- Más energía visual: foto de acción, recortes diagonales, banda dorada y
  scoreboard, sin perder la paleta navy/dorado.
- La tipografía del hero mantiene la fuerza editorial de la opción A.
- Se eliminó el canvas de partículas y la duplicación de métricas.
- Las tarjetas de jugador tienen fallback de iniciales y foco de teclado.
- El plantel completo y los filtros siguen leyendo solo la vista pública.
- El marquee respeta `prefers-reduced-motion`; el resto de animaciones son
  transiciones de hover o zoom lento.
- Verificado sin overflow horizontal a 1440, 768 y 390 px.

## Pendientes y oportunidades

- El contacto sigue siendo `mailto`; no hay backend de envío.
- La última fila del plantel queda con dos tarjetas y dos espacios vacíos
  cuando hay 18 jugadores en “Todos”. Se podría agregar una tarjeta CTA
  “¿Eres el próximo?” cuando el conteo deje espacio.
- Las fotos reales tienen calidad y encuadre muy distintos. Un set nuevo de
  retratos verticales (3:4) mejoraría mucho la consistencia del grid.
- `HERO_PLAYER_ID` y `FEATURED_PLAYER_IDS` son una selección manual: hay que
  actualizarlos si cambian los destacados o se agregan campos de destacado en
  la base.
- El estado vacío de noticias y el de filtros están implementados, pero
  conviene revisarlos con datos reales cuando cambie el contenido.
- Si se agrega un backend de contacto, reemplazar el `mailto` manteniendo el
  mensaje de estado y la validación.

## Restricciones de datos

- Consultas actuales: `players_public_landing` y `noticias` con `visible=true`.
- Campos de jugador usados: `id, name, foto_url, position, club_name,
  club_contract_active, loan_club_name, loan_tipo, loan_club_origen`.
- Las fotos del equipo están en URLs públicas del bucket `player-media`.
- El logo claro local se generó a partir del logo de marca; si se actualiza el
  logo oficial, regenerar `public/logo-nfc-light.png`.
- No exponer RUT, contratos, documentos ni datos de `contact_info`.
