// 2026-12-31 の見直し（運営の画面）の直しの試し。通信はすべてこの中で作った応答だけを使う。
import { test, expect } from './test.mjs';

const json = (status, body) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const card = (id, title, over = {}) => ({ id, sourceKind: 'custom', sourceRef: id, title, choices: ['川沿い', '広場', '小さな坂', '木陰の道', '駅前'],
  category: 'みんなのお題', status: 'approved', useChallenge: true, useLive: false, reportCount: 0, updatedAt: 100, ...over });

async function setup(page, { hidden = true, save, reporter, logout } = {}) {
  const state = { catalog: [card('CUSFIXA', '架空の散歩先を選ぶなら？'), card('CUSFIXB', '架空の飲み物を選ぶなら？', { choices: ['水', 'お茶', '果汁', 'ココア', '炭酸水'] })], signedIn: true, saves: [], reports: [] };
  if (hidden) {
    state.catalog.push(card('CUSFIXQ', '通報で隠れた架空のお題は？', { status: 'quarantined', previousStatus: 'approved', reportCount: 1, choices: ['一', '二', '三', '四', '五'] }));
    state.reports.push({ id: 'r1', questionId: 'CUSFIXQ', reason: 'other', detail: '架空の通報', reportedAt: 1, reporterHash: 'a'.repeat(64), reporterRestricted: false });
  }
  await page.route('**/api/questions/admin/session', (route) => {
    if (route.request().method() === 'POST') state.signedIn = true;
    return route.fulfill(state.signedIn ? json(200, { csrfToken: 'fix-csrf', trusted: true, expiresAt: Date.now() + 900000 }) : json(401, { error: 'admin-session-required' }));
  });
  await page.route('**/api/questions/admin/session/logout', (route) => (logout ? logout(route, state) : route.fulfill(json(200, { revoked: true }))));
  await page.route('**/api/questions/admin/overview*', (route) => route.fulfill(state.signedIn
    ? json(200, { catalog: state.catalog, selectionStats: [], reports: state.reports, submissions: [], submissionPagination: { offset: 0, limit: 50, total: 0 } })
    : json(401, { error: 'admin-session-required' })));
  await page.route('**/api/questions/admin/reporters/**', (route) => (reporter ? reporter(route, state) : route.fulfill(json(200, {}))));
  await page.route('**/api/questions/admin/catalog/*', (route) => {
    const body = route.request().postDataJSON();
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').at(-1));
    state.saves.push({ id, ...body });
    if (save) return save(route, state, { id, ...body });
    const item = state.catalog.find((question) => question.id === id);
    Object.assign(item, body, { updatedAt: item.updatedAt + 1 });
    return route.fulfill(json(200, { question: item }));
  });
  await page.goto('/question-ops?analytics=exclude');
  await expect(page.locator('#dashboard')).toBeVisible();
  await expect(page.locator('#dashboard')).toHaveAttribute('aria-busy', 'false');
  await page.locator('#questionSearch').fill('CUSFIX');
  return state;
}
const row = (page, id) => page.locator(`#allQuestions tr[data-catalog="${id}"]`);
const status = (page) => page.locator('#authStatus');

test('隔離のお題があると上に知らせが出て、押すと隔離だけの一覧になる。なければ出ない', async ({ page }) => {
  await setup(page);
  await expect(page.locator('#quarantineNotice')).toBeVisible();
  await expect(page.locator('#quarantineNoticeText')).toHaveText('通報で隠れたお題が1問あります。');
  await expect(page.locator('#questionFilter option[value="quarantined"]')).toHaveText('隔離のみ（1問）');
  await page.locator('#showQuarantined').click();
  await expect(page.locator('#allQuestions tr[data-catalog]')).toHaveCount(1);
  await expect(row(page, 'CUSFIXQ')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('隔離のお題がなければ、知らせは出ない', async ({ page }) => {
  await setup(page, { hidden: false });
  await expect(page.locator('#quarantineNotice')).toBeHidden();
});

test('復元・通報者の制限に失敗したら、失敗を画面に出し、行の見た目を元に戻す', async ({ page }) => {
  await setup(page, { save: (route) => route.fulfill(json(500, { error: 'internal-error' })), reporter: (route) => route.fulfill(json(500, { error: 'internal-error' })) });
  await page.locator('#showQuarantined').click();
  const target = row(page, 'CUSFIXQ');
  await target.locator('[data-quarantine-action="restore"]').click();
  await expect(status(page)).toHaveClass(/error/);
  await expect(target).toHaveAttribute('data-status-row', 'quarantined');
  await expect(target.locator('[data-status]:checked')).toHaveCount(0);
  page.on('dialog', (dialog) => dialog.accept());
  await page.locator('#questionSearch').fill('CUSFIX');
  await expect(status(page)).toHaveClass(/error/);
  await target.locator('[data-question-reporter-action="restrict"]').click();
  await expect(status(page)).toHaveClass(/error/);
  await expect(page.locator('#dashboard')).toBeVisible();
});

test('ほかで変わったお題は上書きせず、読み直して知らせる。ほかの行の直しは残る', async ({ page }) => {
  const state = await setup(page, { hidden: false, save: (route, now, sent) => {
    const item = now.catalog.find((question) => question.id === sent.id);
    if (sent.updatedAt !== item.updatedAt) return route.fulfill(json(409, { error: 'question-catalog-conflict' }));
    Object.assign(item, sent, { updatedAt: item.updatedAt + 1 });
    return route.fulfill(json(200, { question: item }));
  } });
  await row(page, 'CUSFIXB').locator('[data-field="title"]').fill('まだ保存しない架空の直しは？');
  await row(page, 'CUSFIXA').locator('[data-field="title"]').fill('古い画面からの架空の直しは？');
  Object.assign(state.catalog[0], { status: 'quarantined', previousStatus: 'approved', updatedAt: 200 });
  await row(page, 'CUSFIXA').locator('[data-save]').click();
  await expect(status(page)).toContainText('ほかで変わっていたので、保存していません');
  expect(state.saves[0].updatedAt).toBe(100);
  expect(state.catalog[0]).toMatchObject({ status: 'quarantined', title: '架空の散歩先を選ぶなら？' });
  await expect(row(page, 'CUSFIXB').locator('[data-field="title"]')).toHaveValue('まだ保存しない架空の直しは？');
  await row(page, 'CUSFIXB').locator('[data-save]').click();
  await expect(status(page)).not.toContainText('ほかで変わって');
  expect(state.catalog[1]).toMatchObject({ title: 'まだ保存しない架空の直しは？', updatedAt: 101 });
});

test('保存のときにログインが切れていたら認証の欄を出し、直しは入れたまま残す', async ({ page }) => {
  const state = await setup(page, { hidden: false, save: (route, now) => { now.signedIn = false; return route.fulfill(json(401, { error: 'admin-session-required' })); } });
  await row(page, 'CUSFIXA').locator('[data-field="title"]').fill('ログインが切れても残る架空の直しは？');
  await row(page, 'CUSFIXA').locator('[data-save]').click();
  await expect(page.locator('#authPanel')).toBeVisible();
  await expect(row(page, 'CUSFIXA').locator('[data-field="title"]')).toHaveValue('ログインが切れても残る架空の直しは？');
  await page.locator('#adminToken').fill('x'.repeat(32));
  await page.locator('#adminOtp').fill('123456');
  await page.locator('#loadQuestions').click();
  await expect(page.locator('#authPanel')).toBeHidden();
  await expect(page.locator('#dashboard')).toHaveAttribute('aria-busy', 'false');
  await expect(row(page, 'CUSFIXA').locator('[data-field="title"]')).toHaveValue('ログインが切れても残る架空の直しは？');
  expect(state.saves).toHaveLength(1);
});

test('この端末の認証を解除できなかったら、解除したとは出さない', async ({ page }) => {
  let fail = true;
  await setup(page, { logout: (route) => (fail ? route.fulfill(json(500, { error: 'internal-error' })) : route.fulfill(json(200, { revoked: true }))) });
  await page.locator('#forgetTrustedDevice').click();
  await expect(status(page)).toContainText('解除できませんでした');
  await expect(page.locator('#dashboard')).toBeVisible();
  fail = false;
  await page.locator('#forgetTrustedDevice').click();
  await expect(status(page)).toContainText('解除しました');
  await expect(page.locator('#dashboard')).toBeHidden();
});

test('未保存の直しがあるときだけ、画面を離れる前に確かめる', async ({ page }) => {
  await setup(page, { hidden: false });
  const asks = () => page.evaluate(() => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; });
  expect(await asks()).toBe(false);
  await row(page, 'CUSFIXA').locator('[data-field="title"]').fill('未保存の架空の直しは？');
  expect(await asks()).toBe(true);
  await row(page, 'CUSFIXA').locator('[data-save]').click();
  await expect(page.locator('#dashboard')).toHaveAttribute('aria-busy', 'false');
  await expect.poll(asks).toBe(false);
});
