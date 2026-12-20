// Voz: falar (síntese) e ouvir (reconhecimento), usando só o navegador.

const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
const keepAlive = []; // evita que o Chrome descarte a fala antes do fim

let voices = [];
let settings = { rate: 0.85, voiceURI: '' };

const FEMALE = /samantha|aria|jenny|zira|female|karen|moira|tessa|serena|allison|ava|susan|victoria|emma|libby|sonia|michelle|joanna|salli|kimberly|hazel|natasha|catherine|nicky|google us english/i;
const MALE = /daniel|alex\b|fred|david|mark|guy|ryan|male|tom\b|aaron|arthur|christopher|eric|andrew|brian|roger|steffan|george|oliver|rishi|matthew|justin/i;

export function initVoices() {
  if (!synth) return Promise.resolve([]);
  return new Promise((resolve) => {
    const load = () => {
      voices = synth.getVoices().filter((v) => /^en[-_]/i.test(v.lang));
      if (voices.length) resolve(voices);
    };
    load();
    synth.addEventListener?.('voiceschanged', () => {
      load();
      resolve(voices);
    });
    setTimeout(() => resolve(voices), 1500);
  });
}

export function englishVoices() {
  return voices;
}

export function setSpeechSettings(s) {
  settings = { ...settings, ...s };
}

function rankVoices(gender) {
  const re = gender === 'male' ? MALE : FEMALE;
  return [...voices].sort((a, b) => score(b) - score(a));
  function score(v) {
    let s = 0;
    if (/en[-_]US/i.test(v.lang)) s += 3;
    else if (/en[-_]GB/i.test(v.lang)) s += 2;
    if (re.test(v.name)) s += 5;
    if (/natural|neural|online|premium|enhanced/i.test(v.name)) s += 2;
    if (v.localService) s += 1; // vozes locais costumam disparar o destaque de palavras
    return s;
  }
}

// role: 'tutor' | 'you' | 'female' | 'male'
export function voiceFor(role) {
  if (!voices.length) return null;
  if (role === 'tutor' || role === 'you') {
    const chosen = voices.find((v) => v.voiceURI === settings.voiceURI);
    if (chosen) return chosen;
    return rankVoices('female')[0];
  }
  const ranked = rankVoices(role);
  const tutor = voiceFor('tutor');
  // personagens com voz diferente da tutora, quando possível
  return ranked.find((v) => v !== tutor) || ranked[0];
}

export function canSpeak() {
  return Boolean(synth);
}

export function stopSpeaking() {
  if (synth) synth.cancel();
}

// Fala um texto. onWord(i) é chamado a cada palavra (para o karaokê).
export function speak(text, { role = 'tutor', slow = false, onWord, pitch } = {}) {
  if (!synth) return Promise.resolve();
  synth.cancel();
  const words = text.split(/\s+/).filter(Boolean);
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    const v = voiceFor(role);
    if (v) {
      u.voice = v;
      u.lang = v.lang;
    } else {
      u.lang = 'en-US';
    }
    u.rate = slow ? Math.max(0.5, settings.rate - 0.3) : settings.rate;
    u.pitch = pitch ?? (role === 'male' ? 0.9 : 1);

    // Mapa de posição do caractere -> índice da palavra
    const starts = [];
    let pos = 0;
    for (const w of words) {
      const at = text.indexOf(w, pos);
      starts.push(at);
      pos = at + w.length;
    }

    let gotBoundary = false;
    let fallbackTimer = null;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearInterval(fallbackTimer);
      onWord?.(-1);
      const i = keepAlive.indexOf(u);
      if (i >= 0) keepAlive.splice(i, 1);
      resolve();
    };

    u.onboundary = (e) => {
      if (e.name && e.name !== 'word') return;
      gotBoundary = true;
      let idx = 0;
      for (let i = 0; i < starts.length; i++) if (starts[i] <= e.charIndex) idx = i;
      onWord?.(idx);
    };
    u.onstart = () => {
      onWord?.(0);
      // Algumas vozes (ex.: Google) não avisam cada palavra: estimamos o ritmo.
      if (onWord) {
        const perWord = 380 / u.rate;
        let i = 0;
        setTimeout(() => {
          if (gotBoundary || finished) return;
          fallbackTimer = setInterval(() => {
            i += 1;
            if (i >= words.length) return clearInterval(fallbackTimer);
            onWord(i);
          }, perWord);
        }, perWord);
      }
    };
    u.onend = finish;
    u.onerror = finish;
    keepAlive.push(u);
    synth.speak(u);
    // rede de segurança caso o navegador não dispare onend
    setTimeout(finish, 2500 + text.length * 160 / u.rate);
  });
}

// ---------- Reconhecimento de fala ----------

const Recognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

export function canListen() {
  return Boolean(Recognition);
}

let activeRec = null;

export function stopListening() {
  if (activeRec) activeRec.stop();
}

// Ouve uma fala. Resolve com { alternatives: [texto...], error? }.
export function listen({ onInterim, maxMs = 9000 } = {}) {
  if (!Recognition) return Promise.resolve({ alternatives: [], error: 'unsupported' });
  stopSpeaking();
  return new Promise((resolve) => {
    const rec = new Recognition();
    activeRec = rec;
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    rec.continuous = false;
    let alternatives = [];
    let interim = [];
    let error = null;
    const timer = setTimeout(() => rec.stop(), maxMs);
    rec.onresult = (e) => {
      const res = e.results[e.results.length - 1];
      const alts = [];
      for (let i = 0; i < res.length; i++) alts.push(res[i].transcript);
      if (res.isFinal) alternatives = alts;
      else {
        interim = alts;
        onInterim?.(alts[0]);
      }
    };
    rec.onerror = (e) => {
      error = e.error;
    };
    rec.onend = () => {
      clearTimeout(timer);
      activeRec = null;
      resolve({ alternatives: alternatives.length ? alternatives : interim, error });
    };
    try {
      rec.start();
    } catch (e) {
      clearTimeout(timer);
      resolve({ alternatives: [], error: 'start-failed' });
    }
  });
}

// ---------- Pontuação da fala ----------

const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const CONTRACTIONS = {
  "i'm": 'i am', "it's": 'it is', "that's": 'that is', "let's": 'let us', "don't": 'do not', "i'll": 'i will',
  "you're": 'you are', "he's": 'he is', "she's": 'she is', "what's": 'what is', "where's": 'where is', "can't": 'can not', "cannot": 'can not',
};

export function speechWords(text) {
  let t = String(text).toLowerCase().replace(/[’`]/g, "'");
  t = t.replace(/\b[a-z]+'[a-z]+\b/g, (m) => CONTRACTIONS[m] || m.replace(/'/g, ''));
  t = t.replace(/\b\d+\b/g, (n) => NUMBERS[+n] || n);
  return t.replace(/[^a-z0-9'\s]/g, ' ').split(/\s+/).filter(Boolean);
}

function editDistance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

function wordMatches(target, heard) {
  if (target === heard) return true;
  if (target.length >= 4 && editDistance(target, heard) <= 1) return true;
  if (target.length >= 7 && editDistance(target, heard) <= 2) return true;
  return false;
}

// Compara o que se esperava com o que foi ouvido.
// Devolve { score: 0..1, matched: [bool por palavra-alvo], heard }
export function scoreSpeech(target, alternatives) {
  const targetWords = speechWords(target);
  let best = { score: 0, matched: targetWords.map(() => false), heard: alternatives[0] || '' };
  for (const alt of alternatives) {
    const heard = speechWords(alt);
    const used = new Array(heard.length).fill(false);
    const matched = targetWords.map((tw) => {
      const j = heard.findIndex((hw, k) => !used[k] && wordMatches(tw, hw));
      if (j >= 0) used[j] = true;
      return j >= 0;
    });
    const score = targetWords.length ? matched.filter(Boolean).length / targetWords.length : 0;
    if (score > best.score) best = { score, matched, heard: alt };
  }
  return best;
}
