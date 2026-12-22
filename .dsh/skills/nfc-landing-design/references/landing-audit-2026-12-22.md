# Auditoría de la landing pública — 22-12-2026

Este documento describe el estado de la landing al crear la skill. Sirve como
punto de partida para futuros rediseños; actualízalo cuando la estructura
cambie de forma importante.

## Estructura actual (`src/pages/Landing.jsx`)

1. Hero a pantalla completa con canvas de partículas, título grande
   “NUEVA FÚTBOL CHILE SPA”, CTA “Ver jugadores” / “Contacto”, 3 métricas y
   sello de agente FIFA.
2. Banda de contadores animados (jugadores, con contrato, años de trayectoria)
   que repite las métricas del hero.
3. Plantel con filtros por posición y cards 3:4; usa
   `players_public_landing`.
4. “Clubes asociados” con una lista estática de 8 abreviaturas.
5. “El equipo” con 3 miembros y fotos desde `player-media`.
6. Contacto con formulario `mailto`, datos de dirección, correo y licencia.
7. Noticias públicas si existen (`Noticias publicView`).
8. Footer.

## Fortalezas

- Paleta e identidad reconocibles: navy + dorado + Bebas Neue.
- Las fotos de jugadores y el plantel son el centro visual correcto.
- Ya hay estado de carga, error y reintento; el formulario de contacto explica
  que abre el cliente de correo.
- La landing no expone datos privados: usa la vista pública curada.
- Los filtros por posición y el estado de contrato/cesión ya están modelados.

## Oportunidades de mejora

- **Duplicación:** las 3 métricas del hero se repiten en la banda de contadores;
  unificar en una sola prueba social más impactante.
- **Contraste:** abundantes textos con `rgba(255,255,255,0.3–0.5)` sobre navy;
  pueden ser difíciles de leer. Subir opacidad de textos informativos.
- **Estética de plantilla:** el canvas de partículas y los estilos inline
  dominan casi toda la página; da poco margen a un rediseño editorial limpio.
- **Club asociados:** la lista es estática y el término “asociados” puede
  sugerir una relación formal que no está verificada; revisar copy con el
  cliente.
- **Fotos del equipo:** si la URL falla, el `onError` solo oculta la imagen y
  deja un círculo vacío; debe quedar un fallback visible.
- **Noticias:** aparecen después del CTA de contacto; podrían ir antes para
  dar contexto y prueba antes del cierre.
- **Movimiento:** el canvas anima permanentemente y no consulta
  `prefers-reduced-motion`; en móvil conviene una versión más liviana o
  estática.
- **Accesibilidad:** revisar foco visible, contraste, targets táctiles y
  etiquetas semánticas de secciones y botones.
- **Mantenibilidad:** el archivo concentra datos, lógica, animaciones y casi
  todo el estilo inline. Extraer componentes y tokens CSS cuando se rediseñe.

## Restricciones de datos

- Consultas actuales: `players_public_landing` y `noticias` con `visible=true`.
- Campos de jugador usados: `id, name, foto_url, position, club_name,
  club_contract_active, loan_club_name, loan_tipo, loan_club_origen`.
- Las fotos del equipo están en URLs públicas del bucket `player-media`.
- No hay backend de contacto: `handleContact` abre `mailto`.

## Preguntas para un rediseño

1. ¿El objetivo principal es captar jugadores/familias, clubes o marcas?
2. ¿Se mantiene la estética oscura o se explora una versión editorial clara
   con navy y dorado?
3. ¿Hay fotos nuevas de jugadores/equipo o solo las que están en Supabase?
4. ¿Se puede reescribir la lista de clubes y la sección de equipo con
   información verificada?
5. ¿Se agregará un formulario real con backend o se mantiene `mailto`?
