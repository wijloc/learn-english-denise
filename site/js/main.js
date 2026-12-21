import { h, clear } from './ui.js';
import { initVoices, setSpeechSettings, stopSpeaking, stopListening } from './speech.js';
import { loadState, saveState, onSave, levelFor, streakStatus, learnedWordsCount } from './state.js';
import { connect, schedulePush, pushNow, syncEnabled, onSyncStatus } from './sync.js';
import { getLessonById } from './content.js';
import { renderChat } from './chat.js';
import { startLesson } from './lesson.js';
import { renderRepertoire } from './repertoire.js';
import { renderSettings } from './settings.js';

const state = loadState();
const header = document.getElementById('app-header');
const main = document.getElementById('app-main');
let currentView = 'chat';

const ctx = {
  state,
  save: () => saveState(state),
  go,
  refreshHeader: renderHeader,
  // Troca todo o progresso mantendo o mesmo objeto (as telas guardam a referência).
  replaceState(next, { force = false } = {}) {
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, next);
    setSpeechSettings(state.settings);
    if (!force) saveState(state, { touch: false });
    renderHeader();
    go(currentView === 'lesson' ? 'chat' : currentView);
  },
};

onSave(() => {
  renderHeader();
  schedulePush(state);
});

function go(view, arg) {
  stopSpeaking();
  stopListening();
  currentView = view;
  // Conversa e aula ocupam a tela inteira e rolam por dentro; as outras páginas rolam normalmente.
  main.dataset.view = view === 'review' ? 'lesson' : view;
  main.scrollTop = 0;
  renderHeader();
  if (view === 'lesson' || view === 'review') {
    const lesson = view === 'lesson' ? getLessonById(arg, state) : null;
    currentView = 'lesson';
    startLesson({
      root: main,
      ctx,
      lesson,
      mode: view === 'review' ? 'review' : 'full',
      onFinish: ({ goto } = {}) => go(goto === 'review' ? 'review' : goto || 'chat'),
    });
    renderHeader();
    return;
  }
  if (view === 'repertoire') return renderRepertoire(main, ctx);
  if (view === 'settings') return renderSettings(main, ctx);
  renderChat(main, ctx);
}

let syncState = { state: 'off' };
onSyncStatus((s) => {
  syncState = s;
  const el = document.getElementById('sync-dot');
  if (el) {
    el.className = `sync-dot ${s.state}`;
    el.title = s.message;
  }
});

function renderHeader() {
  const lvl = levelFor(state.notes);
  const st = streakStatus(state);
  const nav = (id, label) => h('button', { class: `nav-btn ${currentView === id ? 'active' : ''}`, type: 'button', onclick: () => go(id) }, label);
  clear(header).append(
    h('div', { class: 'brand' }, h('span', { class: 'logo' }, '🎻'), h('span', {}, 'Orquestra de Inglês')),
    h('div', { class: 'stats' },
      h('span', { class: 'stat', title: `Nível ${lvl.n}: ${lvl.name}` }, '🎵 ', h('b', {}, state.notes), ' notas'),
      h('span', { class: 'stat', title: 'Dias seguidos praticando' }, '📅 ', h('b', {}, st.current), st.current === 1 ? ' dia' : ' dias'),
      state.streak.restDays ? h('span', { class: 'stat', title: 'Dias de descanso: faltar nesses dias não zera sua sequência' }, '🌿 ', h('b', {}, state.streak.restDays)) : null,
      h('span', { class: 'stat', title: 'Palavras que você já conhece' }, '📚 ', h('b', {}, learnedWordsCount(state)), ' palavras')),
    h('nav', {},
      nav('chat', '💬 Conversa'),
      nav('repertoire', '🎶 Repertório'),
      nav('settings', '⚙️ Ajustes'),
      syncEnabled() ? h('span', { id: 'sync-dot', class: `sync-dot ${syncState.state}`, title: syncState.message || '' }, '☁️') : null),
  );
}

async function boot() {
  setSpeechSettings(state.settings);
  renderHeader();
  main.append(h('p', { class: 'loading' }, '🎻 Afinando os instrumentos…'));
  await initVoices();
  if (syncEnabled()) {
    try {
      const merged = await connect(state);
      ctx.replaceState(merged);
      return;
    } catch {
      // segue com o progresso local
    }
  }
  go('chat');
}

// Ao fechar a aba, tenta salvar na nuvem o que faltou.
window.addEventListener('pagehide', () => {
  if (syncEnabled()) pushNow(state, { keepalive: true });
});

boot();
