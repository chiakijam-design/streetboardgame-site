// 2026-12-24（改善案10）：「この仲間のクイズ」。押すまで並ばない・押すともとの理解度ボードに並ぶ・外せる・結果の画面の並びは変えない。
import { test, expect } from './test.mjs';

test('答えたあとに作ったクイズは、押したときだけ、もとの理解度ボードに並ぶ', async ({ page, request }) => {
  const cards = [{ id: 'group0', title: '仲間の問題', choices: ['ア', 'イ', 'ウ', 'エ', 'オ'] }];
  const made = await (await request.post('/api/challenge/rooms', { data: { creatorName: 'はじめの人', cards, answers: [0] } })).json();
  await page.goto(`/challenge?room=${made.code}`);
  await page.locator('#participant-name').fill('ふたりめ');
  await page.locator('[data-action="join"]').click();
  await page.locator('[data-action="answer"]').first().click();
  await expect(page.getByTestId('challenge-result-image')).toBeVisible();
  await expect(page.getByTestId('group-quizzes')).toHaveCount(0);
  await page.locator('[data-action="swap-roles"]').click();
  await expect(page.locator('.challenge-q-number')).toHaveText('Q1/1');
  await page.locator('[data-action="builder-answer"]').first().click();
  const confirm = page.locator('[data-action="confirm-finish"]');
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await expect(page.getByTestId('challenge-share-screen')).toBeVisible();
  const panel = page.getByTestId('group-panel');
  await expect(panel).toContainText('この仲間にも見せる？');
  expect((await (await request.get(`/api/challenge/rooms/${made.code}/ranking`)).json()).group).toBeUndefined();
  await panel.locator('[data-action="group-share"]').click();
  await expect(panel).toContainText('この仲間の一覧に並んでいます');
  expect((await (await request.get(`/api/challenge/rooms/${made.code}/ranking`)).json()).group).toHaveLength(1);

  await page.goto(`/challenge/ranking?room=${made.code}`);
  const list = page.getByTestId('group-quizzes');
  await expect(list).toContainText('ふたりめさんのクイズ');
  // 結果の画面では「私のことも当ててみて」とシェアより下
  await page.goto(`/challenge?room=${made.code}`);
  await expect(list).toBeVisible();
  const order = await page.evaluate(() => ['challenge-role-swap', 'challenge-result-share', 'group-quizzes'].map((id) => document.querySelector(`[data-testid="${id}"]`).getBoundingClientRect().top));
  expect(order).toEqual([...order].sort((a, b) => a - b));
  await expect(list.locator('a')).toHaveAttribute('href', /^\/challenge\?room=[A-Z2-9]{8}$/);
});

// 2026-12-24（改善案11）：作った人への「新しく◯人が答えました」
test('前に見たときより答えた人が増えていたら、トップの下に知らせ、開くと次に増えるまで出ない', async ({ page, request }) => {
  const cards = [{ id: 'news0', title: '知らせの問題', choices: ['ア', 'イ', 'ウ', 'エ', 'オ'] }];
  const made = await (await request.post('/api/challenge/rooms', { data: { creatorName: '作った人', cards, answers: [0] } })).json();
  await page.goto('/about');
  await page.evaluate(({ code, token }) => {
    localStorage.setItem('watachan-challenge-manage-history:v1', JSON.stringify([{ code, token, creatorName: '作った人', updatedAt: Date.now() }]));
    localStorage.setItem('watachan-challenge-seen-answers:v1', JSON.stringify({ [code]: 0 }));
  }, { code: made.code, token: made.manageToken });
  const bar = page.locator('#new-answers');
  const checked = () => page.waitForResponse((response) => response.url().endsWith('/api/challenge/new-answers'));
  await Promise.all([checked(), page.goto('/')]);
  await expect(bar).toHaveCount(0);
  const joined = await (await request.post(`/api/challenge/rooms/${made.code}/join`, { data: { name: '答えた人', boardPolicy: 'auto-best-v1' } })).json();
  await request.post(`/api/challenge/rooms/${made.code}/answer`, { data: { questionIndex: 0, choice: 0 }, headers: { 'x-challenge-participant-token': joined.participantToken } });
  await page.goto('/');
  await expect(bar).toContainText('新しく1人が答えました');
  await page.goto('/challenge');
  await expect(bar).toContainText('新しく1人が答えました');
  await bar.getByRole('link', { name: '見る' }).click();
  await expect(page.getByTestId('challenge-share-screen')).toBeVisible();
  await Promise.all([checked(), page.goto('/')]);
  await expect(bar).toHaveCount(0);
});
