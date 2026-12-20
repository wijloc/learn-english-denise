// Fontes de conteúdo.
//
// Hoje existe só a biblioteca pronta. Para ligar a geração por IA no futuro,
// basta criar outra fonte com a mesma interface e registrá-la em PROVIDERS:
//
//   {
//     id: 'ai',
//     available(state)           -> boolean (ex.: há chave de API configurada?)
//     async find(query, state)   -> aula no formato de library.js, ou null
//   }
//
// As fontes são consultadas em ordem; a primeira que devolver uma aula vence.
// Aulas que não vêm da biblioteca são guardadas no progresso (state.customLessons)
// para poderem ser repetidas e aparecerem no repertório.

import { LIBRARY } from './library.js';

export function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Pontua o quanto um texto digitado combina com um tema.
export function scoreTopic(query, lesson) {
  const q = normalize(query);
  if (!q) return 0;
  const qWords = new Set(q.split(' '));
  let score = 0;
  const candidates = [
    ...lesson.keywords,
    normalize(lesson.title_pt),
    normalize(lesson.title_en),
    ...lesson.words.map((w) => normalize(w.en)),
    ...lesson.words.map((w) => normalize(w.pt)),
  ];
  for (const raw of candidates) {
    const k = normalize(raw);
    if (!k) continue;
    if (k.includes(' ')) {
      if (q.includes(k)) score += 3;
    } else if (qWords.has(k)) {
      score += 3;
    } else if (k.length >= 4 && [...qWords].some((w) => w.length >= 4 && (w.startsWith(k) || k.startsWith(w)))) {
      score += 1; // "viagens" ~ "viagem", "compras" ~ "comprar"
    }
  }
  return score;
}

export function rankLibrary(query, lessons = LIBRARY) {
  return lessons
    .map((lesson) => ({ lesson, score: scoreTopic(query, lesson) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
}

const libraryProvider = {
  id: 'library',
  available: () => true,
  async find(query) {
    const ranked = rankLibrary(query);
    return ranked.length ? ranked[0].lesson : null;
  },
};

export const PROVIDERS = [libraryProvider];

export async function findLesson(query, state) {
  for (const provider of PROVIDERS) {
    if (!provider.available(state)) continue;
    const lesson = await provider.find(query, state);
    if (lesson) return { lesson, provider: provider.id };
  }
  return null;
}

export function getLessonById(id, state) {
  return LIBRARY.find((l) => l.id === id) || (state && state.customLessons && state.customLessons[id]) || null;
}

export function allLessons(state) {
  return [...LIBRARY, ...Object.values((state && state.customLessons) || {})];
}

// Personaliza a aula: troca "___" pelo nome da pessoa.
export function personalize(text, name) {
  return String(text).replace(/_{3,}/g, name || 'Denise');
}
