const CONFIG = {
  initialSpeed: 7,
  speedIncrement: 0.05,
  frameUnitMs: 20,
  // Tope del delta por frame: evita que un frame lento haga "atravesar" obstáculos.
  maxFrameDeltaMs: 50,
  spawnIntervalMs: 1800,
  scoreTickMs: 1000,
  scorePerTick: 10,
  sprintDays: 10,
  dayMs: 10000,
  releaseScore: 50,
  releaseBonus: 100,
  obstacleJumpScore: 10,
  initialGoalScore: 1500,
  noteDurationMs: 2500,
  // Pausa con el choque congelado en pantalla antes de mostrar la Sprint Review.
  crashPauseMs: 1300,
  collisionMinX: 70,
  collisionMaxX: 145,
  // Por debajo de esta altura la mariquita está "en el suelo" (choca / agarra ítems de suelo).
  groundHitMaxBottom: 90,
  // Desde esta altura agarra los ítems del aire.
  airMinBottom: 130,
  despawnX: -50,
  smSpeedPxPerMs: 0.3,
  // Pesos de aparición (los de los ítems están en data.js).
  obstacleWeight: 16,
  blockerWeight: 2,
  blockerFromStage: 1,
  // Deuda técnica (0..100): a más deuda, aparecen cosas más seguido.
  hotfixScore: 30,
  hotfixDebt: 20,
  refactorDebtRelief: 30,
  debtMaxSpawnReduction: 0.4,
  highDebt: 50,
  // Power-ups.
  superModeDurationMs: 10000,
  cafeDurationMs: 8000,
  cafeSpeedFactor: 1.4,
  cafeTickMultiplier: 3,
  pairDurationMs: 10000,
  pairMultiplier: 2,
  maxShields: 2,
  scopeGoalIncrease: 300,
};

const SPRINT_MS = CONFIG.sprintDays * CONFIG.dayMs;

const game = document.getElementById('game');
const bug = document.getElementById('ladybug');
const sm = document.getElementById('sm');
const scoreEl = document.getElementById('score');
const relEl = document.getElementById('releases');
const debtEl = document.getElementById('debt');
const goalEl = document.getElementById('goal');
const dayEl = document.getElementById('day');
const stageEl = document.getElementById('stage');
const progressEl = document.getElementById('progress');
const progressFill = document.getElementById('progress-fill');
const powersEl = document.getElementById('powers');
const highscoreEl = document.getElementById('highscore');
const msg = document.getElementById('msg');
const menu = document.getElementById('menu');
const legend = document.getElementById('legend');
const startBtn = document.getElementById('start');
const playerInput = document.getElementById('player-name');
const menuMain = document.getElementById('menu-main');
const menuPanel = document.getElementById('menu-panel');
const panelTitle = document.getElementById('panel-title');
const panelList = document.getElementById('panel-list');
const smText = document.getElementById('sm-text');
const showCharactersBtn = document.getElementById('show-characters');
const showRankingBtn = document.getElementById('show-ranking');
const showAchievementsBtn = document.getElementById('show-achievements');
const panelBackBtn = document.getElementById('panel-back');
const escalateBtn = document.getElementById('escalate');
const review = document.getElementById('review');
const reviewTitle = document.getElementById('review-title');
const reviewStats = document.getElementById('review-stats');
const retroGood = document.getElementById('retro-good');
const retroImprove = document.getElementById('retro-improve');
const reviewRank = document.getElementById('review-rank');
const reviewAchievements = document.getElementById('review-achievements');
const restartBtn = document.getElementById('restart');
const toMenuBtn = document.getElementById('to-menu');

let state = { run: false };
let entities = [];
let noteTimer = null;
let rafId = null;
let crashTimer = null;

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function weightedPick(options) {
  const total = options.reduce((sum, o) => sum + o.weight, 0);
  let r = Math.random() * total;
  for (const option of options) {
    r -= option.weight;
    if (r < 0) return option;
  }
  return options[options.length - 1];
}

function plural(n, singular, pluralForm) {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

function formatDate(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('es-AR');
}

function renderHighscore() {
  highscoreEl.textContent = '🏆 Mejor: ' + loadHighscore();
}

function note(text) {
  clearTimeout(noteTimer);
  msg.textContent = text;
  noteTimer = setTimeout(() => { msg.textContent = ''; }, CONFIG.noteDurationMs);
}

function clearNote() {
  clearTimeout(noteTimer);
  msg.textContent = '';
}

// ---------- HUD ----------

function currentStage() {
  return STAGES[state.stageIndex];
}

function renderScore() {
  scoreEl.textContent = 'Puntaje: ' + state.score;
}

function renderReleases() {
  relEl.textContent = '🎒 Releases: ' + state.releases;
}

function renderDebt() {
  debtEl.textContent = `🧱 Deuda: ${state.debt}%`;
  debtEl.classList.toggle('high', state.debt >= CONFIG.highDebt);
}

function renderGoal() {
  goalEl.textContent = '🎯 Meta: ' + state.goalScore;
}

function renderDay() {
  dayEl.textContent = `📅 Día ${state.day}/${CONFIG.sprintDays}`;
}

function renderStage() {
  const stage = currentStage();
  stageEl.textContent = stage.name;
  stageEl.style.background = stage.color;
  progressFill.style.background = stage.color;
}

function renderProgress() {
  const percent = Math.min(state.elapsedMs / SPRINT_MS, 1) * 100;
  progressFill.style.width = percent + '%';
  progressEl.setAttribute('aria-valuenow', String(Math.round(percent)));
}

function renderPowers() {
  const { effects } = state;
  const parts = [];
  if (state.shields > 0) parts.push('🛡️x' + state.shields);
  if (effects.super > 0) parts.push('👩 ' + Math.ceil(effects.super / 1000) + 's');
  if (effects.cafe > 0) parts.push('☕ ' + Math.ceil(effects.cafe / 1000) + 's');
  if (effects.pair > 0) parts.push('👥 ' + Math.ceil(effects.pair / 1000) + 's');
  const text = parts.join('  ');
  if (powersEl.textContent !== text) powersEl.textContent = text;
}

// Imagen de personaje; si el SVG no carga, muestra el emoji de respaldo.
function makeSprite(src, fallbackEmoji, height) {
  const img = document.createElement('img');
  img.className = 'sprite';
  img.src = src;
  img.alt = '';
  img.draggable = false;
  if (height) img.style.height = height + 'px';
  img.addEventListener('error', () => img.replaceWith(fallbackEmoji), { once: true });
  return img;
}

// Fila tipo tarjeta: ícono (emoji o sprite), título, detalle y un dato a la derecha (opcional).
function makeRow({ icon, sprite = null, title, detail = '', extra = '', className = '' }) {
  const li = document.createElement('li');
  li.className = ('row ' + className).trim();
  const iconEl = document.createElement('span');
  iconEl.className = 'row-icon';
  if (sprite) iconEl.append(makeSprite(sprite, icon));
  else iconEl.textContent = icon;
  const textEl = document.createElement('div');
  textEl.className = 'row-text';
  const titleEl = document.createElement('strong');
  titleEl.className = 'row-title';
  titleEl.textContent = title;
  textEl.append(titleEl);
  if (detail) {
    const detailEl = document.createElement('span');
    detailEl.className = 'row-detail';
    detailEl.textContent = detail;
    textEl.append(detailEl);
  }
  li.append(iconEl, textEl);
  if (extra) {
    const extraEl = document.createElement('span');
    extraEl.className = 'row-extra';
    extraEl.textContent = extra;
    li.append(extraEl);
  }
  return li;
}

const HEIGHT_TAGS = { ground: '⬇ suelo', air: '⬆ aire', any: '' };

function renderLegend() {
  legend.replaceChildren(
    ...Object.values(ITEMS).map(item => makeRow({
      icon: item.emoji,
      sprite: item.sprite,
      title: item.label,
      detail: item.desc,
      extra: HEIGHT_TAGS[item.height],
    })),
    makeRow({ icon: BLOCKER.emoji, title: 'Impedimento', detail: 'No se salta: escalalo con E o 🚩' }),
  );
}

// ---------- Puntaje ----------

function addScore(points) {
  const multiplier = state.effects.pair > 0 ? CONFIG.pairMultiplier : 1;
  state.score += points * multiplier;
  renderScore();
}

// ---------- Scrum Master ----------

function walkSm(text) {
  smText.textContent = text;
  sm.hidden = false;
  state.smX = game.clientWidth;
  sm.style.left = state.smX + 'px';
}

function hideSm() {
  sm.hidden = true;
  state.smX = null;
}

function updateSm(dt) {
  if (state.smX === null) return;
  state.smX -= CONFIG.smSpeedPxPerMs * dt;
  sm.style.left = state.smX + 'px';
  if (state.smX < -sm.offsetWidth) hideSm();
}

// ---------- Sprint: días y etapas ----------

function stageIndexFor(progress) {
  const index = STAGES.findIndex(stage => progress < stage.untilProgress);
  return index === -1 ? STAGES.length - 1 : index;
}

function startDay() {
  renderDay();
  walkSm(pickRandom(DAILY_MESSAGES));
}

function updateSprint(dt) {
  state.elapsedMs += dt;
  if (state.elapsedMs >= SPRINT_MS) {
    renderProgress();
    finishSprint(true);
    return;
  }

  const day = Math.floor(state.elapsedMs / CONFIG.dayMs) + 1;
  if (day !== state.day) {
    state.day = day;
    startDay();
    note(`☀️ Día ${day}`);
  }

  // A mitad de cada día el Scrum Master vuelve a preguntar.
  const msIntoDay = state.elapsedMs - (day - 1) * CONFIG.dayMs;
  if (msIntoDay >= CONFIG.dayMs / 2 && state.pressureDay !== day) {
    state.pressureDay = day;
    walkSm(pickRandom(SM_MESSAGES));
  }

  const stageIndex = stageIndexFor(state.elapsedMs / SPRINT_MS);
  if (stageIndex !== state.stageIndex) {
    state.stageIndex = stageIndex;
    state.maxStageIndex = Math.max(state.maxStageIndex, stageIndex);
    renderStage();
    note('🔀 Pasamos a ' + currentStage().name);
  }

  renderProgress();
}

// ---------- Efectos temporales ----------

function updateEffects(dt) {
  const { effects } = state;
  for (const key of Object.keys(effects)) {
    effects[key] = Math.max(0, effects[key] - dt);
  }
  bug.classList.toggle('super', effects.super > 0);
  renderPowers();
}

function applyItem(id) {
  switch (id) {
    case 'release':
      state.releases++;
      renderReleases();
      addScore(CONFIG.releaseScore);
      break;
    case 'gestion':
      state.effects.super = CONFIG.superModeDurationMs;
      state.rescues++;
      note('Chicas de IT al rescate');
      break;
    case 'hotfix':
      state.hotfixes++;
      state.debt = Math.min(100, state.debt + CONFIG.hotfixDebt);
      renderDebt();
      addScore(CONFIG.hotfixScore);
      note('⚡ Hotfix: +puntos, +deuda técnica');
      break;
    case 'refactor':
      state.refactors++;
      state.debt = Math.max(0, state.debt - CONFIG.refactorDebtRelief);
      renderDebt();
      note('🧹 Refactor: baja la deuda');
      break;
    case 'pipeline':
      state.shields = Math.min(CONFIG.maxShields, state.shields + 1);
      note('✅ Pipeline verde: escudo activado');
      break;
    case 'cafe':
      state.effects.cafe = CONFIG.cafeDurationMs;
      note('☕ Café: más rápido, más puntos');
      break;
    case 'pair':
      state.effects.pair = CONFIG.pairDurationMs;
      note('👥 Pair programming: puntos x2');
      break;
    case 'scope':
      state.scopeAdds++;
      state.goalScore += CONFIG.scopeGoalIncrease;
      renderGoal();
      note(`📌 Historia urgente: meta +${CONFIG.scopeGoalIncrease}`);
      walkSm('¿Esto entra en el sprint, no?');
      break;
  }
}

// ---------- Entidades ----------

function jump() {
  if (!state.run) return;
  if (!bug.classList.contains('jump')) {
    bug.classList.add('jump');
  }
}

function bugBottom() {
  return parseInt(getComputedStyle(bug).bottom, 10);
}

function canTouch(height) {
  const bottom = bugBottom();
  if (height === 'ground') return bottom < CONFIG.groundHitMaxBottom;
  if (height === 'air') return bottom >= CONFIG.airMinBottom;
  return true;
}

function hasBlocker() {
  return entities.some(e => e.kind === 'blocker');
}

function spawnOptions() {
  const options = [{ kind: 'obstacle', weight: CONFIG.obstacleWeight }];
  if (state.stageIndex >= CONFIG.blockerFromStage && !hasBlocker()) {
    options.push({ kind: 'blocker', weight: CONFIG.blockerWeight });
  }
  for (const [id, item] of Object.entries(ITEMS)) {
    if (!item.fromDay || state.day >= item.fromDay) {
      options.push({ kind: 'item', id, weight: item.weight });
    }
  }
  return options;
}

// visual: { emoji, sprite?, size? } — usa el sprite si hay, si no el emoji.
function createEntityEl(visual, label, className) {
  const el = document.createElement('div');
  el.className = 'entity ' + className;
  const caption = document.createElement('span');
  caption.className = 'caption';
  caption.textContent = label;
  el.append(caption, visual.sprite ? makeSprite(visual.sprite, visual.emoji, visual.size) : visual.emoji);
  return el;
}

function spawnEntity() {
  const pick = weightedPick(spawnOptions());
  let entity;

  if (pick.kind === 'obstacle') {
    const obstacle = pickRandom(currentStage().obstacles);
    entity = { kind: 'obstacle', label: obstacle.label, el: createEntityEl(obstacle, obstacle.label, 'obstacle') };
  } else if (pick.kind === 'blocker') {
    entity = { kind: 'blocker', label: BLOCKER.label, el: createEntityEl(BLOCKER, BLOCKER.label, 'blocker') };
    escalateBtn.hidden = false;
    note('🧱 Impedimento: apretá E para escalar');
  } else {
    const item = ITEMS[pick.id];
    entity = { kind: 'item', id: pick.id, label: item.label, el: createEntityEl(item, item.label, 'item ' + item.height) };
  }

  entity.x = game.clientWidth;
  entity.stage = currentStage().name;
  entity.passed = false;
  entity.el.style.left = entity.x + 'px';
  game.appendChild(entity.el);
  entities.push(entity);
}

function removeEntity(entity) {
  entity.el.remove();
  entities.splice(entities.indexOf(entity), 1);
  if (entity.kind === 'blocker' && !hasBlocker()) escalateBtn.hidden = true;
}

function escalate() {
  if (!state.run) return;
  const blocker = entities.find(e => e.kind === 'blocker');
  if (!blocker) return;
  removeEntity(blocker);
  state.escalations++;
  walkSm('Lo destrabo yo 💪');
  note('🚩 Escalado: el Scrum Master sacó el impedimento');
}

// Un choque: lo frena el superpoder o el escudo; si no, se pierde.
// ---------- Efectos de choque ----------

// Muestra un emoji que aparece en un punto de la escena y se desvanece.
// persistent: queda en pantalla (se limpia al reiniciar).
function spawnBurst(emoji, x, bottom, className = '') {
  const el = document.createElement('div');
  el.className = ('burst ' + className).trim();
  el.textContent = emoji;
  el.style.left = x + 'px';
  el.style.bottom = bottom + 'px';
  if (!className.includes('persistent')) {
    el.addEventListener('animationend', () => el.remove(), { once: true });
  }
  game.appendChild(el);
  return el;
}

function flashBug(className) {
  bug.classList.remove('absorb-shield', 'absorb-super');
  void bug.offsetWidth; // reinicia la animación si ya estaba
  bug.classList.add(className);
}

// Choque que se frena (escudo o superpoder): destello y emoji, el juego sigue.
function showAbsorb(entity, emoji, className) {
  spawnBurst(emoji, entity.x + 20, bugBottom() + 30, className);
  flashBug(className === 'shield' ? 'absorb-shield' : 'absorb-super');
}

// Choque que hace perder: congela la escena y marca bien qué pasó.
function showCrash(entity) {
  bug.style.animationPlayState = 'paused';
  bug.classList.add('hit');
  entity.el.classList.add('crashed');
  // 💥 en el punto de contacto (frente de Mari) y 💫 sobre su cabeza.
  const ground = bugBottom();
  spawnBurst('💥', Math.min(entity.x, 150), ground + 30, 'crash persistent');
  spawnBurst('💫', 95, ground + 80, 'dizzy persistent');
  const flash = document.createElement('div');
  flash.className = 'impact-flash';
  game.appendChild(flash);
  game.classList.remove('shake');
  void game.offsetWidth;
  game.classList.add('shake');
}

function clearCrash() {
  clearTimeout(crashTimer);
  crashTimer = null;
  game.classList.remove('shake');
  game.querySelectorAll('.burst, .impact-flash').forEach(el => el.remove());
  bug.classList.remove('hit', 'absorb-shield', 'absorb-super');
  bug.style.animationPlayState = '';
}

function absorbOrLose(entity) {
  if (state.effects.super > 0) {
    // El superpoder lo deja pasar, pero el problema sigue ahí.
    state.escaped++;
    showAbsorb(entity, '✨', 'super');
    return true;
  }
  if (state.shields > 0) {
    state.shields--;
    state.shieldBlocks++;
    showAbsorb(entity, '🛡️', 'shield');
    note('✅ El pipeline frenó: ' + entity.label);
    return true;
  }
  finishSprint(false, entity);
  return false;
}

// Devuelve true si la entidad se consume y hay que sacarla de pantalla.
function handleHit(entity) {
  if (entity.kind === 'item') {
    if (!canTouch(ITEMS[entity.id].height)) return false;
    applyItem(entity.id);
    return true;
  }
  if (entity.kind === 'obstacle' && bugBottom() >= CONFIG.groundHitMaxBottom) return false;
  return absorbOrLose(entity);
}

function moveEntities(dt) {
  const speed = state.effects.cafe > 0 ? state.speed * CONFIG.cafeSpeedFactor : state.speed;
  const step = speed * (dt / CONFIG.frameUnitMs);

  for (let i = entities.length - 1; i >= 0; i--) {
    const entity = entities[i];
    entity.x -= step;
    entity.el.style.left = entity.x + 'px';

    if (entity.x < CONFIG.collisionMaxX && entity.x > CONFIG.collisionMinX) {
      if (handleHit(entity)) {
        removeEntity(entity);
        continue;
      }
      if (!state.run) return;
    }

    if (entity.kind === 'obstacle' && !entity.passed && entity.x <= CONFIG.collisionMinX) {
      entity.passed = true;
      state.jumped++;
      addScore(CONFIG.obstacleJumpScore);
    }

    if (entity.x < CONFIG.despawnX) removeEntity(entity);
  }
}

function currentSpawnIntervalMs() {
  return CONFIG.spawnIntervalMs * (1 - CONFIG.debtMaxSpawnReduction * state.debt / 100);
}

// Spawn y puntaje se acumulan con el tiempo de juego (no con setInterval),
// así se pausan solos cuando la pestaña queda oculta y rAF se detiene.
function updateTimers(dt) {
  state.spawnAccMs += dt;
  const spawnInterval = currentSpawnIntervalMs();
  while (state.spawnAccMs >= spawnInterval) {
    state.spawnAccMs -= spawnInterval;
    spawnEntity();
  }

  state.scoreAccMs += dt;
  while (state.scoreAccMs >= CONFIG.scoreTickMs) {
    state.scoreAccMs -= CONFIG.scoreTickMs;
    state.speed += CONFIG.speedIncrement;
    const tickMultiplier = state.effects.cafe > 0 ? CONFIG.cafeTickMultiplier : 1;
    addScore(CONFIG.scorePerTick * tickMultiplier);
  }
}

function tick(now) {
  if (!state.run) return;
  const rawDt = state.lastFrame ? now - state.lastFrame : CONFIG.frameUnitMs;
  const dt = Math.min(rawDt, CONFIG.maxFrameDeltaMs);
  state.lastFrame = now;

  updateSprint(dt);
  if (!state.run) return;
  updateEffects(dt);
  updateSm(dt);
  moveEntities(dt);
  if (!state.run) return;
  updateTimers(dt);

  rafId = requestAnimationFrame(tick);
}

// ---------- Sprint Review ----------

function fillList(list, items) {
  list.replaceChildren(...items.map(text => {
    const li = document.createElement('li');
    li.textContent = text;
    return li;
  }));
}

function makeStat(label, value, sub = '', highlight = false) {
  const li = document.createElement('li');
  li.className = highlight ? 'stat highlight' : 'stat';
  const parts = [['stat-label', label], ['stat-value', String(value)]];
  if (sub) parts.push(['stat-sub', sub]);
  li.append(...parts.map(([className, text]) => {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = text;
    return span;
  }));
  return li;
}

function buildRetro(result) {
  const good = [];
  const improve = [];

  if (result.success) good.push('Llegamos a PRODUCCIÓN 🚀');
  if (state.releases >= 10) good.push(`Entregamos ${state.releases} releases`);
  if (state.jumped >= 10) good.push(`Esquivamos ${state.jumped} obstáculos`);
  if (state.escalations > 0) good.push(`Escalamos ${plural(state.escalations, 'impedimento', 'impedimentos')} a tiempo`);
  if (state.shieldBlocks > 0) good.push(`El pipeline verde frenó ${plural(state.shieldBlocks, 'problema', 'problemas')}`);
  if (state.debt === 0 && state.elapsedMs >= CONFIG.dayMs) good.push('Terminamos sin deuda técnica');
  if (state.rescues > 0) good.push(`Gestión IT nos rescató ${plural(state.rescues, 'vez', 'veces')}`);
  if (good.length === 0) good.push('Arrancamos el sprint con ganas 😅');

  if (result.hitEntity) improve.push(`Chocamos con "${result.hitEntity.label}" en ${result.hitEntity.stage}`);
  if (result.reachedGoal && !result.success) {
    improve.push(`No alcanzamos la meta (${result.total}/${state.goalScore})`);
  }
  if (state.debt >= CONFIG.highDebt) improve.push(`Deuda técnica alta (${state.debt}%)`);
  if (state.hotfixes >= 3) improve.push(`Metimos ${state.hotfixes} hotfixes`);
  if (state.scopeAdds > 0) {
    improve.push(`Entró alcance nuevo ${plural(state.scopeAdds, 'vez', 'veces')} (meta +${state.scopeAdds * CONFIG.scopeGoalIncrease})`);
  }
  if (state.escaped > 0) {
    improve.push(`${plural(state.escaped, 'problema pasó', 'problemas pasaron')} con el superpoder, sin resolverse`);
  }
  if (state.releases < 5) improve.push('Pocos releases en la mochila');
  if (improve.length === 0) improve.push('Nada: sprint perfecto 🎉');

  return { good, improve };
}

function showReview(result) {
  reviewTitle.textContent = result.success
    ? '🚀 DEPLOY EXITOSO'
    : result.reachedGoal ? '📋 ROLLBACK A QA' : '📋 ¡Soliciten rollback!';

  reviewStats.replaceChildren(
    makeStat('📅 Día', `${state.day}/${CONFIG.sprintDays}`),
    makeStat('🔀 Etapa', STAGES[state.maxStageIndex].name),
    makeStat('🎒 Releases', state.releases),
    makeStat('🦘 Esquivados', state.jumped),
    makeStat('🧱 Deuda', `${state.debt}%`),
    makeStat('🏁 Total', result.total, `${state.score} + bonus ${state.releases * CONFIG.releaseBonus} · meta ${state.goalScore}`, true),
  );

  const retro = buildRetro(result);
  fillList(retroGood, retro.good);
  fillList(retroImprove, retro.improve);

  reviewRank.textContent = result.rankPosition
    ? `🏆 ${result.playerName} quedó #${result.rankPosition} en el ranking`
    : `🏆 No entraste al top ${RANKING_SIZE} del ranking`;
  reviewAchievements.hidden = result.newAchievements.length === 0;
  const achievementNames = result.newAchievements.map(a => `${a.emoji} ${a.name}`);
  fillList(reviewAchievements, achievementNames.length > 0
    ? [`🏅 ${achievementNames.length === 1 ? 'Logro nuevo' : 'Logros nuevos'}: ${achievementNames.join(' · ')}`]
    : []);

  review.hidden = false;
  restartBtn.focus();
}

function finishSprint(reachedGoal, hitEntity = null) {
  state.run = false;
  cancelAnimationFrame(rafId);
  clearNote();
  hideSm();
  escalateBtn.hidden = true;

  const total = state.score + state.releases * CONFIG.releaseBonus;
  const success = reachedGoal && total >= state.goalScore;
  const now = new Date();
  const run = {
    success,
    total,
    releases: state.releases,
    jumped: state.jumped,
    debt: state.debt,
    rescues: state.rescues,
    escalations: state.escalations,
    scopeAdds: state.scopeAdds,
    weekday: now.getDay(),
  };

  saveHighscoreIfBetter(total);
  renderHighscore();
  const stats = recordSprintStats(run);
  const newAchievements = unlockAchievements(run, stats);
  const rankPosition = addToRanking({
    name: state.playerName,
    total,
    releases: state.releases,
    result: success ? 'deploy' : 'rollback',
    stage: STAGES[state.maxStageIndex].name,
    date: now.toISOString(),
  });

  const result = { reachedGoal, success, total, hitEntity, rankPosition, newAchievements, playerName: state.playerName };
  if (hitEntity) {
    showCrash(hitEntity);
    msg.textContent = `💥 ¡Choque con "${hitEntity.label}"!`;
    crashTimer = setTimeout(() => showReview(result), CONFIG.crashPauseMs);
  } else {
    showReview(result);
  }
}

// ---------- Menú: ranking y logros ----------

function showMenuMain() {
  clearCrash();
  menuPanel.hidden = true;
  menuMain.hidden = false;
  menu.hidden = false;
  review.hidden = true;
}

function showPanel(title, rows, emptyText) {
  panelTitle.textContent = title;
  panelList.replaceChildren(...(rows.length > 0 ? rows : [makeRow({ icon: '📭', title: emptyText, className: 'empty' })]));
  menuMain.hidden = true;
  menuPanel.hidden = false;
  panelBackBtn.focus();
}

function showCharacters() {
  const rows = CHARACTERS.map(c => makeRow({
    icon: '🙂',
    sprite: c.sprite,
    title: c.name,
    detail: c.desc,
    extra: c.role,
    className: 'character',
  }));
  showPanel('🎭 Personajes', rows, '');
}

function showRanking() {
  const medals = ['🥇', '🥈', '🥉'];
  const rows = loadRanking().map((entry, i) => makeRow({
    icon: medals[i] || `#${i + 1}`,
    title: entry.name,
    detail: `${entry.result === 'deploy' ? '🚀 Deploy' : '📋 Rollback'} · 🎒 ${entry.releases} releases · ${formatDate(entry.date)}`,
    extra: String(entry.total),
  }));
  showPanel(`🏆 Ranking (top ${RANKING_SIZE})`, rows, 'Todavía no hay sprints en el ranking');
}

function showAchievements() {
  const unlocked = loadUnlockedAchievements();
  const count = ACHIEVEMENTS.filter(a => unlocked[a.id]).length;
  const rows = ACHIEVEMENTS.map(a => makeRow({
    icon: unlocked[a.id] ? a.emoji : '🔒',
    title: a.name,
    detail: a.desc,
    extra: unlocked[a.id] ? formatDate(unlocked[a.id]) : '',
    className: unlocked[a.id] ? '' : 'locked',
  }));
  showPanel(`🏅 Logros (${count}/${ACHIEVEMENTS.length})`, rows, '');
}

// ---------- Inicio y reinicio ----------

function clearEntities() {
  entities.forEach(e => e.el.remove());
  entities = [];
}

function startGame() {
  const playerName = cleanPlayerName(playerInput.value);
  savePlayerName(playerName);
  playerInput.value = playerName;
  menu.hidden = true;
  resetGame(playerName);
}

function resetGame(playerName) {
  cancelAnimationFrame(rafId);
  clearCrash();
  clearEntities();
  state = {
    run: true,
    playerName,
    score: 0,
    releases: 0,
    jumped: 0,
    escaped: 0,
    rescues: 0,
    debt: 0,
    hotfixes: 0,
    refactors: 0,
    shields: 0,
    shieldBlocks: 0,
    escalations: 0,
    scopeAdds: 0,
    goalScore: CONFIG.initialGoalScore,
    effects: { super: 0, cafe: 0, pair: 0 },
    speed: CONFIG.initialSpeed,
    elapsedMs: 0,
    day: 1,
    pressureDay: null,
    stageIndex: 0,
    maxStageIndex: 0,
    smX: null,
    lastFrame: 0,
    spawnAccMs: 0,
    scoreAccMs: 0,
  };
  review.hidden = true;
  escalateBtn.hidden = true;
  bug.classList.remove('super', 'jump');
  renderScore();
  renderReleases();
  renderDebt();
  renderGoal();
  renderStage();
  renderProgress();
  renderPowers();
  renderHighscore();
  startDay();

  rafId = requestAnimationFrame(tick);
  note('☀️ Día 1 — Objetivo: llegar a PRODUCCIÓN');
}

// Los clicks y toques sobre botones, el menú o la Sprint Review no son saltos,
// y en táctil no hay que bloquear el click que el navegador sintetiza para el botón.
function isUiTarget(target) {
  return target instanceof Element && target.closest('button, #menu, #review') !== null;
}

// Solo la animación del salto (no las de destello del sprite, que también burbujean hasta acá).
bug.addEventListener('animationend', e => {
  if (e.target === bug && e.animationName === 'j') bug.classList.remove('jump');
});

document.addEventListener('keydown', e => {
  // Mientras se escribe el nombre, las teclas no son controles del juego.
  if (e.target instanceof HTMLInputElement) {
    if (e.key === 'Enter') startGame();
    return;
  }
  if (e.code === 'Space' || e.code === 'ArrowUp') {
    e.preventDefault();
    jump();
  } else if (e.code === 'KeyE') {
    escalate();
  }
});
game.addEventListener('click', e => {
  if (isUiTarget(e.target)) return;
  jump();
});
game.addEventListener('touchstart', e => {
  if (isUiTarget(e.target)) return;
  e.preventDefault();
  jump();
}, { passive: false });
startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', startGame);
escalateBtn.addEventListener('click', escalate);
toMenuBtn.addEventListener('click', showMenuMain);
showCharactersBtn.addEventListener('click', showCharacters);
showRankingBtn.addEventListener('click', showRanking);
showAchievementsBtn.addEventListener('click', showAchievements);
panelBackBtn.addEventListener('click', showMenuMain);

playerInput.maxLength = PLAYER_NAME_MAX;
playerInput.value = loadPlayerName();
renderLegend();
renderHighscore();
