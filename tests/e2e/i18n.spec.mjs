import { expect, test, openMoreShare } from './test.mjs';
import { PUBLIC_LOCALES } from '../../src/generated/public-locales.js';

import { withoutUtm } from './utm.mjs';
const ORIGIN = 'https://www.streetboardgame.com';
const expanded = PUBLIC_LOCALES.length === 34;

test('日本語トップを維持し、英語端末には初回だけ英語版を案内する', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { configurable: true, get: () => ['en-US', 'en'] });
  });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  if (expanded) await page.locator('[data-locale-switcher]').selectOption('en');
  else {
    await expect(page.getByRole('dialog', { name: 'English version available' })).toBeVisible();
    await page.getByRole('button', { name: 'View in English' }).click();
  }
  await expect(page).toHaveURL(/\/en\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(((await page.getByRole('heading', { level: 1 }).textContent()) || '').replace(/\s+/g, ''))
    .toContain('Howwelldoyouknowme?');
});

test('言語切替はページ上部にだけ表示し、スクロールへ追従しない', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('watachan:language:v1', 'ja'));
  await page.goto('/');
  const switcher = page.locator(expanded ? '[data-locale-switcher]' : '.site-language-switch');
  await expect(switcher).toBeVisible();
  await expect(switcher).toHaveCSS('position', expanded ? 'relative' : 'absolute');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(async () => (await switcher.boundingBox())?.y ?? 0).toBeLessThan(0);
});

test('英語の主要ページは現在の共通テンプレートと英語catalogを使う', async ({ page }) => {
  for (const path of ['/en/', '/en/challenge', '/en/terms', '/en/privacy']) {
    const response = await page.goto(path);
    expect(response.status()).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('[data-locale-switcher]')).toBeVisible();
    await expect(page.locator('a[href*="live-challenge"]')).toHaveCount(0);
  }
});

test('英語トップから通常版の英語標準お題へ進める', async ({ page }) => {
  await page.goto('/en/');
  await page.getByRole('textbox').first().fill('Mia');
  await page.getByRole('button', { name: /Start creating a quiz/ }).click();
  await expect(page).toHaveURL(/\/en\/challenge$/);
  await expect(page.getByRole('button', { name: /^Choose / }).first()).toBeVisible();
});

test('英語トップは小さなスマホ幅でも横にはみ出さない', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'desktop-chrome', 'スマホ幅専用のレイアウト検証');
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/en/');
    const geometry = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));
    expect(geometry.scrollWidth, `${width}px`).toBeLessThanOrEqual(geometry.clientWidth + 1);
  }
});

test('日本語と英語の下層ページに言語切替を表示しない', async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile-chrome', 'リンク先は画面幅に依存しないためPCで1回検証');
  for (const path of [
    '/challenge',
    '/terms',
    '/privacy',
    '/challenge-guide',
    '/about',
    '/product',
    '/en/challenge',
    '/en/terms',
    '/en/privacy',
  ]) {
    await page.goto(path);
    if (expanded) await expect(page.locator('[data-locale-switcher]'), path).toBeVisible();
    else await expect(page.locator('.site-language-switch'), path).toHaveCount(0);
  }
  for (const removedPath of ['/en/challenge-guide', '/en/about', '/en/product']) {
    const response = await request.get(removedPath);
    expect(response.status(), removedPath).toBe(expanded ? 200 : 404);
  }
});

test('英語参加者は10問へ回答し、英語結果カード・称号・総評を確認できる', async ({ request, page }) => {
  const cards = Array.from({ length: 10 }, (_, index) => ({
    id: `ENTEST${index + 1}`,
    category: 'Test',
    title: `English test question ${index + 1}?`,
    choices: ['One', 'Two', 'Three', 'Four', 'Five'],
  }));
  const createdResponse = await request.post('/api/challenge/rooms', {
    data: { creatorName: 'Mia', cards, answers: Array(10).fill(0) },
  });
  expect(createdResponse.status()).toBe(201);
  const created = await createdResponse.json();
  await page.goto(`/en/challenge?room=${created.code}&share=challenge-20260725-2`);
  await page.getByRole('textbox', { name: /Display name/ }).fill('Alex');
  await page.getByRole('button', { name: /Start the 10-question challenge/ }).click();
  for (let index = 0; index < 10; index += 1) {
    await page.getByTestId('challenge-answer-pad').getByRole('button', { name: /^Guess One$/ }).click();
  }
  await expect(page.getByRole('heading', { name: '10/10 correct' })).toHaveCount(1);
  await expect(page.locator('.challenge-hero')).toHaveCount(0);
  await expect(page.getByTestId('challenge-result-details')).toHaveAttribute('open', '');
  await expect(page.getByRole('heading', { name: 'Which answers matched?' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Answer Review Report' })).toBeVisible();
  await expect(page.getByTestId('challenge-ai-review').locator(':scope > div > p')).toHaveCount(4);
  await expect(page.getByRole('heading', { name: 'Score result card' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Title only/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /With score/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Guess the answers again' })).toBeVisible();
  await expect(page.getByTestId('challenge-score-actions')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add to Understanding Board (optional)' })).toHaveCount(0);
  await expect(page.locator('input[name="board-comment"]')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: /comment/i })).toHaveCount(0);
  await expect(page.getByTestId('challenge-ai-review')).toContainText('Overall understanding');
  await expect(page.getByTestId('challenge-ai-review')).toContainText('A fun topic for next time');
  await expect(page.getByTestId('challenge-result-image')).toBeVisible();
  await expect(page.getByTestId('challenge-result-image')).toHaveAttribute('alt', /King of Mia/); // perfect score: gold "<creator>王" title (11/13)
  const roleSwap = page.getByTestId('challenge-role-swap');
  await expect(roleSwap).toContainText('My turn to create a quiz');
  await expect(roleSwap).toContainText('Use the same 10 questions — now I’ll be the creator');
  await expect(roleSwap.getByRole('button', {
    name: 'Use the same questions',
  })).toBeVisible();
  const resultShare = page.getByTestId('challenge-result-share');
  await expect(resultShare.getByRole('heading', { name: 'Share this result with friends' })).toBeVisible();
  await expect(page.getByTestId('understanding-board')).toBeVisible();
  // 2026-11-21: the only checkbox is the optional score line (unchecked); there is no board opt-in.
  await expect(resultShare.getByRole('checkbox')).toHaveCount(1);
  await expect(resultShare.locator('#result-share-include-score')).not.toBeChecked();
  // 2026-12-03 (Astra #2-7): without a share sheet (e.g. Chrome on Linux) the result screen shows copy link first and folds the device share button under more ways, so check it by its attribute wherever it is
  await expect(resultShare.locator('[data-result-share=native]')).toHaveAttribute('aria-label', 'Share result');
  await expect(resultShare.locator('[data-result-share=native]')).toBeEnabled();
  await expect(resultShare.getByRole('button', { name: 'Save result image', exact: true })).toBeEnabled();
  await expect(resultShare.getByRole('button', { name: 'LINE', exact: true })).toBeVisible();
  // Copy link, X and WhatsApp are folded under "More ways to share" (opened below, after the perfect-score popup closes).
  await expect(resultShare.locator('[data-result-share-more] > summary')).toHaveText('More ways to share');
  await expect(resultShare.locator('[data-result-share-more]')).not.toHaveAttribute('open', '');
  await expect(page.getByRole('link', { name: 'Use new questions' })).toBeVisible();
  expect(await page.evaluate(() => {
    const swap = document.querySelector('[data-action="swap-roles"]');
    const fresh = document.querySelector('[data-testid="challenge-role-swap"] a');
    const board = document.querySelector('[data-testid="understanding-board"]');
    const details = document.querySelector('[data-testid="challenge-result-details"]');
    const share = document.querySelector('[data-testid="challenge-result-share"]');
    const retry = document.querySelector('[data-action="retry-challenge"]');
    const order = [swap, fresh, share, board, details, retry]; // 2026-11-22 本人の決定：シェアは「次は私が出題する」のすぐ下
    return order.every(Boolean) && order.slice(1).every((element, i) => Boolean(order[i].compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING));
  })).toBe(true);
  await expect(page.getByRole('button', { name: 'Copy text only' })).toHaveCount(0);
  // 満点の案内がボードへのリンクに重なる前に、通常の閉じる操作で案内を消す。
  await page.getByTestId('challenge-perfect-popup').locator('.challenge-perfect-popup-close').click();
  await openMoreShare(resultShare);
  for (const name of ['Copy link', 'X', 'WhatsApp']) await expect(resultShare.getByRole('button', { name, exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'View the Understanding Board' }).click();
  await expect(page.getByTestId('understanding-board')).toContainText('Higher scores come first');
  await expect(page.getByTestId('understanding-board')).toContainText('10/10');
  await expect(page.getByTestId('understanding-board')).not.toContainText('#1');
});

test('英語の作成完了画面も共有と保存の導線を英語で表示する', async ({ request, page }) => {
  const cards = Array.from({ length: 10 }, (_, index) => ({
    id: `ENHOST${index + 1}`,
    category: 'Test',
    title: `Host test question ${index + 1}?`,
    choices: ['One', 'Two', 'Three', 'Four', 'Five'],
  }));
  const createdResponse = await request.post('/api/challenge/rooms', {
    data: { creatorName: 'Mia', cards, answers: Array(10).fill(0) },
  });
  expect(createdResponse.status()).toBe(201);
  const created = await createdResponse.json();
  await page.goto(`/en/challenge/manage?room=${created.code}#manage=${created.manageToken}`);
  const shareScreen = page.getByTestId('challenge-share-screen');
  await expect(shareScreen.getByRole('heading', { name: 'Your quiz is ready' })).toBeVisible();
  const controls = shareScreen.locator('[data-result-share-controls]');
  await expect(controls.getByRole('button', { name: 'Challenge your friends', exact: true })).toBeVisible();
  await expect(controls.getByText('Let your friends answer the questions you created', { exact: true })).toBeVisible();
  for (const name of ['LINE', 'Copy link']) await expect(controls.getByRole('button', { name, exact: true })).toBeVisible();
  await expect(controls.locator('[data-result-share-more] > summary')).toHaveText('More ways to share');
  await openMoreShare(controls);
  await expect(controls.getByRole('button', { name: 'Save invitation image', exact: true })).toBeEnabled();
  for (const name of ['X', 'WhatsApp']) await expect(controls.getByRole('button', { name, exact: true })).toBeVisible();
  await expect(controls.locator('[data-result-share-row]')).toHaveCount(1);
  await controls.locator('[data-result-share-fallback] > summary').click();
  await expect(controls.getByRole('button', { name: 'For Stories: save image + copy link', exact: true })).toBeVisible();
  expect(await controls.locator('button').allTextContents()).toHaveLength(8);
  expect((await controls.locator('button').allTextContents()).join('')).not.toMatch(/[ぁ-んァ-ン一-龯]/);
  const invitationUrl = new URL(page.url()).origin + `/en/challenge?room=${created.code}`;
  await expect.poll(async () => withoutUtm(await controls.locator('[data-result-share-url]').inputValue())).toBe(invitationUrl);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true, value: { writeText: async text => { window.__EN_INVITATION_COPIED__ = text; } },
  }));
  await controls.getByRole('button', { name: 'Copy link', exact: true }).click();
  expect(withoutUtm(await page.evaluate(() => window.__EN_INVITATION_COPIED__))).toBe(invitationUrl);
  expect(invitationUrl).not.toContain(created.manageToken);
  await expect(shareScreen.getByRole('link', { name: 'View the Understanding Board' })).toBeVisible();
  await expect(shareScreen.getByRole('button', { name: 'Save to recent quizzes' })).toBeVisible();
});

test('英語の参加・LIVEエラーは日本語を残さない', async ({ page }) => {
  await page.goto('/en/challenge?room=NOEXIST1');
  await expect(page.getByRole('heading', { name: 'This quiz could not be opened' })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText(/not found|expired|request failed/i);
});
