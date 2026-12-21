// Roteiro de uma aula, em cinco movimentos:
// 🎼 Afinar (revisão) · 👂 Ouvir (palavras) · 🔁 Ecoar (frases) · 🎭 Tocar junto (cena) · 👏 Aplausos

import { h, clear, sleep, bilingual, speakKaraoke, button, confetti, shuffle, pick } from './ui.js';
import { speak, stopSpeaking, stopListening } from './speech.js';
import { speakPrompt } from './practice.js';
import { melodyNote, playMelody, success, softTick } from './audio.js';
import { LIBRARY } from './library.js';
import { personalize } from './content.js';
import {
  upsertItem, reviewItem, dueItems, addToRepertoire, addNotes, levelFor,
  registerPractice, learnedWordsCount, todayKey,
} from './state.js';

const STAGES = [
  { id: 'tune', icon: '🎼', label: 'Afinar' },
  { id: 'listen', icon: '👂', label: 'Ouvir' },
  { id: 'echo', icon: '🔁', label: 'Ecoar' },
  { id: 'scene', icon: '🎭', label: 'Tocar junto' },
  { id: 'applause', icon: '👏', label: 'Aplausos' },
];

// Toca uma sequência de passos (falas, pausas) que para assim que stop() é chamado.
function autoplay(...steps) {
  let alive = true;
  (async () => {
    for (const step of steps) {
      if (!alive) return;
      await step();
    }
  })();
  return () => {
    alive = false;
    stopSpeaking();
  };
}

// Encaixe automático: o cartão da etapa sempre cabe inteiro na janela, sem barra
// de rolagem. Se a janela for baixa (notebook pequeno, escala do Windows em 125–150%),
// o cartão encolhe só o necessário. A cena não entra aqui: a conversa rola por dentro.
let refit = null;
function autoFit(body) {
  let frame = 0;
  refit = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const card = body.firstElementChild;
      if (!card || !body.isConnected || body.classList.contains('scene-mode')) return;
      card.style.zoom = '';
      const need = card.offsetHeight + 12;
      const avail = body.clientHeight;
      if (need > avail) card.style.zoom = Math.max(0.6, avail / need).toFixed(3);
    });
  };
  new MutationObserver(refit).observe(body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
}
window.addEventListener('resize', () => refit?.());

// O botão de avançar fica discreto até a pessoa tentar falar; aí ganha destaque.
function armNext(btn) {
  if (btn.classList.contains('primary')) return;
  btn.classList.add('primary', 'pulse');
}

// Espera um clique num dos botões e devolve o valor associado.
function waitFor(...pairs) {
  return new Promise((resolve) => {
    for (const [btn, value] of pairs) btn.addEventListener('click', () => resolve(value), { once: true });
  });
}

class Exit extends Error {}

export function startLesson({ root, ctx, lesson, mode = 'full', onFinish }) {
  const { state, save } = ctx;
  const name = state.name;
  const today = todayKey();
  const session = { notes: 0, melody: 0, newWords: 0, newPhrases: 0, levelUp: false };
  let exited = false;

  const reviews = mode === 'review' ? dueItems(state, today, 10) : dueItems(state, today, 5);
  const plan = mode === 'review' ? ['tune', 'applause'] : [...(reviews.length ? ['tune'] : []), 'listen', 'echo', 'scene', 'applause'];

  const pills = h('ol', { class: 'stages' }, STAGES.filter((s) => plan.includes(s.id)).map((s) => h('li', { 'data-id': s.id }, h('span', { class: 'ic' }, s.icon), h('span', { class: 'lb' }, s.label))));
  const exitBtn = button('✕ Sair', () => {
    exited = true;
    stopSpeaking();
    stopListening();
    save();
    onFinish({ exited: true });
  }, 'ghost small');
  const title = lesson ? h('div', { class: 'lesson-title' }, `${lesson.emoji} ${lesson.title_pt}`, h('span', { class: 'muted' }, ` · ${lesson.title_en}`)) : h('div', { class: 'lesson-title' }, '🔁 Revisão do dia');
  const body = h('div', { class: 'lesson-body' });
  clear(root).append(h('div', { class: 'lesson' }, h('div', { class: 'lesson-head' }, title, pills, exitBtn), body));

  autoFit(body);

  const gain = (n) => {
    session.notes += n;
    if (addNotes(state, n)) session.levelUp = true;
  };
  const guard = () => {
    if (exited) throw new Exit();
  };
  const setStage = (id) => {
    let passed = true;
    pills.querySelectorAll('li').forEach((li) => {
      const isCur = li.dataset.id === id;
      if (isCur) passed = false;
      li.classList.toggle('current', isCur);
      li.classList.toggle('done', passed && !isCur);
    });
    clear(body);
    body.classList.toggle('scene-mode', id === 'scene');
    body.scrollTop = 0;
  };

  // Conta o dia praticado logo no começo: sair no meio não "perde" o dia.
  const streakResult = registerPractice(state, today);
  state.stats.sessions += 1;
  if (lesson) {
    const t = (state.topics[lesson.id] ||= { plays: 0, lastPlayed: 0, completed: 0 });
    t.plays += 1;
    t.lastPlayed = Date.now();
  }
  save();

  (async () => {
    try {
      for (const stage of plan) {
        guard();
        setStage(stage);
        if (stage === 'tune') await tuneStage();
        if (stage === 'listen') await listenStage();
        if (stage === 'echo') await echoStage();
        if (stage === 'scene') await sceneStage();
        if (stage === 'applause') await applauseStage();
        save();
      }
    } catch (e) {
      if (!(e instanceof Exit)) throw e;
    }
  })();

  // ---------------- 🎼 Afinar ----------------
  async function tuneStage() {
    body.append(tutorSays("Let's warm up!", 'Vamos aquecer! Algumas palavras de outros dias querem te ver de novo.'));
    await speak("Let's warm up!");
    guard();
    const pool = buildPool();
    for (const [i, item] of reviews.entries()) {
      guard();
      await listeningQuiz({
        en: item.en, pt: item.pt, emoji: item.emoji, kind: item.kind,
        progress: `${i + 1} de ${reviews.length}`,
        pool,
        onAnswer: (good) => {
          reviewItem(state, item.id, good, today);
          if (good) gain(2);
        },
      });
    }
  }

  // ---------------- 👂 Ouvir ----------------
  async function listenStage() {
    const words = lesson.words;
    for (const [i, w] of words.entries()) {
      guard();
      const item = upsertItem(state, 'word', w, lesson.id);
      const isNew = item.seen === 0;
      // Momento de fala: só a palavra. O exemplo aparece depois, apenas para ouvir.
      let bestScore = 0;
      const next = button('Próxima ➜', null, 'next-btn');
      const example = bilingual(w.ex_en, w.ex_pt, { name });
      const exampleBox = h('div', { class: 'example', hidden: true },
        h('div', { class: 'ex-label' }, 'Numa frase (só para ouvir)'),
        h('div', { class: 'ex-row' }, h('button', { class: 'round-btn', type: 'button', title: 'Ouvir', onclick: () => speakKaraoke(example.line) }, '🔊'), example));
      const prompt = speakPrompt({
        en: w.en, pt: w.pt, name, role: 'tutor',
        onResult: ({ score, self }) => {
          armNext(next);
          if (exampleBox.hidden) {
            exampleBox.hidden = false;
            setTimeout(() => !exited && speakKaraoke(example.line), 900);
          }
          if (self || score >= 0.5) {
            if (bestScore < 0.5) {
              gain(3);
              melodyNote(session.melody++);
            }
            bestScore = Math.max(bestScore, self ? 1 : score);
          } else gain(1);
        },
      });
      const card = h('div', { class: 'card word-card pop' },
        h('div', { class: 'step-label' }, `Palavra ${i + 1} de ${words.length}`),
        h('div', { class: 'emoji-big' }, w.emoji),
        prompt,
        exampleBox,
        h('div', { class: 'next-row' }, next));
      clear(body).append(card);
      const nextClicked = waitFor([next, true]);
      const stop = autoplay(() => prompt.play());
      await nextClicked;
      stop();
      if (isNew) {
        reviewItem(state, item.id, true, today);
        session.newWords += 1;
      }
      save();
    }

    // Joguinho rápido: ouça e encontre
    guard();
    clear(body).append(tutorSays('Now, a little game!', 'Agora, um joguinho: ouça e encontre a palavra certa.'));
    await speak('Now, a little game!');
    const pool = buildPool();
    const picks = shuffle(words).slice(0, 3);
    for (const [i, w] of picks.entries()) {
      guard();
      await listeningQuiz({
        en: w.en, pt: w.pt, emoji: w.emoji, kind: 'word', progress: `${i + 1} de ${picks.length}`, pool,
        onAnswer: (good) => good && gain(2),
      });
    }
  }

  // ---------------- 🔁 Ecoar ----------------
  async function echoStage() {
    clear(body).append(tutorSays('Listen and repeat, like an echo.', 'Ouça e repita, como um eco.'));
    await speak('Listen and repeat, like an echo.');
    guard();
    for (const [i, p] of lesson.phrases.entries()) {
      guard();
      let scored = false;
      const next = button('Próxima ➜', null, 'next-btn');
      const prompt = speakPrompt({
        en: p.en, pt: p.pt, name, role: 'tutor',
        onResult: ({ score, self }) => {
          armNext(next);
          if (!scored && (self || score >= 0.5)) {
            scored = true;
            gain(5);
            melodyNote(session.melody++);
          } else if (!scored) gain(1);
        },
      });
      clear(body).append(h('div', { class: 'card echo-card pop' },
        h('div', { class: 'step-label' }, `Frase ${i + 1} de ${lesson.phrases.length}`),
        prompt,
        h('div', { class: 'next-row' }, next)));
      const nextClicked = waitFor([next, true]);
      const stop = autoplay(() => prompt.play());
      await nextClicked;
      stop();
      const it = upsertItem(state, 'phrase', { en: p.en, pt: p.pt }, lesson.id);
      if (it.seen === 0) reviewItem(state, it.id, true, today);
      if (addToRepertoire(state, p, lesson.id)) session.newPhrases += 1;
      save();
    }
  }

  // ---------------- 🎭 Tocar junto ----------------
  async function sceneStage() {
    const sc = lesson.scene;
    const cast = sc.characters;
    const start = button('Começar a cena 🎬', null, 'primary big');
    clear(body).append(h('div', { class: 'card scene-intro pop' },
      h('div', { class: 'step-label' }, 'Hora de conversar'),
      h('h2', {}, sc.setting_pt),
      h('ul', { class: 'cast' },
        cast.map((c) => h('li', {}, avatar(c.name), h('b', {}, c.name), ` — ${c.role_pt}`)),
        h('li', {}, avatar('Você', true), h('b', {}, 'Você'))),
      h('p', { class: 'intro-tip' }, 'Quando aparecer o 🎤 dourado, é a sua vez de falar.'),
      start));
    await waitFor([start, true]);
    guard();

    // A conversa rola numa área própria; a vez da pessoa fica fixa embaixo.
    const stage = h('div', { class: 'scene' });
    const bar = h('div', { class: 'scene-bar' }, h('div', { class: 'muted' }, '🎧 Ouça os personagens…'));
    clear(body).append(stage, bar);
    const follow = (el) => stage.scrollTo({ top: el.offsetTop - stage.clientHeight / 2 + el.offsetHeight / 2, behavior: 'smooth' });
    const bubbles = [];
    for (const ln of sc.lines) {
      guard();
      const mine = ln.who === 'YOU';
      const char = cast.find((c) => c.name === ln.who);
      const text = bilingual(ln.en, ln.pt, { name });
      const bubbleBody = h('div', { class: 'bubble-body' }, h('div', { class: 'who' }, mine ? 'Você' : ln.who), mine ? h('div', { class: 'typing' }, '🎤 …') : text);
      const bubble = h('div', { class: `bubble ${mine ? 'me' : 'them'} pop` }, avatar(mine ? 'Você' : ln.who, mine), bubbleBody);
      bubbles.push({ bubble, text, role: mine ? 'you' : char?.voice || 'female' });
      stage.append(bubble);
      requestAnimationFrame(() => stage.scrollTo({ top: stage.scrollHeight, behavior: 'smooth' }));

      if (!mine) {
        clear(bar).append(h('div', { class: 'muted' }, `🎧 ${ln.who} está falando…`));
        bar.classList.remove('turn');
        await sleep(250);
        await speakKaraoke(text.line, { role: char?.voice || 'female' });
        guard();
        await sleep(300);
        continue;
      }
      bubble.classList.add('your-turn');
      let done = false;
      const go = button('Seguir ➜', null, 'next-btn');
      const prompt = speakPrompt({
        en: ln.en, pt: ln.pt, name, layout: 'row',
        onResult: ({ score, self }) => {
          armNext(go);
          if (!done && (self || score >= 0.4)) {
            done = true;
            gain(3);
            melodyNote(session.melody++);
          } else if (!done) gain(1);
        },
      });
      clear(bar).append(prompt, go);
      bar.classList.add('turn');
      await waitFor([go, true]);
      stopSpeaking();
      // a fala entra na conversa, com as palavras que ela acertou em verde
      bubbleBody.lastChild.replaceWith(text);
      text.line.querySelectorAll('.kw').forEach((k, j) => {
        const src = prompt.line.querySelectorAll('.kw')[j];
        if (src?.classList.contains('hit')) k.classList.add('hit');
      });
      bubble.classList.remove('your-turn');
      bar.classList.remove('turn');
    }

    guard();
    success();
    const replay = button('🎬 Ouvir a cena inteira', async () => {
      replay.disabled = true;
      for (const b of bubbles) {
        if (exited) return;
        follow(b.bubble);
        b.bubble.classList.add('playing');
        await speakKaraoke(b.text.line, { role: b.role });
        b.bubble.classList.remove('playing');
        await sleep(250);
      }
      replay.disabled = false;
    });
    const cont = button('Continuar ➜', null, 'primary');
    clear(bar).append(
      h('div', { class: 'bar-label' }, 'Bravo! 👏 Você conversou em inglês do começo ao fim.'),
      replay,
      cont);
    bar.classList.add('done');
    await waitFor([cont, true]);
    stopSpeaking();
    if (lesson) state.topics[lesson.id].completed += 1;
  }

  // ---------------- 👏 Aplausos ----------------
  async function applauseStage() {
    gain(mode === 'review' ? 5 : 10);
    save();
    const lvl = levelFor(state.notes);
    playMelody(Math.max(session.melody, 5));
    confetti();

    const cheers = [
      ['You are part of the orchestra now!', 'Agora você faz parte da orquestra!'],
      ['I am so proud of you!', 'Estou muito orgulhosa de você!'],
      ['Every day, a new song!', 'Cada dia, uma música nova!'],
      ['Beautiful work today!', 'Que trabalho lindo hoje!'],
    ];
    const [cEn, cPt] = pick(cheers);
    const streak = state.streak;
    let streakNote = streak.current === 1 ? 'Primeiro dia da sua sequência 🎶' : `${streak.current} dias seguidos tocando 🎶`;
    if (streakResult.usedRest) streakNote += ` · usamos ${streakResult.usedRest} dia(s) de descanso 🌿`;
    if (streakResult.earnedRest) streakNote += ' · você ganhou 1 dia de descanso 🌿';

    const due = dueItems(state, today, 10).length;
    const repBtn = button('🎶 Ouvir meu repertório', () => onFinish({ goto: 'repertoire' }));
    const chatBtn = button('💬 Escolher outro tema', () => onFinish({ goto: 'chat' }), 'primary');
    const revBtn = due ? button(`🔁 Revisar mais (${due})`, () => onFinish({ goto: 'review' })) : null;

    clear(body).append(h('div', { class: 'card applause pop' },
      h('h2', {}, `👏 Bravo, ${name}!`),
      bilingual(cEn, cPt, { name, big: true }),
      session.levelUp ? h('div', { class: 'level-up' }, `🎉 Você subiu de nível: ${lvl.name}!`) : null,
      h('div', { class: 'tiles' },
        tile('🎵', `+${session.notes}`, 'notas hoje'),
        mode === 'review' ? tile('🔁', reviews.length, 'palavras revisadas') : tile('🆕', session.newWords, 'palavras novas'),
        mode === 'review' ? tile('📚', learnedWordsCount(state), 'palavras que você conhece') : tile('🎶', session.newPhrases, 'frases no repertório')),
      h('div', { class: 'streak-note' }, streakNote),
      levelBar(lvl, state.notes),
      h('div', { class: 'controls center' }, chatBtn, repBtn, revBtn)));
    await speak(cEn);
  }

  // ---------------- peças reutilizáveis ----------------

  function buildPool() {
    const fromLib = LIBRARY.flatMap((l) => l.words.map((w) => ({ en: w.en, pt: w.pt, emoji: w.emoji, kind: 'word' })));
    const fromPhr = LIBRARY.flatMap((l) => l.phrases.map((p) => ({ en: p.en, pt: p.pt, emoji: '', kind: 'phrase' })));
    return { word: fromLib, phrase: fromPhr };
  }

  async function listeningQuiz({ en, pt, emoji, kind, progress, pool, onAnswer }) {
    const options = shuffle([
      { pt, emoji, correct: true },
      ...shuffle(pool[kind === 'phrase' ? 'phrase' : 'word'].filter((x) => x.pt !== pt && x.en !== en)).slice(0, 2).map((x) => ({ pt: x.pt, emoji: x.emoji })),
    ]);
    const enLine = bilingual(en, '', { name });
    enLine.querySelector('.pt').remove();
    const textBox = h('div', { class: 'hidden-text' }, enLine);
    const reveal = button('👀 Mostrar o texto', () => {
      textBox.classList.add('shown');
      reveal.remove();
    }, 'ghost small');
    const play = () => speakKaraoke(enLine.line);
    const next = button('Continuar ➜', null, 'primary');
    next.hidden = true;
    const optBtns = options.map((o) => h('button', { class: 'option', type: 'button' }, o.emoji ? h('span', { class: 'opt-emoji' }, o.emoji) : null, h('span', {}, personalize(o.pt, name))));
    const card = h('div', { class: 'card quiz-card pop' },
      h('div', { class: 'step-label' }, `Ouça e escolha · ${progress}`),
      h('button', { class: 'play-big', type: 'button', onclick: play, title: 'Ouvir' }, '🔊'),
      h('div', { class: 'controls center' }, button('🐢 Devagar', () => speakKaraoke(enLine.line, { slow: true }), 'small'), reveal),
      textBox,
      h('div', { class: 'options' }, optBtns),
      h('div', { class: 'next-row' }, next));
    clear(body).append(card);
    await sleep(300);
    play();

    const chosen = await new Promise((resolve) => optBtns.forEach((b, i) => b.addEventListener('click', () => resolve(i), { once: true })));
    const good = options[chosen].correct;
    optBtns.forEach((b, i) => {
      b.disabled = true;
      if (options[i].correct) b.classList.add('right');
      else if (i === chosen) b.classList.add('wrong');
    });
    textBox.classList.add('shown');
    reveal.remove();
    onAnswer(good);
    save();
    if (good) {
      success();
      card.append(h('div', { class: 'feedback great' }, pick(['Acertou! 🎉', 'Isso! Seu ouvido está afiado. 👂', 'Perfeito! 🎶'])));
      await sleep(1300);
    } else {
      softTick();
      card.append(h('div', { class: 'feedback good' }, 'Quase! A resposta certa está em verde. Ouça mais uma vez. 🙂'));
      next.hidden = false;
      const nextClicked = waitFor([next, true]);
      play();
      await nextClicked;
      stopSpeaking();
    }
  }
}

export function tutorSays(en, pt) {
  const b = bilingual(en, pt);
  const el = h('div', { class: 'tutor-says pop' }, h('div', { class: 'avatar tutor' }, 'R'), h('div', { class: 'bubble-body' }, h('div', { class: 'who' }, 'Rose'), b));
  return el;
}

export function avatar(name, me = false) {
  return h('div', { class: `avatar ${me ? 'me' : ''}` }, me ? '★' : name.replace(/^(Dr\.|Officer)\s+/, '').charAt(0));
}

function tile(icon, value, label) {
  return h('div', { class: 'tile' }, h('div', { class: 'tile-ic' }, icon), h('div', { class: 'tile-v' }, String(value)), h('div', { class: 'tile-l' }, label));
}

export function levelBar(lvl, notes) {
  return h('div', { class: 'level' },
    h('div', { class: 'level-row' }, h('b', {}, `Nível ${lvl.n}: ${lvl.name}`), h('span', { class: 'muted' }, lvl.next ? `${notes} / ${lvl.next.min} notas` : `${notes} notas`)),
    h('div', { class: 'bar' }, h('div', { class: 'fill', style: `width:${Math.round(lvl.progress * 100)}%` })),
    lvl.next ? h('div', { class: 'muted small' }, `Próximo: ${lvl.next.name}`) : null);
}
