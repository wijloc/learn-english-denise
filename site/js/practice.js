// Botão de microfone com retorno sempre encorajador.

import { canListen, listen, stopListening, scoreSpeech } from './speech.js';
import { h, pick } from './ui.js';
import { success, softTick } from './audio.js';

const GREAT = ['Perfeito! 🎉', 'Que pronúncia linda! 🌟', 'Excelente! 👏', 'Isso mesmo! 🎶'];
const GOOD = ['Muito bem! As palavras em verde saíram ótimas.', 'Ótimo! Você está quase lá. 💪', 'Bom demais! Mais uma e fica perfeito.'];
const TRY = ['Boa tentativa! Ouça mais uma vez e tente de novo. 🙂', 'Você está pegando o ritmo! Tente mais uma vez.', 'Cada tentativa conta! Vamos de novo?'];

export function feedbackFor(score) {
  if (score >= 0.8) return { tier: 'great', text: pick(GREAT) };
  if (score >= 0.5) return { tier: 'good', text: pick(GOOD) };
  return { tier: 'try', text: pick(TRY) };
}

// target: texto esperado; line: linha de karaokê (para pintar as palavras)
// onResult({ score, tier, self }) é chamado a cada tentativa.
export function micPractice({ target, line, onResult, label = '🎤 Falar' }) {
  const feedback = h('div', { class: 'feedback', 'aria-live': 'polite' });
  const wrap = h('div', { class: 'mic-wrap' });
  let tries = 0;

  if (!canListen()) {
    const btn = h('button', { class: 'btn mic', type: 'button' }, '🗣️ Já falei em voz alta!');
    btn.addEventListener('click', () => {
      softTick();
      feedback.textContent = 'Muito bem! Falar em voz alta é o que faz a diferença. 💪';
      feedback.className = 'feedback good';
      onResult?.({ score: null, tier: 'good', self: true, tries: ++tries });
    });
    wrap.append(btn, feedback);
    return wrap;
  }

  const btn = h('button', { class: 'btn mic', type: 'button' }, label);
  let listening = false;
  btn.addEventListener('click', async () => {
    if (listening) {
      stopListening();
      return;
    }
    listening = true;
    btn.classList.add('listening');
    btn.textContent = '⏺️ Ouvindo… (toque para parar)';
    feedback.className = 'feedback';
    feedback.textContent = 'Pode falar 🙂';
    const res = await listen({ onInterim: (t) => (feedback.textContent = `“${t}”`) });
    listening = false;
    btn.classList.remove('listening');
    btn.textContent = '🎤 Falar de novo';
    tries++;

    if (res.error === 'not-allowed' || res.error === 'service-not-allowed') {
      feedback.className = 'feedback warn';
      feedback.textContent = 'O microfone está bloqueado. Clique no cadeado 🔒 ao lado do endereço do site e permita o microfone.';
      return;
    }
    if (!res.alternatives.length) {
      feedback.className = 'feedback warn';
      feedback.textContent = 'Não consegui ouvir. Fale pertinho do microfone, sem pressa. 🙂';
      return;
    }
    const { score, matched, heard } = scoreSpeech(target, res.alternatives);
    line?.markMatched?.(matched);
    const fb = feedbackFor(score);
    if (fb.tier === 'great') success();
    else softTick();
    feedback.className = `feedback ${fb.tier}`;
    feedback.replaceChildren(h('div', {}, fb.text), h('div', { class: 'heard' }, `Ouvi: “${heard}”`));
    onResult?.({ score, tier: fb.tier, self: false, tries });
  });
  wrap.append(btn, feedback);
  return wrap;
}
