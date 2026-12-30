// 2026-12-31：古い iPhone・Android（新しい命令がない端末）でも、編集・自作・作成・回答・結果まで通ることを確かめる。
// 命令がない端末は手元にないので、その命令を消したブラウザで試す。
import { test, expect } from './test.mjs';

function removeNewCommands() {
  for (const [owner, names] of [
    [Array.prototype, ['at', 'findLast', 'findLastIndex', 'toSorted', 'toReversed', 'toSpliced', 'with']],
    [String.prototype, ['at', 'replaceAll', 'isWellFormed']],
    [Element.prototype, ['replaceChildren', 'checkVisibility']],
    [Document.prototype, ['replaceChildren']],
    [DocumentFragment.prototype, ['replaceChildren']],
    [Object, ['hasOwn', 'groupBy']],
    [Promise, ['any', 'allSettled']],
    [Crypto.prototype, ['randomUUID']],
    [AbortSignal, ['timeout', 'any']],
    [Intl, ['Segmenter']],
    [window, ['structuredClone', 'ResizeObserver', 'requestIdleCallback', 'createImageBitmap']],
  ]) for (const name of names) delete owner[name];
}

for (const locale of ['', '/en']) {
  test(`${locale || 'ja'}: 新しい命令がない端末でも、編集・自作から結果まで通る`, async ({ page, context }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await context.addInitScript(removeNewCommands);
    await context.route('**/*', (route) => (['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort()));
    await page.goto(`${locale}/challenge?analytics=exclude`);
    expect(await page.evaluate(() => [typeof [].at, typeof window.structuredClone, typeof ''.replaceAll, typeof crypto.randomUUID])).toEqual(Array(4).fill('undefined'));
    await page.locator('#creator-name').fill('Old phone');
    await page.locator('[data-action="start-create"]').click();
    // 1問目：問題・選択肢を編集する
    await page.locator('[data-action="edit-question"]').click();
    await page.locator('#builder-question').fill('Synthetic edited question');
    await page.locator('[data-action="save-question-edit"]').click();
    await expect(page.locator('.notebook-card-accessible-title').first()).toHaveText('Synthetic edited question');
    await page.locator('[data-action="builder-answer"]').first().click();
    // 2問目：自分で問題を作る
    await expect(page.locator('.challenge-q-number')).toHaveText('Q2/10');
    await page.locator('[data-action="custom-question"]').click();
    await page.locator('#builder-question').fill('Synthetic custom question');
    for (let index = 0; index < 5; index += 1) await page.locator('[data-option]').nth(index).fill(`Choice ${index + 1}`);
    await page.locator('[data-action="save-question-edit"]').click();
    await expect(page.locator('.notebook-card-accessible-title').first()).toHaveText('Synthetic custom question');
    for (let index = 1; index < 10; index += 1) {
      await expect(page.locator('.challenge-q-number')).toHaveText(`Q${index + 1}/10`);
      await page.locator('[data-action="builder-answer"]').first().click();
    }
    await expect(page.getByTestId('challenge-share-screen')).toBeVisible();
    const code = new URL(page.url()).searchParams.get('room');
    await page.evaluate(() => localStorage.removeItem('watachan-challenge-manage-history:v1'));
    await page.goto(`${locale}/challenge?room=${code}&analytics=exclude`);
    await page.locator('#participant-name').fill('Guest');
    await page.locator('[data-action="join"]').click();
    for (let index = 0; index < 10; index += 1) {
      await expect(page.locator('.challenge-q-number')).toHaveText(`Q${index + 1}/10`);
      await page.locator('[data-action="answer"]').nth(index % 2).click();
    }
    await expect(page.locator('.challenge-result')).toHaveCount(10);
    await expect(page.getByTestId('challenge-result-image')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
