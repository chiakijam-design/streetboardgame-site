// 2026-12-09（本人）：答え終わると、いきなり「この結果、友達に伝えよう」（シェアの欄）が出ていた。
// 答えていたときのスクロール位置が残っていたため。結果画面に入ったら、いちばん上の結果カード（理解度・称号）から見せる。
import { test, expect } from './test.mjs';

for (const width of [390, 320]) {
  test(`答え終わると結果カードから見える ${width}px`, async ({ page, context, request }) => {
    await context.route('**/*', (r) => ['127.0.0.1', 'localhost'].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort());
    await page.setViewportSize({ width, height: 700 });
    const count = 10;
    const made = await request.post('/api/challenge/rooms', { data: {
      creatorName: 'Synthetic host',
      cards: Array.from({ length: count }, (_, i) => ({ id: 'top' + i, title: 'Synthetic question ' + (i + 1), choices: ['A', 'B', 'C', 'D', 'E'] })),
      answers: Array(count).fill(0),
    } });
    expect(made.status()).toBe(201);
    const { code } = await made.json();
    await page.goto(`/challenge?room=${code}&analytics=exclude`);
    await page.locator('#participant-name').fill('Synthetic player');
    await page.locator('[data-action="join"]').click();
    // 本番の問題画面は広告などで縦に長い。テストでも答える画面だけ下に余白を足して、下の方で答える状態にする
    await page.addStyleTag({ content: 'html[data-challenge-mode="participant-answer"] body{padding-bottom:1600px}' });
    for (let i = 0; i < count; i++) {
      await expect(page.locator('.challenge-q-number')).toHaveText(`Q${i + 1}/${count}`);
      // 実際の操作と同じく、下の方までスクロールしてから選ぶ
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.locator('[data-action="answer"]').last().click();
    }
    const image = page.getByTestId('challenge-result-image');
    await expect(image).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    // 結果カードの上の端が画面の中にあり、シェアの欄は画面の下にある（スクロールして見る）
    const top = await image.evaluate((e) => e.getBoundingClientRect().top);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(top).toBeLessThan(700);
    const shareTop = await page.getByTestId('challenge-result-share').evaluate((e) => e.getBoundingClientRect().top);
    expect(shareTop).toBeGreaterThan(700);
  });
}
