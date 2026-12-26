// 読みものに載せる「実際の画面」の写しを撮る（2026-12-26）。手元の試しのサーバーだけで動かし、本番には何も作らない。
// 使い方：TEST_PORT=4199 node tools/test-server.mjs を動かしてから node tools/capture-guide-screens.mjs
// 名前は説明用の「みさき」「ゆうた」。画面の形が変わったら撮り直して、guide/ の説明の文も合わせる。
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const base = process.env.BASE_URL || 'http://127.0.0.1:4199';
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(base)) throw new Error('手元のサーバーだけで撮る');
const out = fileURLToPath(new URL('../assets/guide/', import.meta.url));
await mkdir(out, { recursive: true });
const CARDS = [
  { id: 'Q401', title: '目玉焼きにかけるのは', choices: ['醤油', '塩', 'ケチャップ', 'ソース', 'マヨネーズ'] },
  { id: 'Q416', title: 'よく使うSNS', choices: ['X', 'instagram', 'Tiktok', 'Threads', 'Youtube'] },
  { id: 'Q507', title: '好きな味付けは', choices: ['甘い', 'しょっぱい', '辛い', '酸っぱい', '薄味'] },
  { id: 'Q519', title: '日帰りで行くなら', choices: ['温泉', 'テーマパーク', '海', '山', '食べ歩き'] },
  { id: 'Q302', title: '落ち込んでいるとき、一番してほしいのは', choices: ['話を聞いてほしい', 'そっとしてほしい', '笑わせてほしい', '黙って一緒にいてほしい', '甘いものをくれる'] },
];
const browser = await chromium.launch({ channel: 'chrome' });
// 作る人と答える人は、別の端末（別の置き場）にする
const phone = async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, locale: 'ja-JP' });
  await context.route((url) => !url.href.startsWith(base), (route) => route.abort()); // 外への通信（計測など）はしない
  return context.newPage();
};
let page = await phone();
const shot = async (name) => { await page.waitForTimeout(700); await page.screenshot({ path: `${out}${name}.jpg`, type: 'jpeg', quality: 78 }); console.log(name); };

await page.goto(`${base}/challenge?question=Q401`);
await page.locator('#creator-name').fill('みさき');
await page.locator('[data-action="start-create"]').click();
await page.locator('.challenge-q-number').waitFor();
await shot('make-question');

const made = await (await page.request.post(`${base}/api/challenge/rooms`, { data: { creatorName: 'みさき', cards: CARDS, answers: [1, 1, 0, 4, 2] } })).json();
// 作り終えた画面（まだだれも答えていないとき）
await page.goto(`${base}/challenge/manage?room=${made.code}#manage=${made.manageToken}`);
await page.getByText('理解度診断ができました').waitFor();
await page.evaluate(() => { document.querySelector('.challenge-hero')?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -10); });
await shot('send-link');

page = await phone();
await page.goto(`${base}/challenge?room=${made.code}`);
await page.locator('#participant-name').fill('ゆうた');
await page.locator('[data-action="join"]').click();
await page.locator('.challenge-q-number').waitFor();
await shot('answer-question');
for (const choice of [0, 1, 0, 0, 2]) { await page.locator('[data-action="answer"]').nth(choice).click(); await page.waitForTimeout(500); }
await page.getByTestId('challenge-result-image').waitFor();
await page.getByText('どこが当たった？').evaluate((heading) => { heading.scrollIntoView({ block: 'start' }); window.scrollBy(0, -50); });
await page.waitForTimeout(2500);
await shot('answer-check');
await browser.close();
