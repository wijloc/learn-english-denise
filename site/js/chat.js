// Tela de conversa com a tutora Rose: boas-vindas e escolha do tema do dia.

import { h, clear, bilingual, speakKaraoke, button, sleep } from './ui.js';
import { LIBRARY } from './library.js';
import { findLesson, rankLibrary, normalize } from './content.js';
import { dueItems, streakStatus, todayKey } from './state.js';
import { avatar } from './lesson.js';

export function renderChat(root, ctx) {
  const { state, save, go } = ctx;
  const log = h('div', { class: 'chat-log' });
  const input = h('input', { type: 'text', class: 'chat-input', autocomplete: 'off', 'aria-label': 'Mensagem' });
  const form = h('form', { class: 'chat-form' }, input, h('button', { class: 'btn primary', type: 'submit' }, 'Enviar'));
  clear(root).append(h('div', { class: 'chat' }, log, form));

  let awaiting = state.name ? 'topic' : 'name';
  let speechQueue = Promise.resolve();

  function scroll() {
    log.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }

  function rose(en, pt, extra = null, { voice = true } = {}) {
    const b = bilingual(en, pt, { name: state.name });
    const el = h('div', { class: 'bubble them rose pop' },
      h('div', { class: 'avatar tutor' }, 'R'),
      h('div', { class: 'bubble-body' },
        h('div', { class: 'who' }, 'Rose ', h('button', { class: 'icon-btn', type: 'button', title: 'Ouvir', onclick: () => speakKaraoke(b.line) }, '🔊')),
        b, extra));
    log.append(el);
    scroll();
    if (voice && en) speechQueue = speechQueue.then(() => speakKaraoke(b.line));
    return el;
  }

  function roseNote(pt, extra = null) {
    const el = h('div', { class: 'bubble them rose note pop' }, h('div', { class: 'avatar tutor' }, 'R'), h('div', { class: 'bubble-body' }, h('div', { class: 'pt-only' }, pt), extra));
    log.append(el);
    scroll();
    return el;
  }

  function me(text) {
    log.append(h('div', { class: 'bubble me pop' }, avatar('Você', true), h('div', { class: 'bubble-body' }, text)));
    scroll();
  }

  function chips(lessons, extra = []) {
    return h('div', { class: 'chips' },
      lessons.map((l) => h('button', { class: 'chip', type: 'button', onclick: () => choose(l, true) },
        `${l.emoji} ${l.title_pt}`, state.topics[l.id]?.completed ? h('span', { class: 'tick' }, ' ✓') : null)),
      extra);
  }

  function suggestions(n = 4) {
    const fresh = LIBRARY.filter((l) => !state.topics[l.id]);
    const played = LIBRARY.filter((l) => state.topics[l.id]).sort((a, b) => state.topics[a.id].lastPlayed - state.topics[b.id].lastPlayed);
    return [...fresh, ...played].slice(0, n);
  }

  function allTopicsChip() {
    return h('button', { class: 'chip ghost', type: 'button', onclick: (e) => {
      e.currentTarget.remove();
      roseNote('Estes são todos os temas que eu tenho prontos:', chips(LIBRARY));
    } }, '📚 Ver todos os temas');
  }

  function reviewChip(n) {
    return h('button', { class: 'chip review', type: 'button', onclick: () => go('review') }, `🔁 Revisar (${n})`);
  }

  function askTopic() {
    awaiting = 'topic';
    input.placeholder = 'Escreva um tema: viagem, restaurante, família…';
    const due = dueItems(state, todayKey(), 10).length;
    rose('What do you want to talk about today?', 'Sobre o que você quer conversar hoje? Escreva um tema ou escolha um abaixo.',
      chips(suggestions(), [due ? reviewChip(due) : null, allTopicsChip()]));
    input.focus();
  }

  function choose(lesson, fromChip = false) {
    if (fromChip) me(`${lesson.emoji} ${lesson.title_pt}`);
    const plays = state.topics[lesson.id]?.plays || 0;
    const start = button('▶ Começar a aula', () => go('lesson', lesson.id), 'primary big');
    rose(`Great choice! ${lesson.title_en}!`,
      `Ótima escolha! Vamos para: ${lesson.title_pt} ${lesson.emoji}` +
        (plays ? ` — você já tocou esse tema ${plays} ${plays === 1 ? 'vez' : 'vezes'}. Repetir deixa a música cada vez mais bonita!` : ''),
      h('div', { class: 'cta' }, start));
    start.focus();
  }

  async function onTopic(text) {
    const n = normalize(text);
    if (/^(revis|review)/.test(n)) {
      const due = dueItems(state, todayKey(), 10).length;
      if (due) return go('review');
      return rose('All done for today!', 'Nenhuma palavra precisa de revisão agora. Que tal um tema novo?', chips(suggestions(3)));
    }
    if (/repertorio|repertoire/.test(n)) return go('repertoire');

    const found = await findLesson(text, state);
    if (found) return choose(found.lesson);
    const near = rankLibrary(text).map((r) => r.lesson);
    rose("Hmm, I don't have that one yet.",
      'Hmm, ainda não tenho uma aula sobre isso. Que tal um destes?',
      chips(near.length ? near.slice(0, 4) : suggestions(4), [allTopicsChip()]));
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    me(text);
    if (awaiting === 'name') {
      const name = text.replace(/^(meu nome (é|e)|me chamo|sou a?|my name is|i am|i'm)\s+/i, '').split(/\s+/)[0];
      state.name = name.charAt(0).toUpperCase() + name.slice(1);
      save();
      ctx.refreshHeader();
      await sleep(300);
      rose(`Nice to meet you, ${state.name}!`, `Prazer em te conhecer, ${state.name}!`);
      await sleep(600);
      roseNote('Aqui a gente aprende como numa orquestra 🎻: você toca junto desde o primeiro dia. Os personagens falam a parte deles e você entra com a sua. Não precisa saber tudo para fazer música!');
      await sleep(900);
      roseNote('Em todas as frases você vai ver o inglês e, logo abaixo, o português. Clique em 🔊 para ouvir de novo quantas vezes quiser. Quando o navegador pedir, permita o microfone 🎤 — é com ele que você fala comigo.');
      await sleep(900);
      askTopic();
      return;
    }
    onTopic(text);
  });

  // ---------- Abertura ----------
  if (!state.name) {
    input.placeholder = 'Escreva seu nome aqui…';
    rose("Hi! I'm Rose, your English teacher.", 'Oi! Eu sou a Rose, sua professora de inglês.');
    rose("What's your name?", 'Qual é o seu nome?');
    input.focus();
    return;
  }

  const st = streakStatus(state);
  const practicedToday = state.streak.lastDay === todayKey();
  if (practicedToday) {
    rose(`Hello again, ${state.name}!`, `Que bom te ver de novo hoje, ${state.name}! Quer tocar mais um pouco?`);
  } else if (st.alive && st.missed === 0) {
    rose(`Welcome back, ${state.name}!`, `Bem-vinda de volta, ${state.name}! Você está há ${st.current} ${st.current === 1 ? 'dia' : 'dias'} seguidos na orquestra 🎶`);
  } else if (st.alive) {
    rose(`I missed you, ${state.name}!`, `Senti sua falta, ${state.name}! Seus dias de descanso 🌿 guardaram sua sequência de ${st.current} dias.`);
  } else if (state.streak.lastDay) {
    rose(`I missed you, ${state.name}!`, `Que bom que você voltou, ${state.name}! Toda música recomeça com uma nota. 🎵`);
  } else {
    rose(`Hello, ${state.name}!`, `Olá, ${state.name}!`);
  }
  const due = dueItems(state, todayKey(), 10).length;
  if (due) roseNote(`🔁 ${due} ${due === 1 ? 'palavra de outros dias quer' : 'palavras de outros dias querem'} te ver de novo. É rapidinho e ajuda a memória a guardar para sempre.`);
  askTopic();
}

