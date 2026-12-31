// 2026-12-31 の見直し（画面側）：直す前は落ち、直した後は通ることを確かめた試し。
import { test, expect } from './test.mjs';

const choices = ['A', 'B', 'C', 'D', 'E'];
const local = (route) => (['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
test.beforeEach(async ({ context }) => { await context.route('**/*', local); });

async function makeRoom(request, count) {
  const made = await request.post('/api/challenge/rooms', { data: { creatorName: 'みお', cards: Array.from({ length: count }, (_, i) => ({ id: `fix${i}`, title: `Synthetic ${i}`, choices })), answers: Array(count).fill(0) } });
  expect(made.status()).toBe(201);
  return (await made.json()).code;
}
async function startCreating(page) {
  await page.goto('/challenge?analytics=exclude');
  await page.locator('#creator-name').fill('みお');
  await page.locator('[data-action="start-create"]').click();
  await expect(page.locator('.challenge-q-number')).toHaveText('Q1/10');
}

test('満点のお祝いは、理解度ボードを更新しても1回だけ', async ({ page, request }) => {
  const code = await makeRoom(request, 1);
  await page.goto(`/challenge?room=${code}&analytics=exclude`);
  await page.locator('#participant-name').fill('たろう');
  await page.locator('[data-action="join"]').click();
  await page.locator('[data-action="answer"]').first().click();
  const popup = page.getByTestId('challenge-perfect-popup');
  await expect(popup).toBeVisible({ timeout: 8000 });
  await popup.getByRole('button', { name: '閉じる' }).click();
  await expect(popup).toHaveCount(0);
  await page.locator('[data-action="refresh-board"]').click();
  await page.waitForTimeout(4500);
  await expect(popup).toHaveCount(0);
});

test('続けてすばやく押しても、問題が変わったあとの答えは入る', async ({ page }) => {
  await startCreating(page);
  const box = await page.locator('[data-action="builder-answer"]').first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  // 端末は約0.5秒以内の続けた押しを、2回目・3回目と数える
  for (let index = 1; index <= 4; index += 1) {
    await page.mouse.down({ clickCount: index });
    await page.waitForTimeout(60);
    await page.mouse.up({ clickCount: index });
    await expect(page.locator('.challenge-q-number')).toHaveText(`Q${index + 1}/10`);
    await page.waitForTimeout(280);
  }
});

test('ゆっくりめの二度押しでも、次の問題まで答えない', async ({ page }) => {
  await startCreating(page);
  for (const [delay, next] of [[60, 2], [150, 3]]) {
    await page.locator('[data-action="builder-answer"]').first().dblclick({ delay });
    await expect(page.locator('.challenge-q-number')).toHaveText(`Q${next}/10`);
    await page.waitForTimeout(700);
    await expect(page.locator('.challenge-q-number')).toHaveText(`Q${next}/10`);
  }
});

test('最後の問題の作成に失敗しても、押した答えが画面と下書きに残る', async ({ page }) => {
  await startCreating(page);
  await page.route('**/api/challenge/rooms', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"service-unavailable"}' }));
  for (let index = 0; index < 10; index += 1) {
    await expect(page.locator('.challenge-q-number')).toHaveText(`Q${index + 1}/10`);
    await page.locator('[data-action="builder-answer"]').nth(index === 9 ? 2 : 0).click();
  }
  await expect(page.locator('.challenge-error')).toBeVisible();
  await page.reload();
  await page.locator('[data-action="resume-create"]').click();
  await expect(page.locator('[data-action="confirm-finish"], [data-action="finish-early"], [data-action="finish-now"]').first()).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).concat(Object.keys(sessionStorage))
    .map((key) => { try { return JSON.parse(localStorage.getItem(key) || sessionStorage.getItem(key)); } catch { return null; } })
    .some((value) => JSON.stringify(value || '').includes('[0,0,0,0,0,0,0,0,0,2]')))).toBe(true);
});

test('お題を読み込めなくても、打った名前は消えない・待つ間のボタンは待ちの見た目', async ({ page }) => {
  let release; const held = new Promise((resolve) => { release = resolve; });
  await page.route((url) => url.pathname.startsWith('/api/questions'), async (route) => { await held; await route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }); });
  await page.goto('/challenge?analytics=exclude');
  await page.locator('#creator-name').fill('なまえ');
  await expect(page.locator('[data-action="start-create"]')).toBeDisabled();
  await expect(page.locator('[data-action="start-create"]')).toHaveCSS('cursor', 'progress');
  release();
  await expect(page.locator('[data-reload-page]')).toBeVisible();
  await expect(page.locator('#creator-name')).toHaveValue('なまえ');
});

test('編集の途中で「自分のお題」を開いてからやめても、元の答えが残る', async ({ page }) => {
  await startCreating(page);
  await page.locator('[data-action="builder-answer"]').nth(3).click();
  await page.locator('[data-action="previous-builder-question"]').click();
  const title = await page.locator('.notebook-card-accessible-title').first().textContent();
  await page.locator('[data-action="edit-question"]').click();
  await page.locator('#builder-question').fill('書きかけの問題');
  await page.locator('[data-action="personal-library"]').click();
  await page.locator('[data-action="personal-close"]').first().click();
  await page.locator('[data-action="cancel-question-edit"]').click();
  await expect(page.locator('.notebook-card-accessible-title').first()).toHaveText(title);
  await expect(page.locator('[data-action="builder-answer"].is-selected, [data-action="builder-answer"][aria-pressed="true"]')).toHaveCount(1);
});

test('共有の画面から返事が返らなくても、戻って数秒でボタンが押せる', async ({ page, context, request }) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: () => new Promise(() => {}) });
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false });
  });
  const code = await makeRoom(request, 2);
  await page.goto(`/challenge?room=${code}&analytics=exclude`);
  await page.locator('#participant-name').fill('たろう');
  await page.locator('[data-action="join"]').click();
  for (let index = 0; index < 2; index += 1) {
    await expect(page.locator('.challenge-q-number')).toHaveText(`Q${index + 1}/2`);
    await page.locator('[data-action="answer"]').nth(1).click();
  }
  await expect(page.getByTestId('challenge-result-image')).toBeVisible();
  await page.locator('[data-result-share="native"]').click();
  await expect(page.locator('[data-result-share="copy"]')).toBeDisabled();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.locator('[data-result-share="copy"]')).toBeEnabled({ timeout: 6000 });
});

test('トップの見本カードと、パックの絵を押すと、作る画面へ進む', async ({ page }) => {
  for (const [path, target] of [['/', '/challenge'], ['/en', '/en/challenge']]) {
    await page.goto(`${path}?analytics=exclude`);
    await expect(page.getByTestId('top-question-card')).toHaveCount(3);
    for (const card of await page.getByTestId('top-question-card').all()) await expect(card).toHaveAttribute('href', target);
  }
  await page.goto('/?analytics=exclude');
  await page.getByTestId('top-question-card').first().click({ position: { x: 20, y: 60 } });
  await expect(page).toHaveURL(/\/challenge$/);
  await page.goto('/challenge/library?analytics=exclude');
  await page.locator('[data-pack] img').first().click();
  await expect(page).toHaveURL(/\/challenge\?pack=/);
});

test('トップの番号つきの4つの箱は、番号・文字・はしのどこを押しても作る画面へ進む', async ({ page }) => {
  for (const [path, target] of [['/', '/challenge'], ['/en', '/en/challenge']]) {
    for (let index = 0; index < 4; index += 1) {
      await page.goto(`${path}?analytics=exclude`);
      const step = page.getByTestId('top-common-rule-step').nth(index);
      await expect(page.getByTestId('top-common-rule-step')).toHaveCount(4);
      await step.scrollIntoViewIfNeeded();
      const box = await step.boundingBox();
      // 番号の丸・文字・右のはし・番号の丸
      const x = [box.x + 24, box.x + 90, box.x + box.width - 5, box.x + 24][index];
      await page.mouse.click(x, box.y + box.height / 2);
      await expect(page).toHaveURL(new RegExp(`${target}$`));
    }
  }
  // 読み上げとキーボードには、これまでどおり文だけが届く
  await page.goto('/?analytics=exclude');
  const steps = page.getByTestId('top-common-rules');
  await expect(steps.getByRole('listitem')).toHaveCount(4);
  await expect(steps.getByRole('link')).toHaveCount(0);
  expect(await steps.locator('a').evaluateAll((links) => links.map((link) => link.tabIndex))).toEqual([-1, -1, -1, -1]);
});

test('お問い合わせは、送ったあとに次の文を書くともう1通送れる', async ({ page }) => {
  let sent = 0;
  await page.route('**/api/contact', async (route) => { sent += 1; await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  await page.goto('/about?analytics=exclude');
  await page.locator('#contact-message').fill('1通目');
  await page.getByRole('button', { name: '送信する' }).click();
  await expect(page.getByRole('button', { name: '送信済み' })).toBeDisabled();
  await page.locator('#contact-message').fill('2通目');
  await page.getByRole('button', { name: '送信する' }).click();
  await expect.poll(() => sent).toBe(2);
});

test('幅320のウクライナ語で、色の名前がボタンからはみ出さない', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/uk/challenge?analytics=exclude');
  await page.locator('#creator-name').fill('Test');
  await page.locator('[data-action="start-create"]').click();
  await expect(page.locator('.challenge-color-choice').first()).toBeVisible();
  expect(await page.locator('.challenge-color-choice').evaluateAll((buttons) => buttons.map((button) => {
    const box = button.getBoundingClientRect(); const text = button.querySelector('span').getBoundingClientRect();
    return Math.max(0, box.left - text.left, text.right - box.right);
  }))).toEqual([0, 0, 0, 0, 0]);
});
