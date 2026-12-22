// 2026-12-22（本人の指示「適切な上限に変えて」・500は担当が決めた数）：参加の上限は500人。手元のサーバー（KV）は50人までなので、500人の応答は差し替えて画面だけを確かめる。
// 参加・数え方・割合の正しさは tests/unit/challenge-500.test.mjs（D1）で確かめる。
import { test, expect } from './test.mjs';

const cards = Array.from({ length: 10 }, (_, index) => ({ id: `many${index}`, title: `大人数の問題${index + 1}`, choices: ['ア', 'イ', 'ウ', 'エ', 'オ'] }));
const TOTAL = 500;
const name = (index) => `参加した人${index + 1}`;
const board = (count) => Array.from({ length: count }, (_, index) => ({ name: name(index), score: Math.max(0, 10 - Math.floor(index / 45)) }));

async function makeRoom(request) {
  const made = await request.post('/api/challenge/rooms', { data: { creatorName: '人気の人', cards, answers: Array(10).fill(0) } });
  expect(made.status()).toBe(201);
  return made.json();
}
async function replaceJson(page, url, change) {
  await page.route(url, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: change(await response.json()) });
  });
}
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const width of [375, 1200]) {
  test(`500人の結果：上位100人・全体の人数・自分の順位が出て、横にはみ出さない ${width}px`, async ({ page, request }) => {
    const { code } = await makeRoom(request);
    await page.setViewportSize({ width, height: 800 });
    await replaceJson(page, `**/api/challenge/rooms/${code}/result`, (data) => ({
      ...data, maxParticipants: TOTAL, board: board(100), boardTotal: TOTAL, boardSelf: { rank: 487, name: 'とても長い名前の人です', score: 1 },
    }));
    await page.goto(`/challenge?room=${code}`);
    await page.locator('#participant-name').fill('とても長い名前の人です');
    await page.locator('[data-action="join"]').click();
    for (let index = 0; index < 10; index += 1) {
      await expect(page.locator('.challenge-q-number')).toHaveText(`Q${index + 1}/10`);
      await page.locator('[data-action="answer"]').nth(1).click();
    }
    await expect(page.getByTestId('challenge-result-image')).toBeVisible();
    await expect(page.getByTestId('board-shown')).toHaveText('上位100人を表示しています（全体500人）。');
    const self = page.getByTestId('board-self');
    await expect(self).toContainText('あなたの順位');
    await expect(self.locator('.challenge-board-rank')).toHaveText('487');
    await expect(self.locator('li')).toContainText('とても長い名前の人です');
    expect(await noSideScroll(page)).toBeLessThanOrEqual(0);
    // 3桁の順位が名前に重ならない
    const gap = await self.locator('li').evaluate((row) => {
      const range = document.createRange();
      range.selectNodeContents(row.querySelector('.challenge-board-rank'));
      const label = document.createRange();
      label.selectNodeContents(row.querySelector('b'));
      return label.getBoundingClientRect().left - range.getBoundingClientRect().right;
    });
    expect(gap).toBeGreaterThan(2);
  });
}

test('100人までの順位は前と同じ形（全体の人数と自分の順位の行を足さない）', async ({ page, request }) => {
  const { code } = await makeRoom(request);
  await replaceJson(page, `**/api/challenge/rooms/${code}/ranking`, (data) => ({ ...data, participants: board(100) }));
  await page.goto(`/challenge/ranking?room=${code}`);
  await expect(page.locator('.challenge-ranking-list li')).toHaveCount(100);
  await expect(page.getByTestId('board-shown')).toHaveCount(0);
  await expect(page.getByTestId('board-self')).toHaveCount(0);
});

test('500人の管理画面：100人ずつ出て、最後の人の回答まで開ける。更新しても出した人数と位置が残る', async ({ page, request }) => {
  const { code, manageToken } = await makeRoom(request);
  await page.setViewportSize({ width: 375, height: 800 });
  await replaceJson(page, `**/api/challenge/rooms/${code}/manage`, (data) => ({
    ...data,
    room: { ...data.room, participantCount: TOTAL, completedParticipants: TOTAL, maxParticipants: TOTAL, full: true },
    participants: Array.from({ length: TOTAL }, (_, index) => ({
      id: `p${index}`, name: name(index), submitted: true, score: 10 - (index % 11), rankingParticipating: true,
      answers: cards.map((_, card) => ({ selected: card < 10 - (index % 11) ? 0 : 1, correct: 0, match: card < 10 - (index % 11) })),
    })),
    board: board(100), boardTotal: TOTAL,
  }));
  await page.goto(`/challenge/manage?room=${code}#manage=${manageToken}`);
  const people = page.locator('[data-participant-details]');
  await expect(people).toHaveCount(100);
  await expect(page.getByText(/500人回答済み/)).toBeVisible();
  expect(await noSideScroll(page)).toBeLessThanOrEqual(0);
  const more = page.locator('[data-action="more-participants"]');
  await expect(more).toHaveText('続きを見る（残り400人）');
  await more.scrollIntoViewIfNeeded();
  const before = (await more.boundingBox()).y;
  await more.click();
  await expect(people).toHaveCount(200);
  await expect(people.nth(100).locator('summary')).toBeFocused();
  // 押したボタンの所に続きの1人目が来る（画面が飛ばない）
  await page.waitForTimeout(100);
  const after = (await people.nth(100).locator('summary').boundingBox()).y;
  expect(Math.abs(after - before)).toBeLessThan(4);
  for (const count of [300, 400, 500]) { await more.click(); await expect(people).toHaveCount(count); }
  await expect(more).toHaveCount(0);
  await people.nth(499).locator('summary').click();
  await expect(people.nth(499).locator('li')).toHaveCount(10);
  await page.locator('[data-action="refresh-manage"]').click();
  await expect(page.locator('[data-action="refresh-manage"]')).toBeEnabled();
  await expect(people).toHaveCount(500);
  await expect(people.nth(499)).toHaveAttribute('open', '');
});
