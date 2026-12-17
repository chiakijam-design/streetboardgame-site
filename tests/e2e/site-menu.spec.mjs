// 2026-12-18（本人 OK・AdSense「有用性の低いコンテンツ」の直し）：
// どの画面にも上にメニューがあること、About・製品版・運営者情報に4言語の書き下ろしの説明が出ること、
// ほかの言語のページに日本語の説明が残らないこと、スマホの幅ではみ出さないことを確かめる。
import { test, expect } from './test.mjs';

const localOnly = (context) => context.route('**/*', (r) => (['127.0.0.1', 'localhost'].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));

// 見えているリンクの行き先・高さ・字の大きさと、メニューと画面の横のはみ出し
const readMenu = (nav) => nav.evaluate((element) => ({
  links: [...element.querySelectorAll('a')].filter((a) => a.getClientRects().length).map((a) => ({
    href: a.getAttribute('href'),
    height: Math.round(a.getBoundingClientRect().height),
    size: parseFloat(getComputedStyle(a).fontSize),
  })),
  overflow: Math.max(0, Math.ceil(element.getBoundingClientRect().right - window.innerWidth)),
  pageOverflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
}));

for (const path of ['/', '/challenge-guide', '/about', '/product', '/challenge', '/challenge/library', '/terms', '/legal']) {
  test(`上のメニューが出る：${path}`, async ({ page, context }) => {
    await localOnly(context);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(path + '?analytics=exclude');
    const nav = page.locator('[data-testid="site-menu"], nav.site-menu').first();
    await expect(nav).toBeVisible();
    const menu = await readMenu(nav);
    expect(menu.links.map((link) => link.href)).toEqual(['/challenge-guide', '/challenge/library', '/guide/', '/about']);
    for (const link of menu.links) {
      expect(link.height).toBeGreaterThanOrEqual(44);
      expect(link.size).toBeGreaterThanOrEqual(14);
    }
    expect(menu.overflow).toBe(0);
    expect(menu.pageOverflow).toBe(0);
  });
}

test('10問パックと英西葡の読みものにも上のメニューが出る', async ({ page, context }) => {
  await localOnly(context);
  await page.setViewportSize({ width: 320, height: 800 });
  for (const [path, hrefs] of [
    ['/challenge/library/my-manual', ['/challenge-guide', '/challenge/library', '/guide/', '/about']],
    ['/es/challenge/library/my-manual', ['/es/challenge-guide', '/es/challenge/library', '/es/guide/', '/es/about']],
    ['/en/guide/', ['/en/challenge-guide', '/en/challenge/library', '/en/guide/', '/en/about']],
  ]) {
    await page.goto(path);
    const nav = page.locator('nav[data-site-menu]');
    await expect(nav).toBeVisible();
    const menu = await readMenu(nav);
    expect(menu.links.map((link) => link.href)).toEqual(hrefs);
    for (const link of menu.links) expect(link.height).toBeGreaterThanOrEqual(44);
    expect(menu.pageOverflow).toBe(0);
  }
});

test('記事のない言語のメニューには「読みもの」を出さない・招待のリンクではメニューを出さない', async ({ page, context, request }) => {
  await localOnly(context);
  await page.goto('/de/about?analytics=exclude');
  const menu = await readMenu(page.getByTestId('site-menu'));
  expect(menu.links.map((link) => link.href)).toEqual(['/de/challenge-guide', '/de/challenge/library', '/de/about']);
  // 招待のリンクで開いた人（答える人）には出さない
  const invited = await request.get('/challenge?room=ABCDEFGH');
  expect(await invited.text()).not.toContain('class="challenge-menu"');
  const invitedEnglish = await request.get('/en/challenge?room=ABCDEFGH');
  expect(await invitedEnglish.text()).not.toContain('class="challenge-menu"');
});

test('クイズを作り始めたらメニューを隠す', async ({ page, context }) => {
  await localOnly(context);
  await page.goto('/challenge?analytics=exclude');
  await expect(page.getByTestId('site-menu')).toBeVisible();
  await page.evaluate(() => { document.documentElement.dataset.challengeMode = 'creator-edit'; });
  await expect(page.getByTestId('site-menu')).toBeHidden();
  await page.evaluate(() => { document.documentElement.dataset.challengeMode = 'result'; });
  await expect(page.getByTestId('site-menu')).toBeHidden();
});

test('About・製品版・運営者情報に、その言語の書き下ろしの説明が出る', async ({ page, context }) => {
  await localOnly(context);
  await page.setViewportSize({ width: 320, height: 800 });
  for (const [path, key, includes, excludes] of [
    ['/about', 'about', '平川智章が運営しています', null],
    ['/product', 'product', 'Web版と製品版のちがい', null],
    ['/legal', 'legal', 'お題と読みものの編集方針', null],
    ['/en/about', 'about', 'Chiaki Hirakawa', '運営しています'],
    ['/es/legal', 'legal', 'Cómo contactar con el operador', '編集方針'],
    ['/pt/product', 'product', 'Versão web e edição em cartas', 'ちがい'],
  ]) {
    await page.goto(path + '?analytics=exclude');
    const block = page.locator(`[data-wata-guide="${key}"]`);
    await expect(block.first()).toBeVisible();
    const text = (await block.allInnerTexts()).join('\n');
    expect(text).toContain(includes);
    if (excludes) expect(text).not.toContain(excludes);
    // 画面を描き直したあとも残っている（React の外に置いている）
    await page.waitForTimeout(600);
    await expect(block.first()).toBeVisible();
    expect(await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth))).toBe(0);
  }
});

test('検索に出さない言語のページには、書き下ろしの説明も日本語も出さない', async ({ request }) => {
  for (const path of ['/de/about', '/fr/product', '/ko/legal']) {
    const html = await (await request.get(path)).text();
    expect(html).not.toContain('data-wata-guide="about"');
    expect(html).not.toContain('data-wata-guide="product"');
    expect(html).not.toContain('data-wata-guide="legal"');
    expect(html).not.toContain('info-copy');
    expect(html).not.toContain('平川智章が運営しています');
  }
});

test('日本語の説明は、スマホの幅で最後の行が1〜2文字にならない', async ({ page, context }) => {
  await localOnly(context);
  for (const width of [320, 375, 430]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/about', '/product', '/legal', '/challenge/library/my-manual']) {
      await page.goto(path + '?analytics=exclude');
      const short = await page.evaluate(() => {
        const found = [];
        for (const element of document.querySelectorAll('[data-wata-guide] h2,[data-wata-guide] p,[data-wata-guide] li,[data-wata-guide] dt,[data-wata-guide] dd,.pack-page h2,.pack-page p,.pack-page li')) {
          if (element.querySelector('p,ul,ol,li') || !element.getClientRects().length) continue;
          const range = document.createRange();
          range.selectNodeContents(element);
          const rows = new Map();
          for (const rect of range.getClientRects()) {
            if (rect.width < 0.5) continue;
            const key = Math.round(rect.bottom / 4);
            const row = rows.get(key) || { left: rect.left, right: rect.right };
            row.left = Math.min(row.left, rect.left);
            row.right = Math.max(row.right, rect.right);
            rows.set(key, row);
          }
          const keys = [...rows.keys()].sort((a, b) => a - b);
          if (keys.length < 2) continue;
          const last = rows.get(keys[keys.length - 1]);
          if (last.right - last.left < 2.6 * parseFloat(getComputedStyle(element).fontSize)) found.push(element.textContent.trim().slice(-12));
        }
        return found;
      });
      expect(short, `${path} 幅${width}`).toEqual([]);
    }
  }
});
