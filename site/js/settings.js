// Ajustes: voz, velocidade, nuvem, cópia de segurança.

import { h, clear, button, toast, bilingual, speakKaraoke } from './ui.js';
import { englishVoices, setSpeechSettings, canListen } from './speech.js';
import { micPractice } from './practice.js';
import { emptyState, mergeStates, saveState, loadSecrets } from './state.js';
import { connect, disconnect, pushNow, onSyncStatus, syncEnabled } from './sync.js';

export function renderSettings(root, ctx) {
  const { state, save } = ctx;
  const wrap = h('div', { class: 'page' });
  clear(root).append(wrap);
  wrap.append(h('h1', {}, '⚙️ Ajustes'));

  // ---- Nome ----
  const nameInput = h('input', { type: 'text', value: state.name || '' });
  wrap.append(h('section', { class: 'card' },
    h('h2', {}, '🙂 Seu nome'),
    h('div', { class: 'row' }, nameInput, button('Salvar', () => {
      state.name = nameInput.value.trim();
      save();
      ctx.refreshHeader();
      toast('Nome salvo ✓');
    }))));

  // ---- Voz ----
  const voices = englishVoices();
  const sel = h('select', {}, h('option', { value: '' }, 'Automática (recomendada)'),
    voices.map((v) => h('option', { value: v.voiceURI, selected: v.voiceURI === state.settings.voiceURI }, `${v.name} (${v.lang})`)));
  const rate = h('input', { type: 'range', min: '0.6', max: '1.1', step: '0.05', value: String(state.settings.rate) });
  const rateLabel = h('span', { class: 'muted' }, speedName(state.settings.rate));
  const sample = bilingual('Hello! Nice to meet you.', 'Olá! Prazer em te conhecer.');
  const apply = () => {
    state.settings.voiceURI = sel.value;
    state.settings.rate = Number(rate.value);
    rateLabel.textContent = speedName(state.settings.rate);
    setSpeechSettings(state.settings);
    save();
  };
  sel.addEventListener('change', () => {
    apply();
    speakKaraoke(sample.line);
  });
  rate.addEventListener('input', apply);
  rate.addEventListener('change', () => speakKaraoke(sample.line));
  wrap.append(h('section', { class: 'card' },
    h('h2', {}, '🗣️ Voz da Rose'),
    voices.length ? sel : h('p', { class: 'warn' }, 'Este navegador não tem vozes em inglês. Use o Google Chrome ou o Microsoft Edge.'),
    h('label', { class: 'field' }, 'Velocidade da fala ', rateLabel, rate),
    h('div', { class: 'row' }, button('🔊 Testar', () => speakKaraoke(sample.line)), sample)));

  // ---- Microfone ----
  const micBox = h('div');
  const micLine = bilingual('Hello!', 'Olá!', {});
  wrap.append(h('section', { class: 'card' },
    h('h2', {}, '🎤 Microfone'),
    canListen()
      ? h('p', {}, 'Para testar, clique em "Falar" e diga “Hello!”.')
      : h('p', { class: 'warn' }, 'Este navegador não reconhece fala. No Google Chrome ou no Microsoft Edge você pode falar e receber retorno. Aqui, use o botão “Já falei”.'),
    micLine, micBox));
  micBox.append(micPractice({ target: 'Hello', line: micLine.line }));

  // ---- Nuvem ----
  const cloud = h('section', { class: 'card' });
  wrap.append(cloud);
  const statusEl = h('div', { class: 'sync-status' });
  let unsub = null;
  unsub = onSyncStatus((s) => {
    if (unsub && !cloud.isConnected) return unsub();
    statusEl.textContent = { ok: '☁️ ', busy: '⏳ ', error: '⚠️ ', off: '💤 ' }[s.state] + s.message;
    statusEl.className = `sync-status ${s.state}`;
  });
  function renderCloud() {
    clear(cloud).append(h('h2', {}, '☁️ Salvar progresso na nuvem'));
    if (syncEnabled()) {
      cloud.append(
        h('p', {}, 'Conectado! Seu progresso é guardado num Gist secreto da sua conta do GitHub e funciona em qualquer computador: basta colar o mesmo token.'),
        statusEl,
        h('div', { class: 'row' },
          button('Salvar agora', () => pushNow(state)),
          button('Desconectar', () => {
            disconnect();
            renderCloud();
          }, 'ghost')));
      return;
    }
    const token = h('input', { type: 'password', placeholder: 'Cole aqui o token (começa com ghp_ ou github_pat_)', autocomplete: 'off' });
    const go = button('Conectar', async () => {
      if (!token.value.trim()) return;
      go.disabled = true;
      try {
        const merged = await connect(state, token.value.trim());
        ctx.replaceState(merged);
        toast('Conectado! Progresso salvo na nuvem ☁️');
        renderCloud();
      } catch {
        go.disabled = false;
      }
    }, 'primary');
    cloud.append(
      h('p', {}, 'Assim o progresso não se perde se limpar o navegador ou trocar de computador. Faça uma vez só:'),
      h('ol', {},
        h('li', {}, 'Entre na sua conta do GitHub e abra ', h('a', { href: 'https://github.com/settings/tokens/new?scopes=gist&description=App%20de%20ingles', target: '_blank', rel: 'noopener' }, 'esta página de criação de token'), '.'),
        h('li', {}, 'Em “Expiration”, escolha “No expiration”. Deixe marcada só a opção “gist”.'),
        h('li', {}, 'Clique em “Generate token”, copie o código e cole abaixo.')),
      h('div', { class: 'row' }, token, go),
      statusEl);
  }
  renderCloud();

  // ---- Cópia de segurança ----
  const fileInput = h('input', { type: 'file', accept: 'application/json', hidden: true });
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data || typeof data !== 'object' || !data.items) throw new Error('arquivo inválido');
      ctx.replaceState(mergeStates(state, data));
      toast('Cópia restaurada ✓');
    } catch {
      toast('Não consegui ler esse arquivo 😕');
    }
  });
  wrap.append(h('section', { class: 'card' },
    h('h2', {}, '💾 Cópia de segurança'),
    h('p', {}, 'Baixe um arquivo com todo o seu progresso, ou restaure um que você baixou antes.'),
    h('div', { class: 'row' },
      button('⬇️ Baixar cópia', () => {
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
        const a = h('a', { href: URL.createObjectURL(blob), download: `progresso-ingles-${new Date().toISOString().slice(0, 10)}.json` });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }),
      button('⬆️ Restaurar cópia', () => fileInput.click()),
      fileInput)));

  // ---- Recomeçar ----
  wrap.append(h('section', { class: 'card danger' },
    h('h2', {}, '🧹 Recomeçar do zero'),
    h('p', {}, 'Apaga todo o progresso deste computador' + (loadSecrets().gistId ? ' e da nuvem.' : '.')),
    button('Apagar progresso', () => {
      if (!confirm('Tem certeza? Todo o progresso será apagado.')) return;
      if (!confirm('Última confirmação: apagar mesmo?')) return;
      const fresh = emptyState();
      fresh.updatedAt = Date.now();
      saveState(fresh, { touch: false });
      ctx.replaceState(fresh, { force: true });
      pushNow(fresh);
      ctx.go('chat');
    }, 'danger')));
}

function speedName(r) {
  if (r <= 0.7) return '(bem devagar)';
  if (r <= 0.85) return '(devagar)';
  if (r <= 0.95) return '(normal)';
  return '(rápida)';
}
