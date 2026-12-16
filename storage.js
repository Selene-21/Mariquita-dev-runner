// Persistencia en localStorage: récord, ranking, estadísticas, logros y nombre.
// Si el navegador bloquea el almacenamiento, el juego sigue funcionando sin guardar.

const STORAGE_KEYS = {
  highscore: 'mariquitaHighscore',
  ranking: 'mariquitaRanking',
  stats: 'mariquitaStats',
  achievements: 'mariquitaAchievements',
  player: 'mariquitaPlayer',
};
const RANKING_SIZE = 10;
const DEFAULT_PLAYER_NAME = 'Jugador';
const PLAYER_NAME_MAX = 20;

function readRaw(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeRaw(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Sin almacenamiento disponible: no se guarda.
  }
}

function loadJson(key, fallback, isValid) {
  const raw = readRaw(key);
  if (raw === null) return fallback;
  try {
    const value = JSON.parse(raw);
    return isValid(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  writeRaw(key, JSON.stringify(value));
}

const isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// ---------- Récord ----------

function loadHighscore() {
  return Number(readRaw(STORAGE_KEYS.highscore)) || 0;
}

function saveHighscoreIfBetter(total) {
  if (total > loadHighscore()) writeRaw(STORAGE_KEYS.highscore, String(total));
}

// ---------- Nombre del jugador ----------

function loadPlayerName() {
  return readRaw(STORAGE_KEYS.player) || '';
}

function savePlayerName(name) {
  writeRaw(STORAGE_KEYS.player, name);
}

function cleanPlayerName(name) {
  return name.trim().slice(0, PLAYER_NAME_MAX) || DEFAULT_PLAYER_NAME;
}

// ---------- Ranking ----------

function loadRanking() {
  const ranking = loadJson(STORAGE_KEYS.ranking, [], Array.isArray);
  return ranking.filter(entry => isPlainObject(entry) && typeof entry.total === 'number');
}

// Agrega la partida y devuelve su puesto (1..10), o null si no entró al top.
function addToRanking(entry) {
  const ranking = loadRanking();
  ranking.push(entry);
  // sort es estable: ante empate queda primero la partida más vieja.
  ranking.sort((a, b) => b.total - a.total);
  const top = ranking.slice(0, RANKING_SIZE);
  saveJson(STORAGE_KEYS.ranking, top);
  const position = top.indexOf(entry);
  return position === -1 ? null : position + 1;
}

// ---------- Estadísticas acumuladas ----------

function loadStats() {
  const defaults = { sprints: 0, deploys: 0, streak: 0, totalReleases: 0 };
  return { ...defaults, ...loadJson(STORAGE_KEYS.stats, {}, isPlainObject) };
}

function recordSprintStats(run) {
  const stats = loadStats();
  stats.sprints++;
  stats.totalReleases += run.releases;
  if (run.success) {
    stats.deploys++;
    stats.streak++;
  } else {
    stats.streak = 0;
  }
  saveJson(STORAGE_KEYS.stats, stats);
  return stats;
}

// ---------- Logros ----------

// { [id]: fecha ISO en que se desbloqueó }
function loadUnlockedAchievements() {
  return loadJson(STORAGE_KEYS.achievements, {}, isPlainObject);
}

// Devuelve los logros que se desbloquearon por primera vez con este sprint.
function unlockAchievements(run, stats) {
  const unlocked = loadUnlockedAchievements();
  const now = new Date().toISOString();
  const fresh = ACHIEVEMENTS.filter(a => !unlocked[a.id] && a.check(run, stats));
  fresh.forEach(a => { unlocked[a.id] = now; });
  if (fresh.length > 0) saveJson(STORAGE_KEYS.achievements, unlocked);
  return fresh;
}
