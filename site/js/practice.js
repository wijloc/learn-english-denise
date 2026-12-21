// O "momento de fala": um único bloco, igual em todo o app, que deixa claro
// O QUE dizer (a frase em inglês, grande) e ONDE tocar (o microfone redondo).
// Cor dourada = sua vez de falar.

import { canListen, listen, stopListening, scoreSpeech } from './speech.js';
import { h, pick, karaokeLine, speakKaraoke } from './ui.js';
import { personalize } from './content.js';
import { success, softTick } from './audio.js';

const GREAT = ['Perfeito!', 'Lindo!', 'Isso mesmo!', 'Excelente!'];
const GOOD = ['Muito bem!', 'Ótimo!', 'Boa!'];

export function feedbackFor(score) {
  if (score >= 0.8) return { tier: 'great', text: `✓ ${pick(GREAT)}` };
  if (score >= 0.5) return { tier: 'good', text: `✓ ${pick(GOOD)}` };
  return { tier: 'try', text: 'Quase! Ouça e tente de novo' };
}

// Botão redondo de microfone com uma única linha de estado embaixo.
// onResult({ score, tier, self, tries }) a cada tentativa.
export function micButton({ target, line, onResult, compact = false }) {
  const status = h('div', { class: 'mic-status' });
  const btn = h('button', { class: `mic-round ${compact ? 'compact' : ''}`, type: 'button', 'aria-label': 'Falar' }, '🎤');
  const wrap = h('div', { class: 'mic-box' }, btn, status);
  let tries = 0;
  const setStatus = (text, cls = '') => {
    status.textContent = text;
    status.className = `mic-status ${cls}`;
  };

  if (!canListen()) {
    // Navegadores sem reconhecimento de fala: a pessoa fala e confirma.
    btn.textContent = '🗣️';
    btn.setAttribute('aria-label', 'Já falei');
    setStatus('Fale em voz alta e toque aqui');
    btn.addEventListener('click', () => {
      softTick();
      setStatus('✓ Muito bem!', 'good');
      btn.classList.add('done');
      onResult?.({ score: null, tier: 'good', self: true, tries: ++tries });
    });
    return wrap;
  }

  setStatus('Toque e fale');
  let listening = false;
  btn.addEventListener('click', async () => {
    if (listening) return stopListening();
    listening = true;
    btn.classList.add('listening');
    btn.classList.remove('done');
    setStatus('Ouvindo… pode falar', 'live');
    const res = await listen();
    listening = false;
    btn.classList.remove('listening');
    tries++;

    if (res.error === 'not-allowed' || res.error === 'service-not-allowed') {
      setStatus('Microfone bloqueado: clique no cadeado 🔒 ao lado do endereço e permita', 'warn');
      return;
    }
    if (!res.alternatives.length) {
      setStatus('Não ouvi. Toque e fale mais perto 🙂', 'warn');
      return;
    }
    const { score, matched } = scoreSpeech(target, res.alternatives);
    line?.markMatched?.(matched);
    const fb = feedbackFor(score);
    if (fb.tier === 'great') success();
    else softTick();
    if (fb.tier !== 'try') btn.classList.add('done');
    setStatus(fb.text, fb.tier);
    onResult?.({ score, tier: fb.tier, self: false, tries });
  });
  return wrap;
}

// Bloco completo: "Sua vez, diga:" + frase + tradução + ouvir + microfone.
// Devolve o elemento com .line, .play() e .playSlow().
export function speakPrompt({ en, pt, name, label = 'Sua vez, diga:', role = 'you', onResult, layout = 'stack' }) {
  const text = personalize(en, name);
  const line = karaokeLine(text, 'sp-en');
  const play = () => speakKaraoke(line, { role });
  const playSlow = () => speakKaraoke(line, { role, slow: true });
  const mic = micButton({ target: text, line, onResult });
  const el = h('div', { class: `speak-prompt ${layout}` },
    h('div', { class: 'sp-text' },
      h('div', { class: 'sp-label' }, `🎤 ${label}`),
      h('div', { class: 'sp-line' },
        line,
        h('span', { class: 'sp-listen' },
          h('button', { class: 'round-btn', type: 'button', title: 'Ouvir', 'aria-label': 'Ouvir', onclick: play }, '🔊'),
          h('button', { class: 'round-btn', type: 'button', title: 'Ouvir devagar', 'aria-label': 'Ouvir devagar', onclick: playSlow }, '🐢'))),
      pt ? h('div', { class: 'sp-pt' }, personalize(pt, name)) : null),
    mic);
  el.line = line;
  el.play = play;
  el.playSlow = playSlow;
  return el;
}
