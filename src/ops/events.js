// Operational events (errors, security signals). Since LIVE and its operations
// console were removed (2026-11-15) these go to Workers Logs only, not to D1.
const MAX_TEXT = 500;

export async function recordOpsEvent(env, input = {}) {
  const event = {
    at: new Date().toISOString(),
    category: String(input.category || 'application').slice(0, 40),
    severity: String(input.severity || 'info').slice(0, 20),
    eventType: String(input.eventType || 'event').slice(0, 80),
    message: String(input.message || '').slice(0, MAX_TEXT),
    metadata: input.metadata && typeof input.metadata === 'object' ? input.metadata : {},
  };
  const line = JSON.stringify({ opsEvent: event }).slice(0, 4000);
  if (event.severity === 'critical' || event.severity === 'error') console.error(line);
  else console.warn(line);
  return event;
}

// 2026-12-04（Astra 見直し05）：運用ログに部屋の番号やクエリを残さない。
// 部屋の番号（大文字・数字8けた）の区切りを「:room」に置きかえた、固定の経路名にする。
export function redactRoute(path) {
  return String(path || '').split(/[?#]/)[0].slice(0, 200).replace(/\/[A-Z2-9]{8}(?=\/|$)/g, '/:room');
}

// CSP の報告の住所は、どのページ・どこへの読み込みかが分かれば足りる。
// クエリ・ハッシュ・利用者の情報を落とし、http(s) は「ホスト＋部屋の番号を伏せた経路」、それ以外は種類だけにする。
export function redactReportUri(value, { keepPath = true } = {}) {
  const text = String(value || '').replace(/\p{Cc}/gu, ' ').trim();
  if (!text) return '';
  if (/^(?:inline|eval|wasm-eval|self|data|blob|about|trusted-types-policy|trusted-types-sink)$/i.test(text)) return text.toLowerCase();
  try {
    const url = new URL(text);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return url.protocol.replace(/:$/, '');
    return keepPath ? `${url.origin}${redactRoute(url.pathname)}` : url.origin;
  } catch {
    return 'invalid';
  }
}
