// Repertório: as frases que a pessoa já "sabe tocar", para ouvir quando quiser.

import { h, clear, bilingual, speakKaraoke, button, sleep } from './ui.js';
import { stopSpeaking } from './speech.js';
import { micButton } from './practice.js';
import { getLessonById } from './content.js';

export function renderRepertoire(root, ctx) {
  const { state, save, go } = ctx;
  const entries = Object.values(state.repertoire).sort((a, b) => a.addedAt - b.addedAt);
  const wrap = h('div', { class: 'page' });
  clear(root).append(wrap);

  wrap.append(h('h1', {}, '🎶 Meu repertório'));
  if (!entries.length) {
    wrap.append(h('div', { class: 'card' },
      h('p', {}, 'Seu repertório começa na primeira aula! Cada frase que você ecoar vira uma "música" que você já sabe tocar.'),
      button('💬 Escolher um tema', () => go('chat'), 'primary')));
    return;
  }
  wrap.append(h('p', { class: 'lead' }, `Você já sabe tocar ${entries.length} ${entries.length === 1 ? 'frase' : 'frases'} em inglês. Ouça quando quiser, como músicas que você já conhece.`));

  const rows = [];
  let playingAll = false;
  const playAll = button('▶ Tocar tudo', async () => {
    if (playingAll) {
      playingAll = false;
      stopSpeaking();
      return;
    }
    playingAll = true;
    playAll.textContent = '⏹ Parar';
    for (const r of rows) {
      if (!playingAll || !r.row.isConnected) break;
      r.row.classList.add('playing');
      r.row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await speakKaraoke(r.b.line);
      r.row.classList.remove('playing');
      await sleep(600);
    }
    playingAll = false;
    playAll.textContent = '▶ Tocar tudo';
  }, 'primary');
  wrap.append(h('div', { class: 'row' }, playAll));

  const groupsBox = h('div', { class: 'rep-groups' });
  wrap.append(groupsBox);
  const groups = new Map();
  for (const e of entries) {
    if (!groups.has(e.topicId)) groups.set(e.topicId, []);
    groups.get(e.topicId).push(e);
  }
  for (const [topicId, list] of groups) {
    const lesson = getLessonById(topicId, state);
    const section = h('section', { class: 'card rep-group' }, h('h2', {}, lesson ? `${lesson.emoji} ${lesson.title_pt}` : topicId));
    for (const e of list) {
      const b = bilingual(e.en, e.pt, { name: state.name });
      const practiceBox = h('div', { class: 'rep-practice' });
      const row = h('div', { class: 'rep-row' },
        h('button', { class: 'icon-btn play', type: 'button', title: 'Ouvir', onclick: () => {
          e.plays = (e.plays || 0) + 1;
          save();
          speakKaraoke(b.line);
        } }, '▶'),
        h('div', { class: 'rep-text' }, b, practiceBox),
        h('button', { class: 'icon-btn', type: 'button', title: 'Praticar falando', onclick: (ev) => {
          ev.currentTarget.remove();
          practiceBox.append(micButton({ target: b.line.text, line: b.line, compact: true }));
        } }, '🎤'));
      rows.push({ row, b });
      section.append(row);
    }
    groupsBox.append(section);
  }
}
