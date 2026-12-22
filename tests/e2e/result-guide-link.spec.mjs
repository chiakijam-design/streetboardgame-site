// 2026-12-05（本人）：英語の結果画面にも、答え合わせのあとの会話の読みもの（/en/guide/after-the-reveal-conversation-ideas）への
// 一言リンクを出す。日本語の「答え合わせのコツを読む」と同じ形・同じ場所（答え合わせレポートの中）。記事のない言語には出さない。
// PC 1280・スマホ 375・320 の幅で、横のはみ出しと、1〜2文字だけの行がないことも測る。
import { test, expect } from './test.mjs';

async function finishQuiz({ page, context, request }, locale, width) {
  await context.route('**/*', (r) => (['127.0.0.1', 'localhost'].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));
  await page.setViewportSize({ width, height: 844 });
  const made = await request.post('/api/challenge/rooms', { data: { creatorName: 'Synthetic host', cards: Array.from({ length: 2 }, (_, i) => ({ id: 'guide' + i, title: 'Synthetic question ' + (i + 1), choices: ['A', 'B', 'C', 'D', 'E'] })), answers: [0, 1] } });
  expect(made.status()).toBe(201);
  const { code } = await made.json();
  const prefix = locale === 'ja' ? '' : '/' + locale;
  await page.goto(`${prefix}/challenge?room=${code}&analytics=exclude`);
  await page.locator('#participant-name').fill('Synthetic player');
  await page.locator('[data-action="join"]').click();
  for (let i = 0; i < 2; i++) {
    await expect(page.locator('.challenge-q-number')).toHaveText(`Q${i + 1}/2`);
    await page.locator('[data-action="answer"]').first().click();
  }
  await expect(page.getByTestId('challenge-result-image')).toBeVisible();
}

// 1〜2文字だけの行（リンクの中の文字もふくめて、段落ごとに行を数える）
function shortLines(element) {
  const rows = new Map();
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    for (let i = 0; i < node.textContent.length; i++) {
      const range = document.createRange();
      range.setStart(node, i); range.setEnd(node, i + 1);
      const rect = range.getClientRects()[0];
      if (!rect || rect.width === 0) continue;
      const top = Math.round(rect.top);
      rows.set(top, (rows.get(top) || '') + node.textContent[i]);
    }
  }
  return [...rows.values()].filter((row) => row.trim().length > 0 && row.trim().length <= 2);
}

for (const width of [1280, 375, 320]) {
  test(`英語の結果画面に、答え合わせのあとの会話の読みものへのリンクが出る（${width}px）`, async ({ page, context, request }) => {
    await finishQuiz({ page, context, request }, 'en', width);
    const line = page.getByTestId('answer-check-guide');
    await expect(line).toHaveCount(1);
    await expect(line).toBeVisible();
    await expect(line).toContainText('Why did you pick that one?');
    const link = line.getByRole('link', { name: 'What to talk about after the reveal' });
    await expect(link).toHaveAttribute('href', '/en/guide/after-the-reveal-conversation-ideas');
    // 日本語と同じ場所：シェアの下の「みんなの答え」の欄の中（2026-12-22 本人の決定：作る入口より上に足さない）
    expect(await line.evaluate((e) => !!e.closest('[data-testid="challenge-result-crowd-panel"]'))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(await line.evaluate((e) => e.getBoundingClientRect().right <= document.documentElement.clientWidth)).toBe(true);
    expect(await line.evaluate(shortLines)).toEqual([]);
  });
}

test('日本語の結果画面は今までどおり「答え合わせのコツを読む」、記事のないスペイン語には出さない', async ({ page, context, request }) => {
  await finishQuiz({ page, context, request }, 'ja', 375);
  const line = page.getByTestId('answer-check-guide');
  await expect(line).toHaveText('外れた問題は「なんでそっちを選んだの？」と理由をひと言だけ聞くと、話が広がります。答え合わせのコツを読む');
  await expect(line.getByRole('link')).toHaveAttribute('href', '/guide/kind-questions-and-answer-check');
  await finishQuiz({ page, context, request }, 'es', 375);
  await expect(page.getByTestId('answer-check-guide')).toHaveCount(0);
});
