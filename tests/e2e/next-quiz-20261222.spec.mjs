// 2026-12-22（広がりの直し）：答え終わりから少ない手数で作れる・送り返しと再送の一言・ほかのお題への道。
import { test, expect } from './test.mjs';

async function answered(page, request, count = 2) {
  const cards = Array.from({ length: count }, (_, index) => ({ id: `next${index}`, title: `次の問題${index + 1}`, choices: ['ア', 'イ', 'ウ', 'エ', 'オ'] }));
  const made = await request.post('/api/challenge/rooms', { data: { creatorName: '出す人', cards, answers: Array(count).fill(0) } });
  expect(made.status()).toBe(201);
  const room = await made.json();
  await page.goto(`/challenge?room=${room.code}`);
  await page.locator('#participant-name').fill('答えた人');
  await page.locator('[data-action="join"]').click();
  for (let index = 0; index < count; index += 1) {
    await expect(page.locator('.challenge-q-number')).toHaveText(`Q${index + 1}/${count}`);
    await page.locator('[data-action="answer"]').nth(1).click();
  }
  await expect(page.getByTestId('challenge-result-image')).toBeVisible();
  return room;
}

test('答え合わせのすぐ下のボタンで「次は私が出題する」に戻れ、送り返しの一言が出る', async ({ page, request }) => {
  await answered(page, request);
  await expect(page.getByTestId('challenge-role-swap')).toContainText('私のことも当ててみて');
  const jump = page.getByTestId('jump-to-next-quiz');
  expect(await jump.evaluate((element) => Boolean(document.querySelector('[data-testid="challenge-ai-review"]').compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await jump.click();
  await expect(page.locator('[data-action="swap-roles"]')).toBeInViewport();
  await page.locator('[data-action="swap-roles"]').click();
  await expect(page.locator('.challenge-hero h1')).toHaveText('答えた人さんのクイズを作成');
  // 1問も答えずに戻って、もう一度押しても止まらない
  await page.goBack();
  await page.locator('[data-action="swap-roles"]').click();
  await expect(page.locator('.challenge-q-number')).toHaveText('Q1/2');
  await page.locator('[data-action="builder-answer"]').first().click();
  await expect(page.locator('.challenge-q-number')).toHaveText('Q2/2');
  await page.locator('[data-action="builder-answer"]').first().click();
  await expect(page.getByTestId('first-friend-prompt')).toHaveText('まずは、クイズをくれた友達に送り返してみよう。');
});

test('「新しい問題で作る」は、答えたときの名前で1問目から始まる', async ({ page, request }) => {
  await answered(page, request);
  await page.locator('[data-action="start-fresh-quiz"]').click();
  await expect(page).toHaveURL('/challenge');
  await expect(page.locator('.challenge-hero h1')).toHaveText('答えた人さんのクイズを作成');
  await expect(page.locator('.challenge-q-number')).toHaveText('Q1/10');
  await page.goBack();
  await expect(page.getByTestId('challenge-role-swap')).toBeVisible();
});

test('1人が答えたあとの作った人の画面：再送の一言・共有ボタンへ戻る・ほかのお題', async ({ page, request }) => {
  const { code, manageToken } = await answered(page, request);
  await page.goto(`/challenge/manage?room=${code}#manage=${manageToken}`);
  await expect(page.getByTestId('resend-prompt')).toHaveText('もう答えてくれた友達がいます。まだの友達にも送ってみよう。');
  await expect(page.getByTestId('first-friend-prompt')).toHaveCount(0);
  const address = page.url();
  await page.locator('[data-action="jump-invite-share"]').click();
  await expect(page.locator('[data-result-share="native"]')).toBeInViewport();
  expect(page.url()).toBe(address);
  await expect(page.getByTestId('other-themes')).toHaveAttribute('href', '/challenge/library');
  await page.goto(`/challenge/ranking?room=${code}`);
  await page.getByTestId('other-themes').click();
  await expect(page).toHaveURL('/challenge/library');
});
