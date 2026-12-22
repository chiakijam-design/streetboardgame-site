import { createIsolatedContext } from '../helpers/test-network-guard.mjs';
import { test, expect } from './test.mjs';
import { withoutUtm } from './utm.mjs';
test.use({ hasTouch: true });

// Remove tags until nothing changes (no nested leftovers).
function visibleText(html) {
  let text = html;
  let previous;
  do {
    previous = text;
    text = text.replace(/<[^>]*>/g, '');
  } while (text !== previous);
  return text;
}

test('Bing指摘の5ページはJS実行前からページ固有のH1を返す', async ({ page, request }) => {
  for (const [path, heading] of [
    // 2026-12-03 (Astra prev #2-5): the first heading says what each page does
    ['/', 'わたし理解度診断'], ['/challenge', 'みんなに挑戦してもらうクイズを作る'],
    ['/challenge-guide', 'クイズの作り方・答え方'], ['/about', 'About'], ['/product', '製品版もあります'],
  ]) {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    const html = (await response.text()).replace(/<noscript[\s\S]*?<\/noscript>/g, '');
    const headings = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)];
    expect(headings, path).toHaveLength(1);
    expect(visibleText(headings[0][1]), path).toContain(heading);
    await page.goto(path);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toContainText(heading);
  }
});

test('旧404 URLは404のまま、公開サイトマップから参照しない', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  for (const path of ['/play', '/ボードゲームをプレイ']) {
    expect((await request.get(encodeURI(path), { maxRedirects: 0 })).status()).toBe(404);
    expect(sitemap).not.toContain(path);
  }
});

test('カード内タップと5色ボタンで通常版を完走し、二重送信を防ぎ理解度ボードへ自動掲載する', async ({ page, browser, request }, testInfo) => {
  await request.post('/__test/reset');
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/challenge');
  await page.getByLabel('出題者の名前（12文字まで）').fill('テスト出題者');
  await page.getByRole('button', { name: /クイズを作る/ }).click();
  for (let index = 0; index < 10; index += 1) {
    await expect(page.locator('.challenge-q-number')).toHaveText(`Q${index + 1}/10`);
    const card = page.getByTestId('challenge-builder-paper-card');
    await expect(card.locator('.notebook-card-choice-button')).toHaveCount(5);
    if (index === 0) await page.screenshot({ path: `build/interaction-qa/${testInfo.project.name}-card.png`, fullPage: true });
    await card.locator('.notebook-card-choice-button').nth(index % 5).tap();
  }
  await expect(page.getByRole('heading', { name: '友達に送る' })).toBeVisible();
  const shareControls = page.locator('[data-result-share-controls]');
  const url = await shareControls.locator('[data-result-share-url]').inputValue();
  const invitation = new URL(url);
  expect(invitation.pathname).toBe('/challenge');
  expect([...invitation.searchParams.keys()].filter((key) => !key.startsWith('utm_'))).toEqual(['room']);
  expect(invitation.hash).toBe('');
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true, value: { writeText: async text => { window.__HOST_INVITATION_COPIED__ = text; } },
  }));
  await shareControls.getByRole('button', { name: 'リンクをコピー', exact: true }).click();
  expect(withoutUtm(await page.evaluate(() => window.__HOST_INVITATION_COPIED__))).toBe(withoutUtm(url));
  const playerContext = await createIsolatedContext(browser, {
    viewport: page.viewportSize(), hasTouch: true,
    isMobile: testInfo.project.name.startsWith('mobile-'),
    userAgent: await page.evaluate(() => navigator.userAgent),
  });
  const player = await playerContext.newPage();
  player.on('pageerror', (error) => errors.push(error.message));
  await player.goto(url);
  await player.getByLabel('表示名（12文字まで）').fill('テスト回答者');
  await player.getByRole('button', { name: /10問の答え当てに挑戦する/ }).click();
  let releaseAnswer;
  await player.route('**/api/challenge/rooms/*/answer', async (route) => {
    await new Promise((resolve) => { releaseAnswer = resolve; });
    await route.continue();
  });
  await player.locator('.notebook-card-choice-button').first().tap();
  await expect(player.locator('.notebook-card-choice-button:disabled')).toHaveCount(5);
  await expect(player.locator('.challenge-color-choice:disabled')).toHaveCount(5);
  await expect.poll(() => typeof releaseAnswer).toBe('function');
  releaseAnswer();
  await expect(player.locator('.challenge-q-number')).toHaveText('Q2/10');
  await player.unroute('**/api/challenge/rooms/*/answer');
  await player.reload();
  await expect(player.locator('.challenge-q-number')).toHaveText('Q2/10');
  for (let index = 1; index < 10; index += 1) {
    const selector = index % 2 ? '.challenge-color-choice' : '.notebook-card-choice-button';
    await player.locator(selector).nth(index % 5).tap();
    if (index < 9) await expect(player.locator('.challenge-q-number')).toHaveText(`Q${index + 2}/10`);
  }
  await expect(player.getByRole('heading', { name: '10/10問 正解' })).toBeVisible();
  await player.screenshot({ path: `build/interaction-qa/${testInfo.project.name}-result.png`, fullPage: true });
  await expect(player.locator('.challenge-result')).toHaveCount(10);
  await expect(player.getByTestId('understanding-board')).toBeVisible();
  const room = new URL(url).searchParams.get('room');
  const board = await (await request.get(`/api/challenge/rooms/${room}/ranking`)).json();
  expect(board.participants).toHaveLength(1);
  await expect(player.getByTestId('challenge-role-swap')).toContainText('同じ10問で、今度は私が出題する');
  await expect(player.getByRole('button', { name: '私のことも当ててみて' })).toBeVisible();
  expect(errors).toEqual([]);
  await playerContext.close();
});
