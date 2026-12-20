// Sincronização do progresso com um GitHub Gist secreto.
// Precisa só de um token do GitHub com permissão "gist".
// O Gist é encontrado automaticamente pelo nome do arquivo, então em outro
// aparelho basta colar o mesmo token.

import { loadSecrets, saveSecrets, mergeStates } from './state.js';

const FILE = 'english-orchestra-progress.json';
const API = 'https://api.github.com';

let pushTimer = null;
let status = { state: 'off', message: 'Sincronização desligada' };
const statusListeners = new Set();

function setStatus(state, message) {
  status = { state, message };
  for (const fn of statusListeners) fn(status);
}

export function onSyncStatus(fn) {
  statusListeners.add(fn);
  fn(status);
  return () => statusListeners.delete(fn);
}

export function syncEnabled() {
  return Boolean(loadSecrets().githubToken);
}

async function gh(path, { method = 'GET', body, token, keepalive = false } = {}) {
  const res = await fetch(API + path, {
    method,
    keepalive,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const err = new Error(`GitHub respondeu ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.status === 204 ? null : res.json();
}

async function findGist(token) {
  for (let page = 1; page <= 5; page++) {
    const gists = await gh(`/gists?per_page=100&page=${page}`, { token });
    const hit = gists.find((g) => g.files && g.files[FILE]);
    if (hit) return hit.id;
    if (gists.length < 100) break;
  }
  return null;
}

async function readGist(token, gistId) {
  const gist = await gh(`/gists/${gistId}`, { token });
  const file = gist.files[FILE];
  if (!file) return null;
  let text = file.content;
  if (file.truncated) {
    const raw = await fetch(file.raw_url);
    text = await raw.text();
  }
  return JSON.parse(text);
}

// Conecta (ou reconecta) e devolve o estado mesclado.
export async function connect(localState, token) {
  const secrets = loadSecrets();
  token = token || secrets.githubToken;
  if (!token) throw new Error('Sem token');
  setStatus('busy', 'Conectando…');
  try {
    let gistId = secrets.gistId || (await findGist(token));
    let merged = localState;
    if (gistId) {
      try {
        const remote = await readGist(token, gistId);
        merged = mergeStates(localState, remote);
      } catch (e) {
        if (e.status !== 404) throw e;
        gistId = null;
      }
    }
    if (!gistId) {
      const created = await gh('/gists', {
        method: 'POST',
        token,
        body: {
          description: 'Progresso do app de inglês (não apagar)',
          public: false,
          files: { [FILE]: { content: JSON.stringify(merged) } },
        },
      });
      gistId = created.id;
    }
    saveSecrets({ ...loadSecrets(), githubToken: token, gistId });
    setStatus('ok', 'Progresso salvo na nuvem');
    return merged;
  } catch (e) {
    setStatus('error', e.status === 401 ? 'Token inválido ou expirado' : 'Sem conexão com a nuvem agora');
    throw e;
  }
}

export async function pushNow(state, { keepalive = false } = {}) {
  const { githubToken, gistId } = loadSecrets();
  if (!githubToken || !gistId) return;
  clearTimeout(pushTimer);
  setStatus('busy', 'Salvando na nuvem…');
  try {
    await gh(`/gists/${gistId}`, {
      method: 'PATCH',
      token: githubToken,
      keepalive,
      body: { files: { [FILE]: { content: JSON.stringify(state) } } },
    });
    setStatus('ok', 'Progresso salvo na nuvem');
  } catch (e) {
    setStatus('error', 'Não consegui salvar na nuvem (fica salvo aqui e tento de novo)');
  }
}

export function schedulePush(state) {
  if (!syncEnabled()) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => pushNow(state), 2500);
}

export function disconnect() {
  const s = loadSecrets();
  delete s.githubToken;
  delete s.gistId;
  saveSecrets(s);
  setStatus('off', 'Sincronização desligada');
}
