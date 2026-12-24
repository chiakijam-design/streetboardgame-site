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
