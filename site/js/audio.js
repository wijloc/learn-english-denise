// Pequenos sons musicais (Web Audio), para a sensação de "orquestra":
// cada fala da pessoa vira uma nota de uma melodia que se completa no fim.

let ctx = null;
function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Melodia pentatônica simples (Dó maior) — soa bem em qualquer ordem.
export const MELODY = [523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 659.25, 783.99, 1046.5];

export function playNote(freq, { at = 0, dur = 0.45, vol = 0.18, type = 'triangle' } = {}) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + at;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export function chord(freqs, opts = {}) {
  freqs.forEach((f) => playNote(f, { vol: 0.1, dur: 0.9, ...opts }));
}

export function melodyNote(index) {
  playNote(MELODY[index % MELODY.length]);
}

export function playMelody(count, { gap = 0.22 } = {}) {
  for (let i = 0; i < count; i++) playNote(MELODY[i % MELODY.length], { at: i * gap, dur: 0.5 });
  // acorde final
  setTimeout(() => chord([523.25, 659.25, 783.99, 1046.5]), count * gap * 1000 + 100);
}

export function softTick() {
  playNote(659.25, { dur: 0.25, vol: 0.08, type: 'sine' });
}

export function success() {
  playNote(783.99, { dur: 0.3, vol: 0.12 });
  playNote(1046.5, { at: 0.12, dur: 0.45, vol: 0.12 });
}
