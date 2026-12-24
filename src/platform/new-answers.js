// 作った人への「新しく◯人が答えました」（2026-12-24 本人 OK・改善案11・日本語だけ）。
// - この端末で作ったクイズ（最近作った診断・新しい5つまで）に、前に見たときより答えた人が増えていたら、トップと作る画面の下に小さく出す。
// - 見た人数は、この端末の中だけに置く。サーバーへは、クイズの番号と管理の鍵だけを送って、答えた人数だけを受け取る（名前や答えは受け取らない）。
// - トップの大きなボタンなど、今ある物の場所は動かさない（画面の下に重ねて出す）。閉じるか、回答管理を開くと、次に増えるまで出ない。
const HISTORY_KEY = 'watachan-challenge-manage-history:v1';
const SEEN_KEY = 'watachan-challenge-seen-answers:v1';
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_ROOMS = 5;

function read(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}
function seenCounts() {
  const value = read(SEEN_KEY);
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

// 回答管理を開いた・更新したときの人数を「見た」とする。減っても（再挑戦の途中など）下げない。
export function rememberSeenAnswers(code, count) {
  if (!/^[A-Z2-9]{8}$/.test(code || '') || !Number.isInteger(Number(count))) return;
  const seen = seenCounts();
  if (Number(seen[code]) >= Number(count)) return;
  const next = Object.fromEntries([[code, Number(count)], ...Object.entries(seen).filter(([key]) => key !== code)].slice(0, 50));
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)); } catch { /* 出し分けができないだけ */ }
}

export function recentRooms(now = Date.now()) {
  const history = read(HISTORY_KEY);
  return (Array.isArray(history) ? history : [])
    .filter((item) => /^[A-Z2-9]{8}$/.test(item?.code) && /^[a-f0-9]{48}$/i.test(item?.token) && !(Number(item.updatedAt) > 0 && now - Number(item.updatedAt) > KEEP_MS))
    .slice(0, MAX_ROOMS).map(({ code, token }) => ({ code, token }));
}

// 増えた人数の合計と、いちばん増えたクイズ。見た記録のないクイズ（この仕組みより前に作ったもの）は、今の人数を覚えるだけ。
export function countNewAnswers(rooms, seen) {
  const fresh = rooms.filter(({ code }) => Number.isInteger(seen[code])).map(({ code, completed }) => ({ code, added: Math.max(0, completed - seen[code]) }));
  const top = fresh.reduce((best, item) => (item.added > (best?.added || 0) ? item : best), null);
  return top ? { total: fresh.reduce((sum, { added }) => sum + added, 0), code: top.code } : null;
}

export async function showNewAnswers() {
  if (document.documentElement.lang !== 'ja' || document.getElementById('new-answers')) return;
  const rooms = recentRooms();
  if (!rooms.length) return;
  let counts;
  try {
    const response = await fetch('/api/challenge/new-answers', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rooms }) });
    if (!response.ok) return;
    counts = (await response.json()).rooms || [];
  } catch { return; }
  const seen = seenCounts();
  const news = countNewAnswers(counts, seen);
  counts.filter(({ code }) => !Number.isInteger(seen[code])).forEach(({ code, completed }) => rememberSeenAnswers(code, completed));
  if (!news) return;
  const bar = document.createElement('aside');
  bar.id = 'new-answers';
  bar.setAttribute('role', 'status');
  bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:50;display:flex;align-items:center;gap:8px;max-width:440px;margin:0 auto;padding:10px 8px 10px 14px;border:2.5px solid #191919;border-radius:16px;background:#ffe26b;color:#191919;box-shadow:3px 4px 0 #191919;font-weight:800;line-height:1.45';
  const text = document.createElement('p');
  text.style.cssText = 'flex:1;margin:0;font-size:14px';
  for (const part of ['あなたのクイズに、', `新しく${news.total}人が答えました`]) {
    const span = document.createElement('span');
    span.style.display = 'inline-block';
    span.textContent = part;
    text.append(span);
  }
  const link = document.createElement('a');
  link.href = `/challenge/manage?room=${news.code}`;
  link.textContent = '見る';
  link.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;min-width:56px;min-height:44px;border-radius:12px;background:#191919;color:#fff;text-decoration:none';
  const close = document.createElement('button');
  close.type = 'button';
  close.setAttribute('aria-label', '閉じる');
  close.textContent = '×';
  close.style.cssText = 'width:44px;height:44px;border:0;background:none;color:inherit;font-size:22px;font-weight:800;cursor:pointer';
  close.addEventListener('click', () => {
    counts.forEach(({ code, completed }) => rememberSeenAnswers(code, completed));
    bar.remove();
  });
  bar.append(text, link, close);
  // 作り始めたら、問題のボタンに重ならないように下げる（次に開いたときにまた出る）
  document.addEventListener('click', (event) => { if (event.target.closest?.('[data-action="start-create"], [data-action="resume-create"], [data-action="resume-earlier"]')) bar.remove(); });
  document.body.append(bar);
}
