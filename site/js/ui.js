// Utilitários de interface.

import { speak } from './speech.js';
import { personalize } from './content.js';

// h('div', {class: 'x', onclick}, ...filhos)
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Texto em inglês com palavras destacáveis (karaokê).
export function karaokeLine(text, cls = '') {
  const words = text.split(/\s+/).filter(Boolean);
  const spans = words.map((w) => h('span', { class: 'kw' }, w));
  const el = h('span', { class: `karaoke ${cls}` });
  spans.forEach((s, i) => {
    el.append(s);
    if (i < spans.length - 1) el.append(' ');
  });
  el.highlight = (i) => spans.forEach((s, j) => s.classList.toggle('on', j === i));
  el.markMatched = (matched) =>
    spans.forEach((s, j) => {
      s.classList.toggle('hit', Boolean(matched[j]));
      s.classList.toggle('miss', matched[j] === false);
    });
  el.text = text;
  return el;
}

// Fala um texto destacando as palavras numa linha de karaokê.
export function speakKaraoke(line, opts = {}) {
  return speak(line.text, { ...opts, onWord: (i) => line.highlight(i) });
}

// Bloco bilíngue: inglês (grande, com karaokê) + português (apoio).
export function bilingual(en, pt, { name, big = false } = {}) {
  const enText = personalize(en, name);
  const line = karaokeLine(enText, big ? 'big' : '');
  const block = h('div', { class: 'bi' }, h('div', { class: 'en' }, line), h('div', { class: 'pt' }, personalize(pt, name)));
  block.line = line;
  return block;
}

export function button(label, onclick, cls = '') {
  return h('button', { class: `btn ${cls}`, onclick, type: 'button' }, label);
}

export function toast(msg, ms = 2600) {
  const t = h('div', { class: 'toast' }, msg);
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.remove(), 400);
  }, ms);
}

export function confetti(container = document.body) {
  const box = h('div', { class: 'confetti' });
  const symbols = ['🎵', '🎶', '✨', '🎼', '⭐'];
  for (let i = 0; i < 26; i++) {
    const s = h('span', {}, symbols[i % symbols.length]);
    s.style.left = Math.random() * 100 + '%';
    s.style.animationDelay = Math.random() * 0.8 + 's';
    s.style.fontSize = 18 + Math.random() * 22 + 'px';
    box.append(s);
  }
  container.append(box);
  setTimeout(() => box.remove(), 3500);
}

export function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
