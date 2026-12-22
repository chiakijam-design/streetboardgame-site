// 2026-12-04（作り直しの安全網 P0-W）：src/challenge/api.js の今の応答と、D1 に書いた中身を golden に固める。
// W3（DB の読み書きを1か所にまとめる）で、作る・参加・答える・結果・ボード・やり直し・数え方の
// どの API も「状態コード・見出し・JSON・D1 に残る行」が変わらないことを確かめるためのもの。
// - 本番と同じ D1（migrations/ を全部入れた偽物）と、e2e のテストサーバーが使う KV の両方で同じ手順を流す。
// - 時刻は1手ごとに1秒ずつ進める。部屋のコード・鍵・ハッシュは出てきた順の番号に伏せる。
// - golden は tests/golden/challenge-api.json。意図して応答を変えたときだけ：
//   UPDATE_GOLDEN=1 node --test tests/unit/challenge-api-golden.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleChallengeApi } from '../../src/challenge/api.js';
import { LIBRARY_CATALOG } from '../../src/generated/library-catalog.js';
import { compareGolden, createMasker, migratedD1, dumpTable, fixedClock, blockNetwork } from '../helpers/golden.mjs';

// 2026-12-05 00:00 JST ちょうど（1分の区切りの頭。流量制限の retry-after もこれで決まる）。
const BASE = Date.UTC(2026, 11, 4, 15, 0, 0);
const ORIGIN = 'https://www.streetboardgame.com';

class MemoryKV {
  constructor() { this.values = new Map(); }
  async get(key, options = {}) {
    const value = this.values.get(key);
    if (value == null) return null;
    return options.type === 'json' ? JSON.parse(value) : value;
  }
  async put(key, value) { this.values.set(key, String(value)); }
}

function customCards(count) {
  return Array.from({ length: count }, (_, index) => ({
    id: `T${index}`, category: 'テスト', title: `問題${index + 1}`, choices: ['A', 'B', 'C', 'D', 'E'],
  }));
}

function createRunner(env, clock) {
  const steps = [];
  const masker = createMasker();
  const codes = [];
  const maskString = (value) => {
    let out = value;
    for (const code of codes) out = out.split(code).join(masker('room', code));
    if (/^[a-f0-9]{48}$/i.test(out)) return masker('token', out);
    if (/^[a-f0-9]{64}$/i.test(out)) return masker('sha', out);
    if (/^[a-f0-9]{24}$/i.test(out)) return masker('pid', out);
    // 文字列の中に埋まったハッシュ（流量制限の鍵など）は番号なしで伏せる（乱数の鍵から作られ、並びも揺れるため）。
    return out.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<uuid>').replace(/[a-f0-9]{64}/gi, '<sha>');
  };
  const mask = (value) => {
    if (typeof value === 'string') return maskString(value);
    if (Array.isArray(value)) return value.map(mask);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [maskString(k), mask(v)]));
    return value;
  };
  async function call(label, method, path, { body, headers = {}, rawBody, record = true } = {}) {
    clock.advance(1000);
    const init = { method, headers: { ...headers } };
    if (rawBody !== undefined) init.body = rawBody;
    else if (body !== undefined) { init.body = JSON.stringify(body); init.headers['content-type'] = 'application/json'; }
    const response = await handleChallengeApi(new Request(ORIGIN + path, init), env, path);
    const text = await response.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = { text }; }
    if (json?.code && /^[A-Z2-9]{8}$/.test(json.code) && json.manageToken && !codes.includes(json.code)) codes.push(json.code);
    if (record) {
      steps.push({
        step: label,
        request: mask(`${method} ${path}`),
        status: response.status,
        headers: Object.fromEntries([...response.headers.entries()].sort(([a], [b]) => a.localeCompare(b))),
        body: mask(json),
      });
    }
    return { status: response.status, json };
  }
  return { call, steps, mask, codes };
}

async function scenario(env, clock, { d1, hiddenId, libraryCard }) {
  const runner = createRunner(env, clock);
  const { call } = runner;
  const participant = (token) => ({ 'x-challenge-participant-token': token });
  const manage = (token) => ({ 'x-challenge-manage-token': token });

  await call('前もっての問い合わせ', 'OPTIONS', '/api/challenge/rooms');
  await call('作る：問題なし', 'POST', '/api/challenge/rooms', { body: { creatorName: '出す人', cards: [], answers: [] } });
  await call('作る：問題文が空', 'POST', '/api/challenge/rooms', { body: { creatorName: '出す人', cards: [{ title: '', choices: ['A', 'B', 'C', 'D', 'E'] }], answers: [0] } });
  await call('作る：答えの数が違う', 'POST', '/api/challenge/rooms', { body: { creatorName: '出す人', cards: customCards(2), answers: [0] } });
  await call('作る：壊れた JSON', 'POST', '/api/challenge/rooms', { rawBody: '{', headers: { 'content-type': 'application/json' } });
  if (hiddenId) {
    await call('作る：非公開のお題が入っている', 'POST', '/api/challenge/rooms', {
      body: { creatorName: '出す人', cards: [{ ...customCards(1)[0], sourceId: hiddenId }], answers: [0] },
    });
  }
  const cards = [{ ...libraryCard }, ...customCards(2)];
  const created = await call('作る：3問（共通のお題1問＋自作2問）', 'POST', '/api/challenge/rooms', {
    body: { creatorName: '  出す\u0007人のながーい名前です  ', cards, answers: [1, 2, 3] },
  });
  assert.equal(created.status, 201);
  const code = created.json.code;
  const manageToken = created.json.manageToken;
  const room = `/api/challenge/rooms/${code}`;

  await call('部屋を読む', 'GET', room);
  await call('ない部屋を読む', 'GET', '/api/challenge/rooms/ZZZZZZZZ');
  await call('管理：鍵なし', 'GET', `${room}/manage`);
  await call('管理：違う鍵', 'GET', `${room}/manage`, { headers: manage('f'.repeat(48)) });
  await call('管理：まだ誰もいない', 'GET', `${room}/manage`, { headers: manage(manageToken) });
  await call('ボード：まだ誰もいない', 'GET', `${room}/ranking`);

  await call('参加：名前なし', 'POST', `${room}/join`, { body: { name: '   ' } });
  const a = await call('参加：Aさん（自動でボードに載る）', 'POST', `${room}/join`, { body: { name: 'Aさん', boardPolicy: 'auto-best-v1' } });
  const b = await call('参加：Bさん', 'POST', `${room}/join`, { body: { name: 'Bさん' } });
  const c = await call('参加：Cさん', 'POST', `${room}/join`, { body: { name: 'Cさん' } });
  const tokenA = a.json.participantToken;
  const tokenB = b.json.participantToken;
  const tokenC = c.json.participantToken;
  await call('参加：Aさんが同じ鍵で戻る', 'POST', `${room}/join`, { body: {}, headers: participant(tokenA) });
  await call('参加：Bさんが戻って自動ボードを選ぶ', 'POST', `${room}/join`, { body: { boardPolicy: 'auto-best-v1' }, headers: participant(tokenB) });
  await call('参加：知らない鍵は新しい人として名前が要る', 'POST', `${room}/join`, { body: {}, headers: participant('e'.repeat(48)) });

  await call('答える：鍵なし', 'POST', `${room}/answer`, { body: { questionIndex: 0, choice: 0 } });
  await call('答える：問題の番号が範囲外', 'POST', `${room}/answer`, { body: { questionIndex: 3, choice: 0 }, headers: participant(tokenA) });
  await call('答える：選択肢が範囲外', 'POST', `${room}/answer`, { body: { questionIndex: 0, choice: 5 }, headers: participant(tokenA) });
  await call('答える：順番を飛ばす', 'POST', `${room}/answer`, { body: { questionIndex: 1, choice: 0 }, headers: participant(tokenA) });
  await call('答える：Aさん1問目（正解）', 'POST', `${room}/answer`, { body: { questionIndex: 0, choice: 1 }, headers: participant(tokenA) });
  await call('答える：Aさん1問目をもう一度（同じ答え）', 'POST', `${room}/answer`, { body: { questionIndex: 0, choice: 1 }, headers: participant(tokenA) });
  await call('答える：Aさん1問目を変えようとする', 'POST', `${room}/answer`, { body: { questionIndex: 0, choice: 4 }, headers: participant(tokenA) });
  await call('結果：Aさんはまだ途中', 'GET', `${room}/result`, { headers: participant(tokenA) });
  await call('答える：Aさん2問目（はずれ）', 'POST', `${room}/answer`, { body: { questionIndex: 1, choice: 0 }, headers: participant(tokenA) });
  await call('答える：Aさん3問目（正解・終わり）', 'POST', `${room}/answer`, { body: { questionIndex: 2, choice: 3 }, headers: participant(tokenA) });
  await call('答える：終わったあとに次の問題', 'POST', `${room}/answer`, { body: { questionIndex: 2, choice: 0 }, headers: participant(tokenA) });

  await call('まとめて送る：数が違う', 'POST', `${room}/submit`, { body: { answers: [1, 2] }, headers: participant(tokenB) });
  await call('まとめて送る：Bさん（全問正解）', 'POST', `${room}/submit`, { body: { answers: [1, 2, 3] }, headers: participant(tokenB) });
  await call('まとめて送る：Bさんもう一度', 'POST', `${room}/submit`, { body: { answers: [1, 2, 3] }, headers: participant(tokenB) });
  await call('答える：Cさん1問目', 'POST', `${room}/answer`, { body: { questionIndex: 0, choice: 0 }, headers: participant(tokenC) });
  await call('まとめて送る：Cさんは1問ずつ始めている', 'POST', `${room}/submit`, { body: { answers: [0, 0, 0] }, headers: participant(tokenC) });
  await call('結果：Bさん（まだ2人しか終わっていない）', 'GET', `${room}/result`, { headers: participant(tokenB) });
  await call('答える：Cさん2問目', 'POST', `${room}/answer`, { body: { questionIndex: 1, choice: 2 }, headers: participant(tokenC) });
  await call('答える：Cさん3問目（終わり）', 'POST', `${room}/answer`, { body: { questionIndex: 2, choice: 3 }, headers: participant(tokenC) });

  await call('結果：鍵なし', 'GET', `${room}/result`);
  await call('結果：知らない鍵', 'GET', `${room}/result`, { headers: participant('d'.repeat(48)) });
  await call('結果：Aさん（3人終わり・選ばれた数が見える）', 'GET', `${room}/result`, { headers: participant(tokenA) });
  await call('結果：Cさん', 'GET', `${room}/result`, { headers: participant(tokenC) });
  await call('部屋を読む：3人終わり', 'GET', room);
  await call('ボード：自動のAさん・Bさんだけ', 'GET', `${room}/ranking`);

  await call('ボードに載せる：鍵なし', 'POST', `${room}/ranking`, { body: {} });
  await call('ボードに載せる：Cさん', 'POST', `${room}/ranking`, { body: {}, headers: participant(tokenC) });
  await call('ボードに載せる：Cさんもう一度', 'POST', `${room}/ranking`, { body: {}, headers: participant(tokenC) });
  await call('ボードから外す：自動のAさんは外せない', 'DELETE', `${room}/ranking`, { headers: participant(tokenA) });
  await call('ボードから外す：Cさん', 'DELETE', `${room}/ranking`, { headers: participant(tokenC) });
  await call('ボードから外す：Cさんもう一度', 'DELETE', `${room}/ranking`, { headers: participant(tokenC) });
  await call('ボード：Cさんが外れた', 'GET', `${room}/ranking`);

  await call('やり直す：鍵なし', 'POST', `${room}/retry`, { body: {} });
  await call('やり直す：Aさん', 'POST', `${room}/retry`, { body: {}, headers: participant(tokenA) });
  await call('やり直す：Aさんもう一度（まだ答えていない）', 'POST', `${room}/retry`, { body: {}, headers: participant(tokenA) });
  await call('やり直す：Cさんが自動ボードを選ぶ', 'POST', `${room}/retry`, { body: { boardPolicy: 'auto-best-v1' }, headers: participant(tokenC) });
  await call('ボード：やり直し中も前の点が残る', 'GET', `${room}/ranking`);
  await call('答える：Aさんやり直し1問目（はずれ）', 'POST', `${room}/answer`, { body: { questionIndex: 0, choice: 0 }, headers: participant(tokenA) });
  await call('答える：Aさんやり直し2問目', 'POST', `${room}/answer`, { body: { questionIndex: 1, choice: 0 }, headers: participant(tokenA) });
  await call('答える：Aさんやり直し3問目（前より低い点）', 'POST', `${room}/answer`, { body: { questionIndex: 2, choice: 0 }, headers: participant(tokenA) });
  await call('ボード：Aさんはいちばん良い点のまま', 'GET', `${room}/ranking`);

  await call('操作の数：外のサイトから', 'POST', `${room}/actions`, { rawBody: JSON.stringify({ metric: 'answer_report_viewed' }), headers: { ...participant(tokenB), origin: 'https://example.com' } });
  await call('操作の数：鍵なし', 'POST', `${room}/actions`, { rawBody: JSON.stringify({ metric: 'answer_report_viewed' }) });
  await call('操作の数：やり直し中のCさん', 'POST', `${room}/actions`, { rawBody: JSON.stringify({ metric: 'answer_report_viewed' }), headers: participant(tokenC) });
  await call('操作の数：知らない操作', 'POST', `${room}/actions`, { rawBody: JSON.stringify({ metric: 'nope' }), headers: participant(tokenB) });
  await call('操作の数：大きすぎる', 'POST', `${room}/actions`, { rawBody: JSON.stringify({ metric: 'x'.repeat(200) }), headers: participant(tokenB) });
  await call('操作の数：Bさん', 'POST', `${room}/actions`, { rawBody: JSON.stringify({ metric: 'answer_report_viewed' }), headers: { ...participant(tokenB), origin: ORIGIN } });
  // 1つの鍵で1分に12回まで。13回目が 429（D1 のときだけ数える）。
  let lastAction;
  for (let i = 0; i < 12; i += 1) {
    lastAction = await call('操作の数：続けて', 'POST', `${room}/actions`, { rawBody: JSON.stringify({ metric: 'result_image_ready' }), headers: participant(tokenB), record: false });
  }
  runner.steps.push({ step: '操作の数：1分に13回目', status: lastAction.status, body: runner.mask(lastAction.json) });

  await call('共有ボタン：壊れた中身', 'POST', `${room}/share-actions`, { rawBody: '{', headers: participant(tokenB) });
  await call('共有ボタン：知らない場所', 'POST', `${room}/share-actions`, { rawBody: JSON.stringify({ surface: 'home', action: 'copy' }), headers: participant(tokenB) });
  await call('共有ボタン：結果（Bさん）', 'POST', `${room}/share-actions`, { rawBody: JSON.stringify({ surface: 'result', action: 'line' }), headers: participant(tokenB) });
  await call('共有ボタン：結果（やり直し中のCさん）', 'POST', `${room}/share-actions`, { rawBody: JSON.stringify({ surface: 'result', action: 'line' }), headers: participant(tokenC) });
  await call('共有ボタン：招待（管理の鍵なし）', 'POST', `${room}/share-actions`, { rawBody: JSON.stringify({ surface: 'invite', action: 'copy' }) });
  await call('共有ボタン：招待（管理の鍵）', 'POST', `${room}/share-actions`, { rawBody: JSON.stringify({ surface: 'invite', action: 'copy' }), headers: manage(manageToken) });
  await call('共有ボタン：ない部屋', 'POST', '/api/challenge/rooms/ZZZZZZZZ/share-actions', { rawBody: JSON.stringify({ surface: 'invite', action: 'copy' }), headers: manage(manageToken) });

  await call('共有から来た数：正しい', 'POST', '/api/challenge/funnel', { rawBody: JSON.stringify({ step: 'arrived', channel: 'line', locale: 'en' }) });
  await call('共有から来た数：知らない段階', 'POST', '/api/challenge/funnel', { rawBody: JSON.stringify({ step: 'paid', channel: 'line', locale: 'en' }) });
  await call('共有から来た数：大きすぎる', 'POST', '/api/challenge/funnel', { rawBody: JSON.stringify({ step: 'arrived', channel: 'line', locale: 'en', pad: 'x'.repeat(200) }) });

  await call('お題の人気の一覧', 'GET', '/api/challenge/library');
  await call('管理：3人の答え', 'GET', `${room}/manage`, { headers: manage(manageToken) });
  await call('ない道', 'GET', `${room}/unknown`);
  await call('違う方法', 'PUT', room);
  await call('部屋のコードの形が違う', 'GET', '/api/challenge/rooms/abc');

  // D1 は500人、KV は50人まで。次の1人は 409（2026-12-22 本人の指示で 50→500）。
  const limit = d1 ? 500 : 50;
  const second = await call('作る：満員を試す部屋', 'POST', '/api/challenge/rooms', { body: { creatorName: '満員', cards: customCards(1), answers: [0] }, record: false });
  let joined = 0;
  for (let i = 0; i < limit; i += 1) {
    const r = await call('参加：満員まで', 'POST', `/api/challenge/rooms/${second.json.code}/join`, { body: { name: `人${i}` }, record: false });
    if (r.status === 201) joined += 1;
  }
  runner.steps.push({ step: `参加：${limit}人まで入れた数`, joined });
  await call('参加：満員の次の1人', 'POST', `/api/challenge/rooms/${second.json.code}/join`, { body: { name: '次の1人' } });
  await call('部屋を読む：満員', 'GET', `/api/challenge/rooms/${second.json.code}`);

  // 30日たつと読めない。
  clock.advance(30 * 24 * 60 * 60 * 1000);
  await call('30日たった部屋を読む', 'GET', room);
  await call('30日たった部屋に参加', 'POST', `${room}/join`, { body: { name: 'Dさん' } });

  return runner;
}

function libraryCardFor(hiddenIds) {
  for (const { name, questions } of LIBRARY_CATALOG) {
    for (const card of questions) if (!hiddenIds.has(card.id)) return { ...card, sourceId: card.id, category: name };
  }
  throw new Error('公開のお題がない');
}

test('クイズ API の応答と D1 の中身が golden（tests/golden/challenge-api.json）と同じ', async () => {
  const unblock = blockNetwork();
  const clock = fixedClock(BASE);
  const { sqlite, db } = migratedD1();
  try {
    const hidden = new Set(sqlite.prepare("SELECT question_id FROM question_catalog WHERE status <> 'approved'").all().map((row) => row.question_id));
    const libraryCard = libraryCardFor(hidden);
    const hiddenId = [...hidden].sort()[0];

    const d1Runner = await scenario({ REMOTE_DB: db }, clock, { d1: true, hiddenId, libraryCard });
    const tables = {
      // 並びは乱数でない列で決める（部屋のコード・鍵のハッシュは毎回変わる）。
      challenge_rooms: 'created_at', challenge_participants: 'created_at, name', challenge_question_stats: 'question_id',
      play_daily_counts: 'day, mode, metric', play_daily_actions: 'day, mode, metric', play_daily_share_actions: 'day, surface, action',
      play_daily_share_funnel: 'day, locale, channel, step', rate_limits: 'window_start, request_count',
    };
    const d1Tables = {};
    for (const [table, order] of Object.entries(tables)) {
      let rows = dumpTable(sqlite, table, order);
      // 満員を試す部屋の人は数だけにする。
      if (table === 'challenge_participants') rows = rows.filter((row) => !/^人\d+$/.test(row.name)).concat([{ note: `満員の部屋の参加者 ${sqlite.prepare("SELECT COUNT(*) AS n FROM challenge_participants WHERE name LIKE '人%'").get().n} 人は省略` }]);
      rows = d1Runner.mask(rows);
      if (table === 'rate_limits') rows.sort((x, y) => JSON.stringify(x).localeCompare(JSON.stringify(y)));
      d1Tables[table] = rows;
    }

    clock.set(BASE);
    const kv = new MemoryKV();
    const kvRunner = await scenario({ CHALLENGE_KV: kv }, clock, { d1: false, hiddenId: null, libraryCard });
    const kvValues = {};
    for (const [key, value] of [...kv.values.entries()].map(([k, v]) => [kvRunner.mask(k), v]).sort(([x], [y]) => x.localeCompare(y))) {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed.participants) && parsed.participants.length > 10) parsed.participants = `${parsed.participants.length} 人（省略）`;
      kvValues[key] = kvRunner.mask(parsed);
    }
    const unavailable = await handleChallengeApi(new Request(ORIGIN + '/api/challenge/rooms', { method: 'POST' }), {}, '/api/challenge/rooms');

    compareGolden('challenge-api', {
      note: 'tests/unit/challenge-api-golden.test.mjs が作る。手で直さない',
      d1: { steps: d1Runner.steps, tables: d1Tables },
      kv: { steps: kvRunner.steps, values: kvValues },
      noStorage: { status: unavailable.status, body: await unavailable.json() },
    });
  } finally {
    clock.restore();
    sqlite.close();
    unblock();
  }
});
