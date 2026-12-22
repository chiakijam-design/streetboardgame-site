// 2026-12-22（見直し G1・G2・③6・③7・③8）：結果に戻れる・1台で次の人が答えられる・更新で位置と開いた詳細が残る・下書きを黙って上書きしない。
import { test, expect } from './test.mjs';

async function makeRoom(request, count = 2) {
  const cards = Array.from({ length: count }, (_, index) => ({ id: `flow${index}`, title: `流れの問題${index + 1}`, choices: ['ア', 'イ', 'ウ', 'エ', 'オ'] }));
  const made = await request.post('/api/challenge/rooms', { data: { creatorName: '出す人', cards, answers: Array(count).fill(0) } });
  expect(made.status()).toBe(201);
  return made.json();
}
async function play(page, name, choice, count = 2) {
  await page.locator('#participant-name').fill(name);
  await page.locator('[data-action="join"]').click();
  for (let index = 0; index < count; index += 1) {
    await expect(page.locator('.challenge-q-number')).toHaveText(`Q${index + 1}/${count}`);
    await page.locator('[data-action="answer"]').nth(choice).click();
  }
  await expect(page.getByTestId('challenge-result-image')).toBeVisible();
}

test('G1：「私のことも当ててみて」のあと「戻る」で自分の結果に戻れる', async ({ page, request }) => {
  const { code } = await makeRoom(request);
  await page.goto('/about');
  await page.goto(`/challenge?room=${code}`);
  await play(page, 'もどる人', 0);
  await page.locator('[data-action="swap-roles"]').click();
  await expect(page).toHaveURL('/challenge?role=swap');
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`room=${code}`));
  await expect(page.getByTestId('challenge-role-swap')).toBeVisible();
  await expect(page.locator('#challenge-result-score-title')).toHaveText('2/2問 正解');
  await page.goForward();
  await expect(page.getByTestId('creator-resume')).toContainText('もどる人');
});

test('「私のことも当ててみて」を押して何も答えずに戻り、もう一度押しても、確かめで止まらず1問目が開く', async ({ page, request }) => {
  const { code } = await makeRoom(request);
  await page.goto(`/challenge?room=${code}`);
  await play(page, 'もう一度の人', 0);
  await page.locator('[data-action="swap-roles"]').click();
  await expect(page.locator('.challenge-hero h1')).toHaveText('もう一度の人さんのクイズを作成');
  await page.goBack();
  await page.locator('[data-action="swap-roles"]').click();
  await expect(page.locator('.challenge-hero h1')).toHaveText('もう一度の人さんのクイズを作成');
  await expect(page.locator('.challenge-q-number')).toHaveText('Q1/2');
});

test('G2：同じ端末で次の人が自分の名前で答えられ、前の人の結果と鍵は消えない', async ({ page, request }) => {
  const { code, manageToken } = await makeRoom(request);
  await page.goto(`/challenge?room=${code}`);
  await play(page, 'ひとりめ', 0);
  const first = await page.evaluate((key) => localStorage.getItem(key), `watachan-challenge-token:${code}`);
  const next = page.locator('[data-action="next-person"]');
  await expect(next).toHaveText('この端末で別の人が答える');
  await next.click();
  await expect(page.locator('#participant-name')).toHaveValue('');
  await expect(page.locator('#challenge-app')).not.toContainText('ひとりめ');
  // まだ参加していなければ、開き直すと前の結果のまま
  await page.reload();
  await expect(page.getByTestId('challenge-role-swap')).toBeVisible();
  await page.locator('[data-action="next-person"]').click();
  await play(page, 'ふたりめ', 1);
  await expect(page.locator('#challenge-result-score-title')).toHaveText('0/2問 正解');
  const kept = await page.evaluate((c) => ({ now: localStorage.getItem(`watachan-challenge-token:${c}`), earlier: JSON.parse(localStorage.getItem(`watachan-challenge-earlier-tokens:${c}`)) }), code);
  expect(kept.now).not.toBe(first);
  expect(kept.earlier).toEqual([first]);
  const managed = await (await request.get(`/api/challenge/rooms/${code}/manage`, { headers: { 'x-challenge-manage-token': manageToken } })).json();
  expect(managed.participants.map((person) => [person.name, person.score]).sort()).toEqual([['ひとりめ', 2], ['ふたりめ', 0]].sort());
});

test('③6：「回答状況を更新」で、見ている位置と開いた詳細が変わらない', async ({ page, request }) => {
  const { code, manageToken } = await makeRoom(request);
  for (const name of ['一', '二', '三']) {
    const { participantToken } = await (await request.post(`/api/challenge/rooms/${code}/join`, { data: { name } })).json();
    await request.post(`/api/challenge/rooms/${code}/submit`, { headers: { 'x-challenge-participant-token': participantToken }, data: { answers: [0, 1] } });
  }
  await page.goto(`/challenge/manage?room=${code}#manage=${manageToken}`);
  await expect(page.locator('[data-participant-details]')).toHaveCount(3);
  await page.locator('.challenge-all-distributions').evaluate((detail) => { detail.open = true; });
  await page.locator('[data-result-share-fallback]').first().evaluate((detail) => { detail.open = true; });
  await page.locator('[data-participant-details]').evaluateAll((list) => list.forEach((detail) => { detail.open = true; }));
  await request.post(`/api/challenge/rooms/${code}/join`, { data: { name: '四' } });
  const button = page.locator('[data-action="refresh-manage"]');
  await button.scrollIntoViewIfNeeded();
  const before = await button.evaluate((element) => element.getBoundingClientRect().top);
  await button.click();
  await expect(page.locator('[data-participant-details]')).toHaveCount(4);
  await expect(page.locator('[data-participant-details][open]')).toHaveCount(3);
  await expect(page.locator('.challenge-all-distributions')).toHaveAttribute('open', '');
  await expect(page.locator('[data-result-share-fallback]').first()).toHaveAttribute('open', '');
  await expect.poll(async () => Math.abs(await button.evaluate((element) => element.getBoundingClientRect().top) - before)).toBeLessThanOrEqual(2);
  await expect(button).toBeEnabled();
});

test('③7・③8：トップから始めて読み直しても再開でき、答えた下書きは新しく作っても消えない', async ({ page }) => {
  await page.goto('/');
  await page.locator('#top-creator-name').fill('下書きの人');
  await page.getByRole('button', { name: 'わたし理解度診断を作る' }).click();
  await expect(page.locator('.challenge-q-number')).toHaveText('Q1/10');
  await page.reload();
  await expect(page.getByTestId('creator-resume')).toContainText('下書きの人');
  // 1問も答えていない下書きは残さない
  await page.locator('#creator-name').fill('作り直す人');
  await page.locator('[data-action="start-create"]').click();
  await page.locator('[data-action="builder-answer"]').first().click();
  await expect(page.locator('.challenge-q-number')).toHaveText('Q2/10');
  await page.reload();
  await expect(page.getByTestId('creator-resume-earlier')).toHaveCount(0);
  await page.locator('#creator-name').fill('別の人');
  await page.locator('[data-action="start-create"]').click();
  await expect(page.locator('.challenge-hero h1')).toHaveText('別の人さんのクイズを作成');
  await page.reload();
  const earlier = page.getByTestId('creator-resume-earlier');
  await expect(earlier).toContainText('作り直す人さんのクイズ');
  await expect(earlier).toContainText('Q2/10から再開できます。');
  await earlier.locator('[data-action="resume-earlier"]').click();
  await expect(page.locator('.challenge-q-number')).toHaveText('Q2/10');
  await expect(page.locator('.challenge-hero h1')).toHaveText('作り直す人さんのクイズを作成');
});

test('G2・B2：英語とドイツ語でも、次の人の入口と短いクイズの文が日本語のまま残らない', async ({ page, request }) => {
  for (const [locale, next, resume] of [['en', 'Someone else answers on this device', 'Resume from Q2/3.'], ['de', 'Jemand anderes antwortet auf diesem Gerät', 'Q2/3']]) {
    const { code } = await makeRoom(request, 3);
    await page.goto(`/${locale}/challenge?room=${code}`);
    await play(page, 'Mia', 0, 3);
    await expect(page.locator('[data-action="next-person"]')).toHaveText(next);
    await expect(page.getByTestId('challenge-result-crowd-wait')).not.toContainText(/[ぁ-ん]/);
    await expect(page.getByTestId('retry-clears-answers')).not.toContainText(/[ぁ-ん]/);
    await expect(page.getByTestId('challenge-result-image')).toHaveAttribute('alt', /^(?:Mia scored 3\/3 on 出す人’s quiz and earned King of 出す人\.|[^ぁ-ん問]*出す人[^ぁ-ん問]*出す人[^ぁ-ん問]*)$/);
    await page.locator('[data-action="swap-roles"]').click();
    await page.locator('[data-action="builder-answer"]').first().click();
    await page.goto(`/${locale}/challenge`);
    await expect(page.getByTestId('creator-resume')).toContainText(resume);
    await expect(page.getByTestId('creator-resume')).not.toContainText(/[ぁ-ん]/);
    await page.evaluate(() => localStorage.removeItem('watachan-challenge-creator-draft:v1'));
  }
});
