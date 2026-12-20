// Progresso do aluno: salvo no navegador e (opcionalmente) sincronizado num Gist.
//
// Segredos (token do GitHub, id do Gist) ficam numa chave separada e NUNCA
// vão para o Gist.

const STATE_KEY = 'english-orchestra:progress';
const SECRETS_KEY = 'english-orchestra:secrets';

// Intervalos da revisão espaçada (caixas de Leitner), em dias.
export const SRS_INTERVALS = [0, 1, 2, 4, 8, 16, 32, 64];

export const LEVELS = [
  { n: 1, name: 'Primeiros acordes', min: 0 },
  { n: 2, name: 'Tocando no coro', min: 60 },
  { n: 3, name: 'Pequenos solos', min: 200 },
  { n: 4, name: 'Solista', min: 450 },
];

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function dayDiff(fromKey, toKey) {
  const a = new Date(fromKey + 'T12:00:00');
  const b = new Date(toKey + 'T12:00:00');
  return Math.round((b - a) / 86400000);
}

function addDays(key, n) {
  const d = new Date(key + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return todayKey(d);
}

export function emptyState() {
  return {
    version: 1,
    updatedAt: 0,
    createdAt: Date.now(),
    name: '',
    notes: 0, // "notas musicais": pontos de experiência
    streak: { current: 0, best: 0, lastDay: null, restDays: 0 },
    days: [], // dias praticados (YYYY-MM-DD)
    items: {}, // id -> { id, kind, en, pt, emoji, topicId, box, due, seen, good, lastSeen }
    topics: {}, // topicId -> { plays, lastPlayed, completed }
    repertoire: {}, // id -> { id, en, pt, topicId, addedAt, plays }
    customLessons: {}, // aulas vindas de outras fontes (ex.: IA no futuro)
    stats: { speakTries: 0, speakGood: 0, listens: 0, sessions: 0 },
    settings: { rate: 0.85, voiceURI: '' },
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return emptyState();
    return { ...emptyState(), ...JSON.parse(raw) };
  } catch {
    return emptyState();
  }
}

const listeners = new Set();
export function onSave(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function saveState(state, { touch = true } = {}) {
  if (touch) state.updatedAt = Date.now();
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
  for (const fn of listeners) fn(state);
}

export function loadSecrets() {
  try {
    return JSON.parse(localStorage.getItem(SECRETS_KEY)) || {};
  } catch {
    return {};
  }
}

export function saveSecrets(secrets) {
  localStorage.setItem(SECRETS_KEY, JSON.stringify(secrets));
}

// ---------- Nível ----------

export function levelFor(notes) {
  let current = LEVELS[0];
  for (const l of LEVELS) if (notes >= l.min) current = l;
  const next = LEVELS.find((l) => l.min > notes) || null;
  const progress = next ? (notes - current.min) / (next.min - current.min) : 1;
  return { ...current, next, progress };
}

export function addNotes(state, amount) {
  const before = levelFor(state.notes).n;
  state.notes += amount;
  return levelFor(state.notes).n > before; // subiu de nível?
}

// ---------- Sequência de dias (gentil) ----------
// A cada 7 dias praticados ganha-se 1 "dia de descanso" (máx. 2).
// Faltas cobertas por dias de descanso não zeram a sequência.

export function streakStatus(state, today = todayKey()) {
  const s = state.streak;
  if (!s.lastDay) return { alive: false, current: 0, missed: 0 };
  const gap = dayDiff(s.lastDay, today);
  if (gap <= 1) return { alive: true, current: s.current, missed: 0 };
  const missed = gap - 1;
  return { alive: missed <= s.restDays, current: missed <= s.restDays ? s.current : 0, missed };
}

export function registerPractice(state, today = todayKey()) {
  const s = state.streak;
  if (s.lastDay === today) return { changed: false, usedRest: 0, earnedRest: false };
  let usedRest = 0;
  let earnedRest = false;
  if (!s.lastDay) {
    s.current = 1;
  } else {
    const gap = dayDiff(s.lastDay, today);
    if (gap === 1) {
      s.current += 1;
    } else {
      const missed = gap - 1;
      if (missed <= s.restDays) {
        s.restDays -= missed;
        usedRest = missed;
        s.current += 1;
      } else {
        s.current = 1;
      }
    }
  }
  if (s.current > 0 && s.current % 7 === 0 && s.restDays < 2) {
    s.restDays += 1;
    earnedRest = true;
  }
  s.best = Math.max(s.best, s.current);
  s.lastDay = today;
  if (!state.days.includes(today)) state.days.push(today);
  return { changed: true, usedRest, earnedRest };
}

// ---------- Revisão espaçada ----------

export function itemId(kind, en) {
  return `${kind}:${en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
}

export function upsertItem(state, kind, data, topicId) {
  const id = itemId(kind, data.en);
  if (!state.items[id]) {
    state.items[id] = {
      id,
      kind,
      en: data.en,
      pt: data.pt,
      emoji: data.emoji || '',
      topicId,
      box: 0,
      due: todayKey(),
      seen: 0,
      good: 0,
      lastSeen: 0,
    };
  }
  return state.items[id];
}

export function reviewItem(state, id, good, today = todayKey()) {
  const it = state.items[id];
  if (!it) return;
  it.seen += 1;
  it.lastSeen = Date.now();
  if (good) {
    it.good += 1;
    it.box = Math.min(it.box + 1, SRS_INTERVALS.length - 1);
  } else {
    it.box = Math.max(it.box - 1, 0);
  }
  it.due = addDays(today, SRS_INTERVALS[it.box] || 1);
}

export function dueItems(state, today = todayKey(), limit = 6) {
  return Object.values(state.items)
    .filter((it) => it.seen > 0 && it.due <= today)
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.box - b.box))
    .slice(0, limit);
}

export function learnedWordsCount(state) {
  return Object.values(state.items).filter((it) => it.kind === 'word' && it.good > 0).length;
}

// ---------- Repertório ----------

export function addToRepertoire(state, phrase, topicId) {
  const id = itemId('phrase', phrase.en);
  if (!state.repertoire[id]) {
    state.repertoire[id] = { id, en: phrase.en, pt: phrase.pt, topicId, addedAt: Date.now(), plays: 0 };
    return true;
  }
  return false;
}

// ---------- Mesclagem (sincronização entre aparelhos) ----------

export function mergeStates(local, remote) {
  if (!remote) return local;
  if (!local || !local.updatedAt) return { ...emptyState(), ...remote };
  const newer = remote.updatedAt > local.updatedAt ? remote : local;
  const older = newer === remote ? local : remote;
  const merged = { ...emptyState(), ...older, ...newer };

  merged.items = { ...older.items };
  for (const [id, it] of Object.entries(newer.items || {})) {
    const o = merged.items[id];
    merged.items[id] = !o || (it.lastSeen || 0) >= (o.lastSeen || 0) ? it : o;
  }
  merged.repertoire = { ...(older.repertoire || {}), ...(newer.repertoire || {}) };
  merged.customLessons = { ...(older.customLessons || {}), ...(newer.customLessons || {}) };
  merged.topics = { ...(older.topics || {}) };
  for (const [id, t] of Object.entries(newer.topics || {})) {
    const o = merged.topics[id];
    merged.topics[id] = !o || (t.lastPlayed || 0) >= (o.lastPlayed || 0) ? t : o;
  }
  merged.days = [...new Set([...(older.days || []), ...(newer.days || [])])].sort();
  merged.notes = Math.max(local.notes || 0, remote.notes || 0);
  merged.streak = { ...newer.streak, best: Math.max(local.streak?.best || 0, remote.streak?.best || 0) };
  merged.updatedAt = Math.max(local.updatedAt, remote.updatedAt);
  return merged;
}
