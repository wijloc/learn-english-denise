import { test } from 'node:test';
import assert from 'node:assert/strict';

import { LIBRARY } from '../site/js/library.js';
import { findLesson, rankLibrary, personalize } from '../site/js/content.js';
import {
  emptyState, registerPractice, streakStatus, upsertItem, reviewItem, dueItems,
  levelFor, addNotes, mergeStates, addToRepertoire,
} from '../site/js/state.js';
import { scoreSpeech, speechWords } from '../site/js/speech.js';

test('biblioteca: toda aula tem o formato esperado', () => {
  const ids = new Set();
  for (const l of LIBRARY) {
    assert.ok(!ids.has(l.id), `id repetido: ${l.id}`);
    ids.add(l.id);
    for (const k of ['emoji', 'title_pt', 'title_en']) assert.ok(l[k], `${l.id} sem ${k}`);
    assert.ok(l.words.length >= 5, `${l.id}: poucas palavras`);
    for (const w of l.words) for (const k of ['en', 'pt', 'emoji', 'ex_en', 'ex_pt']) assert.ok(w[k], `${l.id}/${w.en} sem ${k}`);
    assert.ok(l.phrases.length >= 3);
    const names = new Set(l.scene.characters.map((c) => c.name));
    for (const ln of l.scene.lines) {
      assert.ok(ln.who === 'YOU' || names.has(ln.who), `${l.id}: personagem desconhecido ${ln.who}`);
      assert.ok(ln.en && ln.pt);
    }
    // toda fala da pessoa na cena foi treinada no "eco"
    const phrases = new Set(l.phrases.map((p) => p.en));
    for (const ln of l.scene.lines.filter((x) => x.who === 'YOU')) assert.ok(phrases.has(ln.en), `${l.id}: fala não treinada "${ln.en}"`);
  }
});

test('chat: reconhece temas digitados em português e inglês', async () => {
  const cases = {
    'quero aprender sobre viagem': 'airport',
    'Restaurante': 'restaurant',
    'minha família': 'family',
    'ir ao médico': 'health',
    'coffee': 'cafe',
    'fazer compras no mercado': 'market',
    'o tempo hoje, se vai chover': 'weather',
  };
  for (const [q, id] of Object.entries(cases)) {
    const r = await findLesson(q, emptyState());
    assert.equal(r?.lesson.id, id, `"${q}" deveria achar ${id}, achou ${r?.lesson.id}`);
  }
  assert.equal(await findLesson('física quântica', emptyState()), null);
  assert.deepEqual(rankLibrary(''), []);
});

test('personaliza o nome', () => {
  assert.equal(personalize('Hello, my name is ___.', 'Denise'), 'Hello, my name is Denise.');
});

test('sequência gentil: dias de descanso seguram a sequência', () => {
  const s = emptyState();
  const days = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04', '2026-01-05', '2026-01-06', '2026-01-07'];
  days.forEach((d) => registerPractice(s, d));
  assert.equal(s.streak.current, 7);
  assert.equal(s.streak.restDays, 1);
  // falta um dia (08), volta no dia 09
  assert.equal(streakStatus(s, '2026-01-09').alive, true);
  const r = registerPractice(s, '2026-01-09');
  assert.equal(r.usedRest, 1);
  assert.equal(s.streak.current, 8);
  assert.equal(s.streak.restDays, 0);
  // falta dois dias sem descanso: recomeça
  registerPractice(s, '2026-01-12');
  assert.equal(s.streak.current, 1);
  assert.equal(s.streak.best, 8);
  // praticar duas vezes no mesmo dia não conta em dobro
  registerPractice(s, '2026-01-12');
  assert.equal(s.streak.current, 1);
});

test('revisão espaçada: acertos espaçam, erros aproximam', () => {
  const s = emptyState();
  const it = upsertItem(s, 'word', { en: 'apple', pt: 'maçã' }, 'market');
  reviewItem(s, it.id, true, '2026-01-01');
  assert.equal(it.due, '2026-01-02');
  assert.equal(dueItems(s, '2026-01-01').length, 0);
  assert.equal(dueItems(s, '2026-01-02').length, 1);
  reviewItem(s, it.id, true, '2026-01-02');
  assert.equal(it.due, '2026-01-04');
  reviewItem(s, it.id, false, '2026-01-04');
  assert.equal(it.box, 1);
  assert.equal(it.due, '2026-01-05');
});

test('níveis', () => {
  const s = emptyState();
  assert.equal(levelFor(0).n, 1);
  assert.equal(addNotes(s, 59), false);
  assert.equal(addNotes(s, 1), true);
  assert.equal(levelFor(s.notes).n, 2);
});

test('mesclagem entre aparelhos mantém o melhor de cada lado', () => {
  const a = emptyState();
  const b = emptyState();
  upsertItem(a, 'word', { en: 'apple', pt: 'maçã' }, 'market').lastSeen = 10;
  upsertItem(b, 'word', { en: 'bread', pt: 'pão' }, 'market').lastSeen = 20;
  addToRepertoire(a, { en: 'Hi', pt: 'Oi' }, 'greetings');
  a.notes = 50; a.updatedAt = 100;
  b.notes = 30; b.updatedAt = 200; b.name = 'Denise';
  const m = mergeStates(a, b);
  assert.ok(m.items['word:apple'] && m.items['word:bread']);
  assert.ok(m.repertoire['phrase:hi']);
  assert.equal(m.notes, 50);
  assert.equal(m.name, 'Denise');
  assert.equal(m.updatedAt, 200);
});

test('pontuação da fala é tolerante', () => {
  assert.deepEqual(speechWords("I'm from Brazil!"), ['i', 'am', 'from', 'brazil']);
  assert.equal(scoreSpeech('Can I have a coffee, please?', ['can I have a coffee please']).score, 1);
  assert.equal(scoreSpeech('I wake up at seven.', ['I wake up at 7']).score, 1);
  const partial = scoreSpeech('Excuse me, where is the bread?', ['where is the bread']);
  assert.ok(partial.score > 0.5 && partial.score < 1);
  assert.deepEqual(partial.matched.slice(0, 2), [false, false]);
  assert.ok(scoreSpeech('restaurant', ['restaurants']).score === 1);
  assert.equal(scoreSpeech('Hello', []).score, 0);
});
