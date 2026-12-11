// Datos del juego: personajes, etapas del pipeline y frases. Se carga antes de game.js.

// Sprites de personajes (SVG en assets/characters). size: alto en píxeles dentro del juego.
const SPRITES = {
  mariquita: 'assets/characters/mariquita.svg',
  scrumMaster: 'assets/characters/scrum-master.svg',
  analista: 'assets/characters/analista.svg',
  bug: 'assets/characters/bug.svg',
  gestion: 'assets/characters/gestion-it.svg',
};

const CHARACTERS = [
  { sprite: SPRITES.mariquita, name: 'Mari, la mariquita QA', role: 'Protagonista', desc: 'Automatiza pruebas y corre hacia producción: salta lo que rompe y junta releases.' },
  { sprite: SPRITES.scrumMaster, name: 'Scrum Master', role: 'Aliado', desc: 'Hace la daily, pregunta cuánto falta y saca los impedimentos que le escalás.' },
  { sprite: SPRITES.gestion, name: 'Gestión IT', role: 'Power-up', desc: 'Las chicas de Gestión IT te vuelven invulnerable por 10 s.' },
  { sprite: SPRITES.analista, name: 'Analista funcional', role: 'Obstáculo en UAT', desc: 'Pide evidencias y frena todo si cambió el requerimiento.' },
  { sprite: SPRITES.bug, name: 'El Bug', role: 'Obstáculo en QA', desc: 'Aparece justo antes de la demo. Saltalo o es rollback.' },
];
// Para agregar una etapa, sumá un objeto acá: el motor no necesita cambios.
// untilProgress: fracción del sprint (0..1) en la que termina la etapa.

const STAGES = [
  {
    name: 'DEV',
    color: '#2e7d32',
    untilProgress: 0.3,
    obstacles: [
      { emoji: '💥', label: 'Conflicto de merge' },
      { emoji: '🔥', label: 'Build roto' },
    ],
  },
  {
    name: 'QA',
    color: '#1565c0',
    untilProgress: 0.6,
    obstacles: [
      { emoji: '🐛', label: 'Bug', sprite: SPRITES.bug, size: 58 },
      { emoji: '🎲', label: 'Test inestable' },
    ],
  },
  {
    name: 'UAT',
    color: '#e65100',
    untilProgress: 0.85,
    obstacles: [
      { emoji: '📋', label: 'Falta evidencia', sprite: SPRITES.analista, size: 92 },
      { emoji: '📋', label: 'Cambió el requerimiento', sprite: SPRITES.analista, size: 92 },
      { emoji: '🔴', label: 'Claro pide un cambio' },
    ],
  },
  {
    name: 'PROD',
    color: '#c62828',
    untilProgress: 1,
    obstacles: [
      { emoji: '🚨', label: 'Incidente' },
      { emoji: '🔒', label: 'Falta aprobación' },
    ],
  },
];

// Coleccionables y power-ups. height indica cómo se agarran:
//   any: se agarran siempre al pasar · ground: en el suelo (saltá para esquivarlos)
//   air: en el aire (saltá para agarrarlos). fromDay: desde qué día aparecen.
const ITEMS = {
  release: { emoji: '🚀', label: 'Release', height: 'any', weight: 8, desc: 'Va a la mochila: puntos y bonus al final' },
  gestion: { emoji: '👩', sprite: SPRITES.gestion, size: 78, label: 'Gestión IT', height: 'any', weight: 2, desc: 'Invulnerable por 10 s' },
  hotfix: { emoji: '⚡', label: 'Hotfix', height: 'ground', weight: 3, desc: 'Puntos rápidos, pero suma deuda técnica' },
  refactor: { emoji: '🧹', label: 'Refactor', height: 'air', weight: 2, desc: 'Baja la deuda técnica' },
  pipeline: { emoji: '✅', label: 'Pipeline verde', height: 'air', weight: 2, desc: 'Escudo: frena un choque' },
  cafe: { emoji: '☕', label: 'Café', height: 'air', weight: 2, desc: '8 s más rápido y x3 puntos por tiempo' },
  pair: { emoji: '👥', label: 'Pair programming', height: 'air', weight: 2, desc: '10 s con puntos x2' },
  scope: { emoji: '📌', label: 'Historia urgente', height: 'ground', weight: 2, fromDay: 2, desc: 'Sube la meta del sprint: esquivala' },
};

// Impedimento: no se puede saltar. Hay que escalarlo (tecla E o botón) para que el Scrum Master lo saque.
const BLOCKER = { emoji: '🧱', label: 'Bloqueado por otro equipo' };

// Logros. check(run, stats) recibe el resumen del sprint que terminó y las
// estadísticas acumuladas (ya actualizadas con ese sprint).
const ACHIEVEMENTS = [
  { id: 'first-deploy', emoji: '🚀', name: 'Primer Deploy', desc: 'Ganá un sprint', check: run => run.success },
  { id: 'release-master', emoji: '🎒', name: 'Release Master', desc: 'Juntá 15 releases en un sprint', check: run => run.releases >= 15 },
  { id: 'sprint-hero', emoji: '🦸', name: 'Sprint Hero', desc: 'Ganá esquivando 25 obstáculos o más', check: run => run.success && run.jumped >= 25 },
  { id: 'no-rollback', emoji: '🔁', name: 'Sin Rollback', desc: 'Ganá 3 sprints seguidos', check: (run, stats) => stats.streak >= 3 },
  { id: 'gestion-mvp', emoji: '👩', name: 'Gestión IT MVP', desc: 'Usá a Gestión IT 3 veces en un sprint', check: run => run.rescues >= 3 },
  { id: 'collector', emoji: '📦', name: 'Coleccionista de Releases', desc: 'Juntá 100 releases entre todas las partidas', check: (run, stats) => stats.totalReleases >= 100 },
  { id: 'zero-debt', emoji: '🧹', name: 'Cero deuda técnica', desc: 'Ganá con 0% de deuda', check: run => run.success && run.debt === 0 },
  { id: 'unblocker', emoji: '🚩', name: 'Desbloqueador', desc: 'Escalá 3 impedimentos en un sprint', check: run => run.escalations >= 3 },
  { id: 'scope-survivor', emoji: '📌', name: '¿Y esto también?', desc: 'Ganá aunque entren 2 historias urgentes', check: run => run.success && run.scopeAdds >= 2 },
  { id: 'friday-deploy', emoji: '🍺', name: 'Deploy un viernes', desc: 'Ganá un sprint un viernes… y sobreviví', check: run => run.success && run.weekday === 5 },
];

const DAILY_MESSAGES = [
  'Daily: ¿Qué hiciste ayer?',
  'Daily: ¿Qué vas a hacer hoy?',
  'Daily: ¿Tenés algún impedimento?',
];

const SM_MESSAGES = [
  '¿Cuánto falta?',
  '¿Ya está el OK?',
  '¿Llegamos a PROD?',
  '¿Sale hoy?',
  '¿Lo cerramos en este sprint?',
];
