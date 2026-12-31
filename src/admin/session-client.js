const CSRF_SESSION_KEY = 'live:admin-csrf';
const TRUSTED_HINT_KEY = 'live:admin-trusted-hint';

export function getAdminSessionToken() {
  return readStorage(sessionStorage, CSRF_SESSION_KEY);
}

export function saveAdminSessionToken(csrfToken, rememberDevice) {
  writeStorage(sessionStorage, CSRF_SESSION_KEY, csrfToken);
  if (rememberDevice) writeStorage(localStorage, TRUSTED_HINT_KEY, '1');
  else removeStorage(localStorage, TRUSTED_HINT_KEY);
}

export async function restoreAdminSessionToken() {
  return await restoreAdminSession() === 200;
}

// サーバーに残っているログインを確かめ、あれば鍵の控えを入れ直す。返すのは応答の番号（200 は残っている・401 は残っていない）。
async function restoreAdminSession() {
  const response = await fetch('/api/questions/admin/session', {
    method: 'GET',
    credentials: 'same-origin',
    headers: { accept: 'application/json' },
    cache: 'no-store',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) return response.status;
  if (!data.csrfToken) return 401;
  saveAdminSessionToken(data.csrfToken, Boolean(data.trusted));
  return 200;
}

// 解除できたら true。通信の失敗などで解除できなかったら false（端末の印も残し、もう一度押せるようにする）。
export async function revokeAdminSession({ all = false } = {}) {
  // 画面を開き直した直後などで鍵の控えがないときも、残っているログインを確かめてから解除する
  if (!getAdminSessionToken()) {
    const status = await restoreAdminSession().catch(() => 0);
    if (status !== 200 && status !== 401) return false;
  }
  const csrfToken = getAdminSessionToken();
  if (csrfToken) {
    const response = await fetch(`/api/questions/admin/session/${all ? 'logout-all' : 'logout'}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', 'x-admin-csrf': csrfToken },
      body: '{}',
    }).catch(() => null);
    // 401 は、もうログインが切れている
    if (!response || (!response.ok && response.status !== 401)) return false;
  }
  clearAdminSessionToken();
  return true;
}

export function clearAdminSessionToken() {
  removeStorage(sessionStorage, CSRF_SESSION_KEY);
  removeStorage(sessionStorage, 'live:admin-session');
  removeStorage(localStorage, 'live:trusted-admin-session');
  removeStorage(localStorage, TRUSTED_HINT_KEY);
}

export function hasTrustedAdminSession() {
  return readStorage(localStorage, TRUSTED_HINT_KEY) === '1';
}

function readStorage(storage, key) {
  try { return storage.getItem(key) || ''; } catch (error) { return ''; }
}

function writeStorage(storage, key, value) {
  try { storage.setItem(key, String(value || '')); } catch (error) { /* no-op */ }
}

function removeStorage(storage, key) {
  try { storage.removeItem(key); } catch (error) { /* no-op */ }
}
