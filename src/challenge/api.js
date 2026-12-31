import { recordQuestionSelections } from '../questions/trends.js';
import { senderDigest } from '../security/sender-key.js';
import { recordOpsEvent, redactRoute } from '../ops/events.js';
import { enforceChallengeRateLimit, CHALLENGE_PLAY_LIMITS } from './rate-limit.js';
import { CHALLENGE_DAILY_ACTIONS, recordDailyAction } from '../analytics/daily-actions.js';
import { validShareAction, recordShareAction } from '../analytics/share-actions.js';
import { validShareFunnel, recordShareFunnel } from '../analytics/share-funnel.js';
import { validQuizLength } from './length.js';
import { cleanPlayerName, clipText } from './name.js';
import { MAX_QUIZ_QUESTIONS, AUTOMATIC_BOARD_POLICY } from './contract.js';
import { hiddenQuestionIds } from '../questions/hidden-public.js';
import { ENGLISH_LIBRARY_CARDS, LIBRARY_CATALOG } from '../generated/library-catalog.js';
import { insertChallengeRoomRow, readChallengeRoomRow, readCompletedCounts } from '../db/challenge-rooms.js';
import { completionBoardUpdate, enableChallengeParticipantAutoBoard, insertChallengeParticipantRow, readChallengeParticipantRow, saveChallengeParticipantAnswersRow, saveChallengeParticipantProgressRow, saveChallengeRankingRegistrationRow, removeChallengeRankingRegistrationRow, resetChallengeParticipantAttemptRow, countChallengeParticipants, readRankedChallengeParticipants, countRankedChallengeParticipants, readChallengeAnswerRows, readManagedChallengeParticipants } from '../db/challenge-participants.js';
import { readQuestionCatalogRowsForPlays } from '../db/question-catalog.js';
import { groupQuizzes, groupShared, joinGroup, leaveGroup } from './groups.js';
import { isUnsafeShareName } from './share-name.js';
import { recordChallengeQuestionPlays, readPopularChallengeQuestionRows } from '../db/challenge-question-stats.js';

// 2026-12-22（本人の指示「適切な上限に変えて」・500は担当が決めた数）：1つのクイズに参加できるのは500人まで（前は50人）。途中でやめた人も数える。
export const CHALLENGE_MAX_PARTICIPANTS = 500;
// D1 がないとき（手元の試し用サーバーなど）の KV は、全員を1つの記録に入れて毎回書き直すので、50人のまま。
export const CHALLENGE_KV_MAX_PARTICIPANTS = 50;
// 順位の画面に載せる行数と、作った人の画面に返す行数。参加の上限とは別に決める。
export const CHALLENGE_BOARD_ROWS = 100;
const CHALLENGE_MANAGED_ROWS = 500;
const participantLimit = (env) => (env.REMOTE_DB ? CHALLENGE_MAX_PARTICIPANTS : CHALLENGE_KV_MAX_PARTICIPANTS);
// Respondents see per-question choice counts only when this many people have finished,
// so a single person's answer cannot be read from the totals.
export const ANSWER_STATS_MINIMUM = 3;
export const CHALLENGE_ROOM_TTL_DAYS = 30;
export const CHALLENGE_QUESTION_COUNT = MAX_QUIZ_QUESTIONS; // 2026-12-04（Astra 見直し18）：画面と同じ src/challenge/contract.js から

const ROOM_TTL_MS = CHALLENGE_ROOM_TTL_DAYS * 24 * 60 * 60 * 1000;
const ROOM_CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const TOKEN_PATTERN = /^[a-f0-9]{48}$/i;
export { AUTOMATIC_BOARD_POLICY };

export async function handleChallengeApi(request, env, path) {
  if (request.method === 'OPTIONS') return jsonResponse({});
  if (!env.REMOTE_DB && !env.CHALLENGE_KV) {
    return jsonResponse({ error: 'service-unavailable' }, 503);
  }

  try {
    if (path === '/api/challenge/rooms' && request.method === 'POST') {
      await enforceChallengeRateLimit(env, request.headers.get('CF-Connecting-IP'));
      return await createRoom(request, env);
    }

    if (path === '/api/challenge/library' && request.method === 'GET') {
      return await getQuestionLibrary(env);
    }

    // 2026-12-24（改善案11）：作った人のトップに出す「新しく◯人が答えました」の数
    if (path === '/api/challenge/new-answers' && request.method === 'POST') {
      await enforceChallengeRateLimit(env, request.headers.get('CF-Connecting-IP'), 'new-answers', 120);
      return await getNewAnswers(request, env);
    }

    const roomMatch = path.match(/^\/api\/challenge\/rooms\/([A-Z2-9]{8})$/);
    if (roomMatch && request.method === 'GET') {
      return await getPublicRoom(env, roomMatch[1]);
    }

    const manageMatch = path.match(/^\/api\/challenge\/rooms\/([A-Z2-9]{8})\/manage$/);
    if (manageMatch && request.method === 'GET') {
      return await getManageRoom(request, env, manageMatch[1]);
    }

    const rankingMatch = path.match(/^\/api\/challenge\/rooms\/([A-Z2-9]{8})\/ranking$/);
    if (rankingMatch && request.method === 'GET') {
      return await getRanking(request, env, rankingMatch[1]);
    }
    if (rankingMatch && request.method === 'POST') {
      await enforceChallengeRateLimit(env, request.headers.get('CF-Connecting-IP'), 'ranking', CHALLENGE_PLAY_LIMITS.ranking);
      return await registerRankingScore(request, env, rankingMatch[1]);
    }
    if (rankingMatch && request.method === 'DELETE') {
      // 2026-12-05（F1 Gemini 8）：ボードから外す操作も、載せる操作と同じ回数の枠で数える
      await enforceChallengeRateLimit(env, request.headers.get('CF-Connecting-IP'), 'ranking', CHALLENGE_PLAY_LIMITS.ranking);
      return await unregisterRankingScore(request, env, rankingMatch[1]);
    }

    // 2026-12-24（改善案10）：この仲間のクイズに並べる・外す
    const groupMatch = path.match(/^\/api\/challenge\/rooms\/([A-Z2-9]{8})\/group$/);
    if (groupMatch && ['POST', 'DELETE'].includes(request.method)) {
      await enforceChallengeRateLimit(env, request.headers.get('CF-Connecting-IP'), 'ranking', CHALLENGE_PLAY_LIMITS.ranking);
      return await changeGroup(request, env, groupMatch[1]);
    }

    const retryMatch = path.match(/^\/api\/challenge\/rooms\/([A-Z2-9]{8})\/retry$/);
    if (retryMatch && request.method === 'POST') {
      await enforceChallengeRateLimit(env, request.headers.get('CF-Connecting-IP'), 'retry', CHALLENGE_PLAY_LIMITS.retry);
      return await retryChallenge(request, env, retryMatch[1]);
    }

    const joinMatch = path.match(/^\/api\/challenge\/rooms\/([A-Z2-9]{8})\/join$/);
    if (joinMatch && request.method === 'POST') {
      await enforceChallengeRateLimit(env, request.headers.get('CF-Connecting-IP'), 'join', CHALLENGE_PLAY_LIMITS.join);
      return await joinRoom(request, env, joinMatch[1]);
    }

    const answerMatch = path.match(/^\/api\/challenge\/rooms\/([A-Z2-9]{8})\/answer$/);
    if (answerMatch && request.method === 'POST') {
      await enforceChallengeRateLimit(env, request.headers.get('CF-Connecting-IP'), 'answer', CHALLENGE_PLAY_LIMITS.answer);
      return await submitAnswer(request, env, answerMatch[1]);
    }

    const submitMatch = path.match(/^\/api\/challenge\/rooms\/([A-Z2-9]{8})\/submit$/);
    if (submitMatch && request.method === 'POST') {
      await enforceChallengeRateLimit(env, request.headers.get('CF-Connecting-IP'), 'submit', CHALLENGE_PLAY_LIMITS.submit);
      return await submitAnswers(request, env, submitMatch[1]);
    }

    const actionMatch = path.match(/^\/api\/challenge\/rooms\/([A-Z2-9]{8})\/actions$/);
    if (actionMatch && request.method === 'POST') return await recordParticipantAction(request, env, actionMatch[1]);

    const shareActionMatch = path.match(/^\/api\/challenge\/rooms\/([A-Z2-9]{8})\/share-actions$/);
    if (shareActionMatch && request.method === 'POST') return await recordShareButtonAction(request, env, shareActionMatch[1]);

    // 2026-11-27 (Codex review 11/26 #2-13): anonymous daily counts for visitors from a shared link.
    if (path === '/api/challenge/funnel' && request.method === 'POST') {
      await enforceChallengeRateLimit(env, request.headers.get('CF-Connecting-IP'), 'funnel', 120);
      return await recordShareFunnelStep(request, env);
    }

    const resultMatch = path.match(/^\/api\/challenge\/rooms\/([A-Z2-9]{8})\/result$/);
    if (resultMatch && request.method === 'GET') {
      return await getResult(request, env, resultMatch[1]);
    }

    return jsonResponse({ error: 'not-found' }, 404);
  } catch (error) {
    const status = Number(error && error.status) || 500;
    if (status >= 500) {
      const traceId = crypto.randomUUID();
      await recordOpsEvent(env, {
        category: 'application', severity: 'critical', eventType: 'challenge-api-error',
        message: error?.message || 'challenge-api-error',
        // 2026-12-04（Astra 見直し05）：部屋の番号は記録しない（固定の経路名と事故番号だけ）
        metadata: { path: redactRoute(path), method: request.method, status, traceId },
      }).catch(() => {});
      return jsonResponse({ error: 'internal-error', traceId }, status);
    }
    const response = jsonResponse({ error: error?.message || 'challenge-api-error' }, status);
    if (error.retryAfter) response.headers.set('retry-after', String(error.retryAfter));
    return response;
  }
}

async function createRoom(request, env) {
  const body = await readJson(request);
  const creatorName = sanitizeName(body.creatorName, '出題者');
  const cards = sanitizeCards(body.cards);
  const answerKey = sanitizeAnswers(body.answers);
  if (!validQuizLength(cards.length) || answerKey.length !== cards.length) {
    throw apiError('ten-questions-required', 400);
  }
  // 2026-11-27（Codex 見直し 11/26 ①-9）：途中保存のあとに非公開になった共通のお題を、新しいクイズに入れない
  const hidden = await hiddenQuestionIds(env);
  // 2026-12-04（Astra 見直し03）：非公開の一覧が読めないときは作らずに、やり直してもらう（作成者の下書きは画面と端末に残る）
  if (hidden === null) throw apiError('question-check-unavailable', 503);
  if (hidden?.size && cards.some((card) => hidden.has(card.sourceId) || hidden.has(card.id))) {
    throw apiError('question-hidden', 409);
  }

  const now = Date.now();
  const room = {
    creatorName,
    cards,
    answerKey,
    manageToken: createToken(),
    createdAt: now,
    expiresAt: now + ROOM_TTL_MS,
  };

  // 2026-12-05（F1 Codex 14）：作成者の端末が発行の前に1回だけ作る値（createKey）があれば、部屋の番号と管理の鍵を
  // その値から決める（Worker の秘密の値を混ぜた HMAC）。返事だけが途切れて押し直しても、同じ内容なら同じ部屋を返し、
  // 管理できない部屋が2つ目として残ったり、お題の発行の数が二重に入ったりしない。内容が違うときは新しい番号で作る。
  const createKey = /^[A-Za-z0-9_-]{32,80}$/.test(String(body.createKey || '')) ? String(body.createKey) : '';
  if (createKey) {
    const retry = await retryableRoomIdentity(env, createKey);
    if (await insertRoom(env, retry.code, { ...room, manageToken: retry.manageToken })) {
      await recordQuestionSelections(env, cards, 'challenge', now).catch(() => false);
      return jsonResponse({ code: retry.code, manageToken: retry.manageToken, room: publicRoom(env, retry.code, room, 0, 0) }, 201);
    }
    const existing = await readRoom(env, retry.code);
    if (existing && await tokenMatches(retry.manageToken, existing.manageTokenHash || existing.manageToken)
      && existing.creatorName === creatorName
      && JSON.stringify(comparableCards(existing.cards)) === JSON.stringify(comparableCards(cards))
      && JSON.stringify(existing.answerKey) === JSON.stringify(answerKey)) {
      const counts = await participantCounts(env, retry.code, existing);
      return jsonResponse({ code: retry.code, manageToken: retry.manageToken, room: publicRoom(env, retry.code, existing, counts.total, counts.completed) }, 201);
    }
  }

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = createRoomCode();
    if (await insertRoom(env, code, room)) {
      await recordQuestionSelections(env, cards, 'challenge', now).catch(() => false);
      return jsonResponse({
        code,
        manageToken: room.manageToken,
        room: publicRoom(env, code, room, 0, 0),
      }, 201);
    }
  }
  throw apiError('room-code-exhausted', 503);
}

// 2026-12-22（見直し B3）：自作・編集したお題の番号（USR…）は押すたびに画面が作り直すので、押し直しが同じ内容かを見るときは
// 番号を比べない（比べると、返事だけが途切れたあとの押し直しで部屋が2つでき、1つ目は管理できないまま残っていた）。
function comparableCards(cards) {
  return cards.map((card) => (/^USR/.test(card.id || '') ? { ...card, id: 'USR' } : card));
}

async function getPublicRoom(env, code) {
  const record = await readRoom(env, code);
  if (!record) return jsonResponse({ error: 'room-not-found' }, 404);
  const counts = await participantCounts(env, code, record);
  return jsonResponse({ room: publicRoom(env, code, record, counts.total, counts.completed) });
}

async function getManageRoom(request, env, code) {
  const record = await readRoom(env, code);
  if (!record) return jsonResponse({ error: 'room-not-found' }, 404);
  const manageToken = headerToken(request, 'x-challenge-manage-token');
  if (!manageToken || !(await tokenMatches(manageToken, record.manageTokenHash || record.manageToken))) {
    return jsonResponse({ error: 'manage-forbidden' }, 403);
  }
  const counts = await participantCounts(env, code, record);
  const participants = await managedParticipants(env, code, record);
  const ranked = await rankedBoard(env, code, record);
  return jsonResponse({
    room: publicRoom(env, code, record, counts.total, counts.completed),
    participants,
    board: ranked.rows,
    ...ranked.more,
    ...(await groupShared(env, code) ? { groupShared: true } : {}),
  });
}

// 作った人（管理の鍵）が、もとのクイズに最後まで答えていたとき（参加の鍵）だけ、同じ仲間の一覧に並べる。外すのは管理の鍵だけでよい。
async function changeGroup(request, env, code) {
  const room = await readRoom(env, code);
  if (!room) return jsonResponse({ error: 'room-not-found' }, 404);
  const manageToken = headerToken(request, 'x-challenge-manage-token');
  if (!manageToken || !(await tokenMatches(manageToken, room.manageTokenHash || room.manageToken))) {
    return jsonResponse({ error: 'manage-forbidden' }, 403);
  }
  if (request.method === 'DELETE') {
    await leaveGroup(env, code);
    return jsonResponse({ groupShared: false, group: await groupQuizzes(env, code) });
  }
  const from = String((await readJson(request)).from || '');
  const source = /^[A-Z2-9]{8}$/.test(from) && from !== code ? await readRoom(env, from) : null;
  if (!source) return jsonResponse({ error: 'room-not-found' }, 404);
  const token = headerToken(request, 'x-challenge-participant-token');
  const participant = token ? await readParticipant(env, from, token, source) : null;
  if (!participant || (participant.completedAt == null && participant.boardBestScore == null)) {
    return jsonResponse({ error: 'participant-forbidden' }, 403);
  }
  if (isUnsafeShareName(room.creatorName)) return jsonResponse({ error: 'group-name' }, 400);
  await joinGroup(env, code, from);
  return jsonResponse({ groupShared: true, group: await groupQuizzes(env, code) });
}

// 管理の鍵が合うクイズ（5つまで）の、答え終えた人数だけを返す。鍵の合わないもの・期限の切れたものは黙って外す。
async function getNewAnswers(request, env) {
  const body = await readJson(request);
  const asked = new Map((Array.isArray(body.rooms) ? body.rooms : []).slice(0, 5)
    .filter((room) => /^[A-Z2-9]{8}$/.test(room?.code || '') && TOKEN_PATTERN.test(room?.token || ''))
    .map((room) => [room.code, room.token]));
  if (!asked.size) return jsonResponse({ rooms: [] });
  const rows = (await ensureD1(env))
    ? ((await readCompletedCounts(env.REMOTE_DB, [...asked.keys()], Date.now()))?.results || [])
    : (await Promise.all([...asked.keys()].map(async (code) => {
      const room = await readRoom(env, code);
      return room && { code, manage_token_hash: room.manageTokenHash || room.manageToken, completed: (await participantCounts(env, code, room)).completed };
    }))).filter(Boolean);
  const checked = await Promise.all(rows.map(async (row) => (await tokenMatches(asked.get(row.code), row.manage_token_hash)
    ? { code: row.code, completed: Number(row.completed) } : null)));
  return jsonResponse({ rooms: checked.filter(Boolean) });
}

async function getRanking(request, env, code) {
  const record = await readRoom(env, code);
  if (!record) return jsonResponse({ error: 'room-not-found' }, 404);
  const counts = await participantCounts(env, code, record);
  const token = headerToken(request, 'x-challenge-participant-token');
  const ranked = await rankedBoard(env, code, record, () => (token ? readParticipant(env, code, token, record) : null));
  return jsonResponse({
    room: {
      code,
      creatorName: record.creatorName,
      questionCount: record.cards.length,
      completedParticipants: counts.completed,
      maxParticipants: participantLimit(env),
      expiresAt: record.expiresAt,
    },
    participants: ranked.rows,
    ...ranked.more,
  });
}

async function getQuestionLibrary(env) {
  const questions = await popularQuestions(env);
  return jsonResponse({ questions });
}

async function joinRoom(request, env, code) {
  const room = await readRoom(env, code);
  if (!room) return jsonResponse({ error: 'room-not-found' }, 404);
  const body = await readJson(request);

  const existingToken = headerToken(request, 'x-challenge-participant-token');
  if (existingToken) {
    let participant = await readParticipant(env, code, existingToken, room);
    if (participant) {
      // Only an explicit start/resume after the notice can enroll an old draft.
      // Reads and already completed private attempts never change visibility.
      if (!participant.boardAuto && participant.completedAt == null
        && body.boardPolicy === AUTOMATIC_BOARD_POLICY) {
        if (await ensureD1(env)) {
          await enableChallengeParticipantAutoBoard(env.REMOTE_DB, code, participant.id);
          participant = await readParticipant(env, code, existingToken, room);
        } else {
          participant.boardAuto = true;
          room.participants = room.participants.map((p) => p.id === participant.id ? participant : p);
          await putKvRoom(env, code, room);
        }
      }
      return jsonResponse({
        participantToken: existingToken,
        participant: publicParticipant(participant),
      });
    }
  }

  const name = sanitizeName(body.name, '');
  if (!name) return jsonResponse({ error: 'name-required' }, 400);
  // 2026-12-22（見直し ③11）：参加の画面が部屋ごとに1回だけ作る値（joinKey）があれば、参加の鍵をその値から決める
  // （Worker の秘密の値を混ぜた HMAC）。返事だけが途切れて押し直しても、2人目を作らず同じ参加者として続きへ進む。
  const joinKey = /^[A-Za-z0-9_-]{32,80}$/.test(String(body.joinKey || '')) ? String(body.joinKey) : '';
  const participantToken = joinKey ? (await senderDigest(env, `challenge-join:${code}:${joinKey}`)).slice(0, 48) : createToken();
  if (joinKey) {
    const joined = await readParticipant(env, code, participantToken, room);
    if (joined) return jsonResponse({ participantToken, participant: publicParticipant(joined) }, 201);
  }
  const participant = {
    id: createToken().slice(0, 24),
    token: participantToken,
    name,
    answers: null,
    score: null,
    createdAt: Date.now(),
    completedAt: null,
    rankingConsentAt: null,
    boardAuto: body.boardPolicy === AUTOMATIC_BOARD_POLICY,
    boardBestScore: null,
    boardFirstAt: null,
    boardBestAt: null,
    boardComment: null,
  };
  let inserted;
  try {
    inserted = await insertParticipant(env, code, participant, room);
  } catch (error) {
    // 同じ押し直しが同時に届いたときは、先に入ったほうを返す（同じ部屋に同じ鍵は1つだけ・表の決まり）
    const joined = joinKey ? await readParticipant(env, code, participantToken, room) : null;
    if (!joined) throw error;
    return jsonResponse({ participantToken, participant: publicParticipant(joined) }, 201);
  }
  if (!inserted) return jsonResponse({ error: 'room-full', maxParticipants: participantLimit(env) }, 409);
  return jsonResponse({
    participantToken,
    participant: publicParticipant(participant),
  }, 201);
}

async function registerRankingScore(request, env, code) {
  const room = await readRoom(env, code);
  if (!room) return jsonResponse({ error: 'room-not-found' }, 404);
  const token = headerToken(request, 'x-challenge-participant-token');
  if (!token) return jsonResponse({ error: 'participant-forbidden' }, 403);
  const participant = await readParticipant(env, code, token, room);
  if (!participant) return jsonResponse({ error: 'participant-forbidden' }, 403);
  if (participant.completedAt == null || !Number.isInteger(participant.score)) {
    return jsonResponse({ error: 'answers-not-submitted' }, 409);
  }

  const registeredAt = participant.rankingConsentAt || Date.now();
  const saved = participant.rankingConsentAt != null
    || await saveRankingRegistration(env, code, token, registeredAt, room);
  if (!saved) return jsonResponse({ error: 'ranking-registration-failed' }, 409);
  return jsonResponse({
    participant: publicParticipant({ ...participant, rankingConsentAt: registeredAt }),
  });
}

async function unregisterRankingScore(request, env, code) {
  const room = await readRoom(env, code);
  if (!room) return jsonResponse({ error: 'room-not-found' }, 404);
  const token = headerToken(request, 'x-challenge-participant-token');
  if (!token) return jsonResponse({ error: 'participant-forbidden' }, 403);
  const participant = await readParticipant(env, code, token, room);
  if (!participant) return jsonResponse({ error: 'participant-forbidden' }, 403);
  if (participant.completedAt == null || !Number.isInteger(participant.score)) {
    return jsonResponse({ error: 'answers-not-submitted' }, 409);
  }

  if (participant.boardAuto) return jsonResponse({ error: 'board-automatic' }, 409);
  const saved = participant.rankingConsentAt == null
    || await removeRankingRegistration(env, code, token, room);
  if (!saved) return jsonResponse({ error: 'ranking-unregistration-failed' }, 409);
  return jsonResponse({
    participant: publicParticipant({ ...participant, rankingConsentAt: null, boardComment: null }),
  });
}

async function retryChallenge(request, env, code) {
  const room = await readRoom(env, code);
  if (!room) return jsonResponse({ error: 'room-not-found' }, 404);
  const token = headerToken(request, 'x-challenge-participant-token');
  if (!token) return jsonResponse({ error: 'participant-forbidden' }, 403);
  const participant = await readParticipant(env, code, token, room);
  if (!participant) return jsonResponse({ error: 'participant-forbidden' }, 403);
  if (participant.completedAt == null) {
    // 2026-12-31：再挑戦は始まったのに返事だけ途切れて、押し直したとき。まだ1問も答えていなければ、同じ成功の返事を返す
    if (!participant.answers?.length) return jsonResponse({ participant: publicParticipant(participant) });
    return jsonResponse({ error: 'answers-not-submitted' }, 409);
  }

  const body = await readJson(request);
  const enableAuto = body.boardPolicy === AUTOMATIC_BOARD_POLICY;
  const saved = await resetParticipantAttempt(env, code, token, room, enableAuto);
  if (!saved) return jsonResponse({ error: 'retry-failed' }, 409);
  return jsonResponse({
    participant: publicParticipant({
      ...participant,
      answers: null,
      score: null,
      completedAt: null,
      ...retryBoardFields(participant, enableAuto),
    }),
  });
}

async function submitAnswer(request, env, code) {
  const room = await readRoom(env, code);
  if (!room) return jsonResponse({ error: 'room-not-found' }, 404);
  const token = headerToken(request, 'x-challenge-participant-token');
  if (!token) return jsonResponse({ error: 'participant-forbidden' }, 403);
  const participant = await readParticipant(env, code, token, room);
  if (!participant) return jsonResponse({ error: 'participant-forbidden' }, 403);

  const body = await readJson(request);
  const questionIndex = strictIndex(body.questionIndex);
  const choice = strictIndex(body.choice);
  if (!Number.isInteger(questionIndex) || questionIndex < 0 || questionIndex >= room.cards.length) {
    return jsonResponse({ error: 'invalid-question-index' }, 400);
  }
  if (!Number.isInteger(choice) || choice < 0 || choice >= 5) {
    return jsonResponse({ error: 'invalid-answer' }, 400);
  }

  const previousAnswers = Array.isArray(participant.answers) ? participant.answers.slice() : [];
  if (questionIndex < previousAnswers.length) {
    if (previousAnswers[questionIndex] !== choice) {
      return jsonResponse({ error: 'answer-already-submitted' }, 409);
    }
    return jsonResponse(answerProgress(room, participant, questionIndex));
  }
  if (participant.completedAt != null) {
    return jsonResponse({ error: 'answers-already-submitted' }, 409);
  }
  if (questionIndex !== previousAnswers.length) {
    return jsonResponse({ error: 'answer-out-of-order' }, 409);
  }

  const answers = [...previousAnswers, choice];
  const score = answers.reduce((total, answer, index) => (
    total + (answer === room.answerKey[index] ? 1 : 0)
  ), 0);
  const completedAt = answers.length === room.cards.length ? Date.now() : null;
  const saved = await saveParticipantProgress(
    env,
    code,
    token,
    previousAnswers,
    answers,
    score,
    completedAt,
    room,
  );
  if (!saved) {
    const currentRoom = await readRoom(env, code);
    const current = currentRoom
      ? await readParticipant(env, code, token, currentRoom)
      : null;
    if (current && Array.isArray(current.answers) && current.answers[questionIndex] === choice) {
      return jsonResponse(answerProgress(room, current, questionIndex));
    }
    return jsonResponse({ error: 'answer-already-submitted' }, 409);
  }

  const updatedParticipant = { ...participant, answers, score, completedAt, ...completedBoardFields(participant, score, completedAt) };
  if (completedAt != null) {
    await recordQuestionPlays(env, room.cards, completedAt).catch(() => {});
  }
  return jsonResponse(answerProgress(room, updatedParticipant, questionIndex));
}

function answerProgress(room, participant, questionIndex) {
  const answers = Array.isArray(participant.answers) ? participant.answers : [];
  const completed = participant.completedAt != null && answers.length === room.cards.length;
  return {
    questionIndex,
    match: answers[questionIndex] === room.answerKey[questionIndex],
    completed,
    score: Number.isInteger(participant.score) ? participant.score : null,
    nextQuestionIndex: completed ? null : answers.length,
  };
}

async function submitAnswers(request, env, code) {
  const room = await readRoom(env, code);
  if (!room) return jsonResponse({ error: 'room-not-found' }, 404);
  const token = headerToken(request, 'x-challenge-participant-token');
  if (!token) return jsonResponse({ error: 'participant-forbidden' }, 403);
  const participant = await readParticipant(env, code, token, room);
  if (!participant) return jsonResponse({ error: 'participant-forbidden' }, 403);
  if (participant.completedAt != null) {
    return jsonResponse({ error: 'answers-already-submitted' }, 409);
  }
  if (Array.isArray(participant.answers) && participant.answers.length > 0) {
    return jsonResponse({ error: 'answers-already-started' }, 409);
  }

  const body = await readJson(request);
  const answers = sanitizeAnswers(body.answers);
  if (answers.length !== room.cards.length) {
    return jsonResponse({ error: 'ten-answers-required' }, 400);
  }
  const score = answers.reduce((total, answer, index) => (
    total + (answer === room.answerKey[index] ? 1 : 0)
  ), 0);
  const completedAt = Date.now();
  const saved = await saveParticipantAnswers(env, code, token, participant, answers, score, completedAt, room);
  if (!saved) return jsonResponse({ error: 'answers-already-submitted' }, 409);
  await recordQuestionPlays(env, room.cards, completedAt).catch(() => {});
  return jsonResponse({ score });
}

async function recordParticipantAction(request, env, code) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) throw apiError('origin-forbidden', 403);
  const room = await readRoom(env, code);
  if (!room) throw apiError('room-not-found', 404);
  const token = headerToken(request, 'x-challenge-participant-token');
  const participant = token ? await readParticipant(env, code, token, room) : null;
  if (!participant) throw apiError('participant-forbidden', 403);
  if (participant.completedAt == null) throw apiError('answers-not-submitted', 409);
  if (Number(request.headers.get('content-length')) > 128) throw apiError('invalid-action', 400);
  const reader = request.body?.getReader();
  let bytes = new Uint8Array();
  if (reader) {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (bytes.length + value.length > 128) {
        await reader.cancel();
        throw apiError('invalid-action', 400);
      }
      const next = new Uint8Array(bytes.length + value.length);
      next.set(bytes); next.set(value, bytes.length); bytes = next;
    }
  }
  const text = new TextDecoder().decode(bytes);
  if (text.length > 128) throw apiError('invalid-action', 400);
  let metric;
  try { metric = JSON.parse(text).metric; } catch { throw apiError('invalid-action', 400); }
  if (!CHALLENGE_DAILY_ACTIONS.includes(metric)) throw apiError('invalid-action', 400);
  await enforceChallengeRateLimit(env, token, 'actions', 12);
  return jsonResponse({ stored: await recordDailyAction(env, 'challenge', metric) });
}

// Share-button press counts. Result presses use the participant token, invite
// presses use the existing manage token. Only (day, surface, action, count) is stored.
async function recordShareButtonAction(request, env, code) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) throw apiError('origin-forbidden', 403);
  const text = await readSmallBody(request, 128);
  let surface;
  let action;
  try { ({ surface, action } = JSON.parse(text)); } catch { throw apiError('invalid-action', 400); }
  if (!validShareAction(surface, action)) throw apiError('invalid-action', 400);
  const room = await readRoom(env, code);
  if (!room) throw apiError('room-not-found', 404);
  let token;
  if (surface === 'result') {
    token = headerToken(request, 'x-challenge-participant-token');
    const participant = token ? await readParticipant(env, code, token, room) : null;
    if (!participant) throw apiError('participant-forbidden', 403);
    if (participant.completedAt == null) throw apiError('answers-not-submitted', 409);
  } else {
    token = headerToken(request, 'x-challenge-manage-token');
    if (!token || !(await tokenMatches(token, room.manageTokenHash || room.manageToken))) throw apiError('manage-forbidden', 403);
  }
  await enforceChallengeRateLimit(env, token, 'share-actions', 12);
  return jsonResponse({ stored: await recordShareAction(env, surface, action) });
}

async function readSmallBody(request, limit) {
  if (Number(request.headers.get('content-length')) > limit) throw apiError('invalid-action', 400);
  const reader = request.body?.getReader();
  let bytes = new Uint8Array();
  if (reader) {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (bytes.length + value.length > limit) {
        await reader.cancel();
        throw apiError('invalid-action', 400);
      }
      const next = new Uint8Array(bytes.length + value.length);
      next.set(bytes); next.set(value, bytes.length); bytes = next;
    }
  }
  return new TextDecoder().decode(bytes);
}

async function getResult(request, env, code) {
  const room = await readRoom(env, code);
  if (!room) return jsonResponse({ error: 'room-not-found' }, 404);
  const token = headerToken(request, 'x-challenge-participant-token');
  if (!token) return jsonResponse({ error: 'participant-forbidden' }, 403);
  const participant = await readParticipant(env, code, token, room);
  if (!participant) return jsonResponse({ error: 'participant-forbidden' }, 403);
  if (participant.completedAt == null
    || !Array.isArray(participant.answers)
    || participant.answers.length !== room.cards.length
    || !Number.isInteger(participant.score)) {
    return jsonResponse({ error: 'answers-not-submitted' }, 409);
  }

  const counts = await participantCounts(env, code, room);
  const ranked = await rankedBoard(env, code, room, () => participant);
  return jsonResponse({
    code,
    creatorName: room.creatorName,
    answerStats: await respondentAnswerStats(env, code, room, counts.completed),
    participant: publicParticipant(participant),
    score: participant.score,
    board: ranked.rows,
    ...ranked.more,
    completedParticipants: counts.completed,
    maxParticipants: participantLimit(env),
    answers: room.cards.map((card, index) => ({
      card,
      selected: participant.answers[index],
      correct: room.answerKey[index],
      match: participant.answers[index] === room.answerKey[index],
    })),
  });
}

// Aggregated choice counts for the result screen. Returns only totals per choice
// (never names, tokens or who chose what), and nothing below ANSWER_STATS_MINIMUM.
export function aggregateAnswerStats(cards, participants, minimum = ANSWER_STATS_MINIMUM) {
  const finished = (participant) => participant
    && participant.completedAt != null
    && Array.isArray(participant.answers)
    && participant.answers.length === cards.length;
  const completed = (participants || []).filter(finished);
  // 2026-12-05（F1 Gemini 1）：まとまりの顔ぶれは「初めて答え終えた順」で決める（再挑戦しても順番が変わらない）。
  // 前は答え終えた時刻（再挑戦で新しくなる）で並べていたので、1人が再挑戦すると後から来た人が先頭の3人に繰り上がり、
  // 前後の割合の差からその人の答えが分かってしまった。数える人の誰かが再挑戦の途中なら、終わるまで割合を出さない。
  const firstAt = (participant) => participant?.firstCompletedAt ?? participant?.completedAt ?? null;
  const members = (participants || []).filter((participant) => participant && firstAt(participant) != null);
  if (completed.length < minimum || members.length < minimum) return { minimum, completed: completed.length, questions: null };
  // 2026-11-27（Codex 見直し 11/26 ①-4）：1人終わるたびに数を更新すると、増える前と後の差から、その人が各問で何を
  // 選んだかが分かってしまう。終わった順に minimum 人ずつまとめて数え、まとまりが増えたときだけ更新する。
  const ordered = members.slice().sort((a, b) => Number(firstAt(a)) - Number(firstAt(b)));
  const counted = ordered.slice(0, Math.floor(ordered.length / minimum) * minimum);
  if (counted.some((participant) => !finished(participant))) return { minimum, completed: completed.length, questions: null };
  return {
    minimum,
    completed: completed.length,
    counted: counted.length,
    questions: cards.map((card, index) => {
      const choiceCount = Array.isArray(card?.choices) ? card.choices.length : 0;
      const counts = Array(choiceCount).fill(0);
      for (const participant of counted) {
        const raw = participant.answers[index];
        const selected = Number(raw && typeof raw === 'object' ? raw.selected : raw);
        if (Number.isInteger(selected) && selected >= 0 && selected < choiceCount) counts[selected] += 1;
      }
      const total = counts.reduce((sum, count) => sum + count, 0);
      // 2026-12-03 (Astra prev #1-4): in a small group where everyone picked the same choice, the share (100%) tells
      // each member what the others chose. Hide that question's breakdown until the counted group is larger.
      if (total < UNANIMOUS_HIDE_BELOW && counts.some((count) => count === total)) return { counts: null, total: 0, hidden: true };
      return { counts, total };
    }),
  };
}
const UNANIMOUS_HIDE_BELOW = 10;

async function respondentAnswerStats(env, code, room, completedCount) {
  if (completedCount < ANSWER_STATS_MINIMUM) return { minimum: ANSWER_STATS_MINIMUM, completed: completedCount, questions: null };
  try {
    return aggregateAnswerStats(room.cards, await answeredParticipants(env, code, room));
  } catch {
    return { minimum: ANSWER_STATS_MINIMUM, completed: completedCount, questions: null };
  }
}

function sanitizeCards(value) {
  if (!Array.isArray(value) || !validQuizLength(value.length)) return [];
  return Array.from(value).map((card) => {
    const choices = Array.isArray(card && card.choices)
      ? card.choices.slice(0, 5).map((choice) => clipText(String(choice || '').trim(), 40))
      : [];
    const title = clipText(String(card && card.title || '').replace(/\s+/g, ' ').trim(), 80);
    if (!title || choices.length !== 5 || choices.some((choice) => !choice)) {
      throw apiError('invalid-card', 400);
    }
    return {
      // 2026-12-05（F1 Codex 08）：お題の番号は sourceId と同じ80文字まで（英語の採用お題 CUSEN… は25文字で、24文字で切ると元のお題に数えられなかった）
      id: String(card && card.id || '').slice(0, 80),
      sourceId: /^[A-Za-z0-9_-]{2,80}$/.test(String(card && card.sourceId || ''))
        ? String(card.sourceId)
        : '',
      category: String(card && card.category || '').slice(0, 40),
      title,
      choices,
      ...(card?.custom === true ? { custom: true } : {}),
    };
  });
}

// 2026-12-04（Astra 見直し17）：null・空の文字・true などを Number で 0（最初の選択肢）にしない。
// 受け付けるのは整数と、数字だけの文字（昔の送り方）。それ以外は NaN にして、呼ぶ側で入力エラーにする。
function strictIndex(value) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && /^\d{1,3}$/.test(value)) return Number(value);
  return Number.NaN;
}

function sanitizeAnswers(value) {
  if (!Array.isArray(value) || !validQuizLength(value.length)) return [];
  const answers = value.slice(0, CHALLENGE_QUESTION_COUNT).map(strictIndex);
  return Array.from({ length: answers.length }, (_, index) => answers[index])
    .every((answer) => Number.isInteger(answer) && answer >= 0 && answer <= 4)
    ? answers
    : [];
}

function sanitizeName(value, fallback) {
  // 2026-12-22（見直し ③9・③10）：絵文字の途中で切らない。見えない文字だけの名前は、名前なしとして扱う
  return cleanPlayerName(value) || fallback;
}

function publicRoom(env, code, room, total, completed) {
  return {
    code,
    creatorName: room.creatorName,
    cards: room.cards,
    participantCount: total,
    completedParticipants: completed,
    maxParticipants: participantLimit(env),
    full: total >= participantLimit(env),
    expiresAt: room.expiresAt,
  };
}

function publicParticipant(participant) {
  const submitted = participant.completedAt != null;
  return {
    name: participant.name,
    submitted,
    answerCount: Array.isArray(participant.answers) ? participant.answers.length : 0,
    score: submitted && Number.isInteger(participant.score) ? participant.score : null,
    rankingParticipating: participant.rankingConsentAt != null,
    boardAutomatic: Boolean(participant.boardAuto),
    boardBestScore: participant.rankingConsentAt != null ? (participant.boardBestScore ?? participant.score) : null,
  };
}

async function ensureD1(env) {
  return Boolean(env.REMOTE_DB);
}

async function insertRoom(env, code, room) {
  if (await ensureD1(env)) {
    const result = await insertChallengeRoomRow(
      env.REMOTE_DB,
      code,
      room.creatorName,
      JSON.stringify(room.cards),
      JSON.stringify(room.answerKey),
      await hashToken(room.manageToken),
      room.createdAt,
      room.expiresAt,
    );
    // D1 meta.changes includes anonymous counter trigger writes. The unique
    // room/token predicate still limits the source operation to one row.
    return Number(result?.meta?.changes || 0) > 0;
  }
  const key = `challenge:${code}`;
  if (await env.CHALLENGE_KV.get(key)) return false;
  await env.CHALLENGE_KV.put(key, JSON.stringify({ ...room, participants: [] }), {
    expirationTtl: CHALLENGE_ROOM_TTL_DAYS * 24 * 60 * 60,
  });
  return true;
}

async function readRoom(env, code) {
  const now = Date.now();
  if (await ensureD1(env)) {
    const row = await readChallengeRoomRow(env.REMOTE_DB, code);
    if (!row || Number(row.expires_at) <= now) return null;
    return {
      creatorName: row.creator_name,
      cards: JSON.parse(row.cards_json),
      answerKey: JSON.parse(row.answer_key_json),
      manageTokenHash: row.manage_token_hash,
      createdAt: Number(row.created_at),
      expiresAt: Number(row.expires_at),
    };
  }
  const room = await env.CHALLENGE_KV.get(`challenge:${code}`, { type: 'json' });
  return room && Number(room.expiresAt) > now ? room : null;
}

async function insertParticipant(env, code, participant, room) {
  if (await ensureD1(env)) {
    const result = await insertChallengeParticipantRow(
      env.REMOTE_DB,
      code,
      participant.id,
      await hashToken(participant.token),
      participant.name,
      participant.createdAt,
      participant.rankingConsentAt,
      participant.boardAuto ? 1 : 0,
      CHALLENGE_MAX_PARTICIPANTS,
    );
    // D1 meta.changes includes anonymous counter trigger writes. The unique
    // room/token predicate still limits the source operation to one row.
    return Number(result?.meta?.changes || 0) > 0;
  }
  const next = { ...room, participants: Array.isArray(room.participants) ? room.participants.slice() : [] };
  if (next.participants.length >= CHALLENGE_KV_MAX_PARTICIPANTS) return false;
  next.participants.push(participant);
  await putKvRoom(env, code, next);
  return true;
}

async function readParticipant(env, code, token, room) {
  if (!TOKEN_PATTERN.test(token)) return null;
  if (await ensureD1(env)) {
    const row = await readChallengeParticipantRow(env.REMOTE_DB, code, await hashToken(token));
    if (!row) return null;
    return {
      id: row.participant_id,
      name: row.name,
      answers: row.answers_json ? JSON.parse(row.answers_json) : null,
      score: row.score == null ? null : Number(row.score),
      createdAt: Number(row.created_at),
      completedAt: row.completed_at == null ? null : Number(row.completed_at),
      rankingConsentAt: row.ranking_consent_at == null ? null : Number(row.ranking_consent_at),
      boardAuto: Boolean(row.board_auto),
      boardBestScore: row.board_best_score == null ? null : Number(row.board_best_score),
      boardFirstAt: row.board_first_at == null ? null : Number(row.board_first_at),
      boardBestAt: row.board_best_at == null ? null : Number(row.board_best_at),
    };
  }
  return (room.participants || []).find((participant) => participant.token === token) || null;
}


// 2026-12-05（F1 Gemini 1）：初めて答え終えた時刻（再挑戦しても変えない）
function firstCompletionField(participant, completedAt) {
  return completedAt == null ? {} : { firstCompletedAt: participant.firstCompletedAt ?? completedAt };
}

function completedBoardFields(participant, score, completedAt) {
  if (!participant.boardAuto || completedAt == null) return {};
  const improved = participant.boardBestScore == null || score > participant.boardBestScore;
  return { rankingConsentAt: participant.rankingConsentAt ?? completedAt,
    boardBestScore: Math.max(participant.boardBestScore ?? 0, score),
    boardFirstAt: participant.boardFirstAt ?? completedAt,
    boardBestAt: improved ? completedAt : participant.boardBestAt };
}
function retryBoardFields(participant, enableAuto) {
  const boardAuto = Boolean(participant.boardAuto || enableAuto);
  if (!boardAuto) return { boardAuto: false, rankingConsentAt: null };
  // Snapshot only a result which was already public; never publish legacy private scores.
  const fields = participant.rankingConsentAt != null
    ? { boardBestScore: Math.max(participant.boardBestScore ?? 0, participant.score ?? 0),
      boardFirstAt: participant.boardFirstAt ?? participant.rankingConsentAt,
      boardBestAt: participant.boardBestAt ?? participant.completedAt }
    : {};
  return { boardAuto, rankingConsentAt: participant.rankingConsentAt, ...fields };
}

async function saveParticipantAnswers(env, code, token, participant, answers, score, completedAt, room) {
  const board = completionBoardUpdate(score, completedAt);
  if (await ensureD1(env)) {
    const result = await saveChallengeParticipantAnswersRow(env.REMOTE_DB, board, JSON.stringify(answers), score, completedAt, code, await hashToken(token));
    // D1 meta.changes includes anonymous counter trigger writes. The unique
    // room/token predicate still limits the source operation to one row.
    return Number(result?.meta?.changes || 0) > 0;
  }
  const next = { ...room, participants: (room.participants || []).map((item) => (
    item.token === token ? { ...item, answers, score, completedAt, ...completedBoardFields(item, score, completedAt), ...firstCompletionField(item, completedAt) } : item
  )) };
  await putKvRoom(env, code, next);
  return true;
}

async function saveParticipantProgress(
  env,
  code,
  token,
  previousAnswers,
  answers,
  score,
  completedAt,
  room,
) {
  const board = completionBoardUpdate(score, completedAt);
  if (await ensureD1(env)) {
    const previousJson = previousAnswers.length > 0 ? JSON.stringify(previousAnswers) : null;
    const result = await saveChallengeParticipantProgressRow(
      env.REMOTE_DB,
      board,
      JSON.stringify(answers),
      score,
      completedAt,
      code,
      await hashToken(token),
      previousJson,
    );
    // D1 meta.changes includes anonymous counter trigger writes. The unique
    // room/token predicate still limits the source operation to one row.
    return Number(result?.meta?.changes || 0) > 0;
  }

  const participants = Array.isArray(room.participants) ? room.participants : [];
  const index = participants.findIndex((item) => item.token === token);
  if (index < 0) return false;
  const current = participants[index];
  const currentAnswers = Array.isArray(current.answers) ? current.answers : [];
  if (current.completedAt != null || JSON.stringify(currentAnswers) !== JSON.stringify(previousAnswers)) {
    return false;
  }
  const nextParticipants = participants.slice();
  nextParticipants[index] = { ...current, answers, score, completedAt, ...completedBoardFields(current, score, completedAt), ...firstCompletionField(current, completedAt) };
  await putKvRoom(env, code, { ...room, participants: nextParticipants });
  return true;
}

async function saveRankingRegistration(env, code, token, registeredAt, room) {
  if (await ensureD1(env)) {
    const result = await saveChallengeRankingRegistrationRow(env.REMOTE_DB, registeredAt, code, await hashToken(token));
    // D1 meta.changes includes anonymous counter trigger writes. The unique
    // room/token predicate still limits the source operation to one row.
    return Number(result?.meta?.changes || 0) > 0;
  }

  const participants = Array.isArray(room.participants) ? room.participants : [];
  const index = participants.findIndex((item) => item.token === token && item.completedAt != null);
  if (index < 0) return false;
  const nextParticipants = participants.slice();
  nextParticipants[index] = {
    ...participants[index],
    rankingConsentAt: registeredAt,
    boardComment: null,
  };
  await putKvRoom(env, code, { ...room, participants: nextParticipants });
  return true;
}

async function removeRankingRegistration(env, code, token, room) {
  if (await ensureD1(env)) {
    const result = await removeChallengeRankingRegistrationRow(env.REMOTE_DB, code, await hashToken(token));
    // D1 meta.changes includes anonymous counter trigger writes. The unique
    // room/token predicate still limits the source operation to one row.
    return Number(result?.meta?.changes || 0) > 0;
  }

  const participants = Array.isArray(room.participants) ? room.participants : [];
  const index = participants.findIndex((item) => item.token === token && item.completedAt != null);
  if (index < 0) return false;
  const nextParticipants = participants.slice();
  nextParticipants[index] = {
    ...participants[index],
    rankingConsentAt: null,
    boardComment: null,
  };
  await putKvRoom(env, code, { ...room, participants: nextParticipants });
  return true;
}

async function resetParticipantAttempt(env, code, token, room, enableAuto = false) {
  if (await ensureD1(env)) {
    const result = await resetChallengeParticipantAttemptRow(env.REMOTE_DB, enableAuto ? 1 : 0, code, await hashToken(token));
    // D1 meta.changes includes anonymous counter trigger writes. The unique
    // room/token predicate still limits the source operation to one row.
    return Number(result?.meta?.changes || 0) > 0;
  }

  const participants = Array.isArray(room.participants) ? room.participants : [];
  const index = participants.findIndex((item) => item.token === token && item.completedAt != null);
  if (index < 0) return false;
  const nextParticipants = participants.slice();
  nextParticipants[index] = {
    ...participants[index],
    answers: null,
    score: null,
    completedAt: null,
    ...retryBoardFields(participants[index], enableAuto),
    boardComment: null,
  };
  await putKvRoom(env, code, { ...room, participants: nextParticipants });
  return true;
}

async function participantCounts(env, code, room) {
  if (await ensureD1(env)) {
    const row = await countChallengeParticipants(env.REMOTE_DB, code);
    return { total: Number(row?.total || 0), completed: Number(row?.completed || 0) };
  }
  const participants = room.participants || [];
  return {
    total: participants.length,
      completed: participants.filter((participant) => participant.completedAt != null || participant.boardBestScore != null).length,
  };
}

// 2026-12-22：順位は上位 CHALLENGE_BOARD_ROWS 人まで返す。それより多い部屋では、載っている全体の人数（boardTotal）と、
// 見ている人が載せた行より下にいるときの順位と点（boardSelf）を足す。収まる部屋では前と同じ形のまま（足す項目なし・追加の読み出しもなし）。
async function rankedBoard(env, code, room, readSelf = () => null) {
  // 理解度ボードと一緒に、同じ仲間が作ったクイズの一覧も返す（あるときだけ）
  const [board, group] = await Promise.all([rankedRows(env, code, room, readSelf), groupQuizzes(env, code)]);
  return group.length ? { ...board, more: { ...board.more, group } } : board;
}

async function rankedRows(env, code, room, readSelf) {
  const ranked = await rankedParticipants(env, code, room);
  const rows = ranked.slice(0, CHALLENGE_BOARD_ROWS);
  if (ranked.length <= CHALLENGE_BOARD_ROWS || !(await ensureD1(env))) return { rows, more: {} };
  const self = await readSelf();
  const score = self?.boardBestScore ?? self?.score;
  const listed = self?.rankingConsentAt != null && Number.isInteger(score);
  const row = await countRankedChallengeParticipants(env.REMOTE_DB, code,
    listed ? score : 0, listed ? self.boardFirstAt ?? self.rankingConsentAt : 0, listed ? self.id : '');
  const rank = Number(row?.ahead || 0) + 1;
  return { rows, more: {
    boardTotal: Number(row?.total || 0),
    ...(listed && rank > CHALLENGE_BOARD_ROWS ? { boardSelf: { rank, name: self.name, score } } : {}),
  } };
}

// 答えの割合に使う人（一度でも答え終えた人）。
async function answeredParticipants(env, code, room) {
  if (!(await ensureD1(env))) return managedParticipants(env, code, room);
  const result = await readChallengeAnswerRows(env.REMOTE_DB, code);
  return (result?.results || []).map((row) => ({
    answers: row.answers_json ? JSON.parse(row.answers_json) : null,
    completedAt: row.completed_at == null ? null : Number(row.completed_at),
    firstCompletedAt: row.first_completed_at == null ? null : Number(row.first_completed_at),
  }));
}

async function rankedParticipants(env, code, room) {
  if (await ensureD1(env)) {
    const result = await readRankedChallengeParticipants(env.REMOTE_DB, code, CHALLENGE_BOARD_ROWS + 1);
    return (result?.results || []).map((row) => ({
      name: row.name,
      score: Number(row.score),
    }));
  }
  return (room.participants || [])
    .filter((participant) => participant.rankingConsentAt != null && Number.isInteger(participant.boardBestScore ?? participant.score))
    .sort((left, right) => Number(right.boardBestScore ?? right.score) - Number(left.boardBestScore ?? left.score)
      || Number(left.boardFirstAt ?? left.rankingConsentAt) - Number(right.boardFirstAt ?? right.rankingConsentAt)
      || String(left.id).localeCompare(String(right.id)))
    .map((participant) => ({
      name: participant.name,
      score: Number(participant.boardBestScore ?? participant.score),
    }));
}

async function managedParticipants(env, code, room) {
  let participants;
  if (await ensureD1(env)) {
    const result = await readManagedChallengeParticipants(env.REMOTE_DB, code, CHALLENGE_MANAGED_ROWS);
    participants = (result?.results || []).map((row) => ({
      id: row.participant_id,
      name: row.name,
      answers: row.answers_json ? JSON.parse(row.answers_json) : null,
      score: row.score == null ? null : Number(row.score),
      createdAt: Number(row.created_at),
      completedAt: row.completed_at == null ? null : Number(row.completed_at),
      firstCompletedAt: row.first_completed_at == null ? null : Number(row.first_completed_at),
      rankingConsentAt: row.ranking_consent_at == null ? null : Number(row.ranking_consent_at),
      boardAuto: Boolean(row.board_auto),
      boardBestScore: row.board_best_score == null ? null : Number(row.board_best_score),
      boardFirstAt: row.board_first_at == null ? null : Number(row.board_first_at),
      boardBestAt: row.board_best_at == null ? null : Number(row.board_best_at),
    }));
  } else {
    participants = (room.participants || [])
      .slice()
      .sort((left, right) => {
        if (left.completedAt == null && right.completedAt != null) return 1;
        if (left.completedAt != null && right.completedAt == null) return -1;
        return Number(right.score || 0) - Number(left.score || 0)
          || Number(left.completedAt || left.createdAt) - Number(right.completedAt || right.createdAt);
      });
  }
  return participants.map((participant) => ({
    id: participant.id,
    name: participant.name,
    submitted: participant.completedAt != null,
    answerCount: Array.isArray(participant.answers) ? participant.answers.length : 0,
    score: participant.completedAt != null && Number.isInteger(participant.score)
      ? participant.score
      : null,
    rankingParticipating: participant.rankingConsentAt != null,
    completedAt: participant.completedAt,
    firstCompletedAt: participant.firstCompletedAt ?? null,
    answers: Array.isArray(participant.answers)
      ? room.cards.map((card, index) => ({
        cardId: card.id,
        selected: participant.answers[index],
        correct: room.answerKey[index],
        match: participant.answers[index] === room.answerKey[index],
      }))
      : [],
  }));
}

const builtInLibraryCards = new Map([
  ...LIBRARY_CATALOG.flatMap(({ name, questions }) => questions.map((card) => ({ ...card, category: name }))),
  ...ENGLISH_LIBRARY_CARDS,
].map((card) => [card.id, card]));

function approvedLibraryCard(row) {
  if (!row) return null;
  if (!row.status) return builtInLibraryCards.get(row.question_id);
  if (row.status !== 'approved') return null;
  return {
    id: row.question_id, title: row.catalog_title, category: row.catalog_category,
    choices: JSON.parse(row.catalog_choices),
  };
}

async function recordQuestionPlays(env, cards, playedAt) {
  const d1 = await ensureD1(env);
  // 2026-12-05（F1 Codex 08）：前の版で24文字に切られて保存された英語の採用お題（CUSEN…）は、残っている元の番号で引く。
  // 本文と選択肢が公開中のお題と同じときだけ数える（下の照合はそのまま）。
  cards = cards.map((card) => (String(card.id || '').length === 24 && /^CUSEN/.test(card.id || '') && String(card.sourceId || '').startsWith(card.id)
    ? { ...card, id: card.sourceId } : card));
  const ids = cards.map((card) => card.id);
  const catalog = new Map();
  if (d1) {
    const { results } = await readQuestionCatalogRowsForPlays(env.REMOTE_DB, ids);
    for (const row of results) catalog.set(row.question_id, row);
  }
  // Verify both the ID and the text. A room can contain an edited copy using a catalog ID.
  cards = cards.flatMap((card) => {
    const approved = catalog.has(card.id) ? approvedLibraryCard(catalog.get(card.id)) : builtInLibraryCards.get(card.id);
    return approved && card.custom !== true && card.title === approved.title
      && JSON.stringify(card.choices) === JSON.stringify(approved.choices) ? [approved] : [];
  });
  if (!cards.length) return;
  if (d1) {
    await recordChallengeQuestionPlays(env.REMOTE_DB, cards, playedAt);
    return;
  }
  const key = 'challenge:question-stats';
  const current = await env.CHALLENGE_KV.get(key, { type: 'json' }) || {};
  for (const card of cards) {
    const previous = current[card.id] || {};
    current[card.id] = {
      id: card.id,
      title: card.title,
      category: card.category,
      choices: card.choices,
      playCount: Number(previous.playCount || 0) + 1,
      lastPlayedAt: playedAt,
    };
  }
  await env.CHALLENGE_KV.put(key, JSON.stringify(current));
}

async function popularQuestions(env) {
  if (await ensureD1(env)) {
    const result = await readPopularChallengeQuestionRows(env.REMOTE_DB, JSON.stringify([...builtInLibraryCards.keys()]));
    // Old statistics may contain private snapshots. Only return text from the public catalog.
    return (result?.results || []).map((row) => ({
      ...approvedLibraryCard(row),
      playCount: Number(row.play_count),
      lastPlayedAt: Number(row.last_played_at),
    }));
  }
  const current = await env.CHALLENGE_KV.get('challenge:question-stats', { type: 'json' }) || {};
  return Object.entries(current)
    .filter(([id]) => builtInLibraryCards.has(id))
    .map(([id, stats]) => ({
      ...builtInLibraryCards.get(id),
      playCount: Number(stats.playCount),
      lastPlayedAt: Number(stats.lastPlayedAt),
    }))
    .sort((left, right) => Number(right.playCount) - Number(left.playCount)
      || Number(right.lastPlayedAt) - Number(left.lastPlayedAt))
    .slice(0, 50);
}

async function putKvRoom(env, code, room) {
  await env.CHALLENGE_KV.put(`challenge:${code}`, JSON.stringify(room), {
    expirationTtl: CHALLENGE_ROOM_TTL_DAYS * 24 * 60 * 60,
  });
}

async function retryableRoomIdentity(env, createKey) {
  const codeDigest = await senderDigest(env, `challenge-room-create:${createKey}`);
  const tokenDigest = await senderDigest(env, `challenge-room-manage:${createKey}`);
  const code = Array.from({ length: 8 }, (_, index) => ROOM_CODE_CHARS[parseInt(codeDigest.slice(index * 2, index * 2 + 2), 16) % ROOM_CODE_CHARS.length]).join('');
  return { code, manageToken: tokenDigest.slice(0, 48) };
}

function createRoomCode() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => ROOM_CODE_CHARS[byte % ROOM_CODE_CHARS.length]).join('');
}

function createToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function hashToken(token) {
  if (!TOKEN_PATTERN.test(String(token || ''))) return '';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function tokenMatches(rawToken, storedTokenOrHash) {
  if (!TOKEN_PATTERN.test(rawToken)) return false;
  if (TOKEN_PATTERN.test(storedTokenOrHash)) return rawToken === storedTokenOrHash;
  return (await hashToken(rawToken)) === storedTokenOrHash;
}

function headerToken(request, name) {
  const value = String(request.headers.get(name) || '').trim();
  return TOKEN_PATTERN.test(value) ? value : '';
}

async function readJson(request) {
  // 2026-12-22（見直し B6）：中身が null・数字・文字・並びの送信は、中身なしとして扱う（500 と「重大」の記録にしない）
  try {
    const body = await request.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  } catch (error) {
    return {};
  }
}

function apiError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=UTF-8',
      'cache-control': 'no-store',
    },
  });
}

// 2026-11-27 (Codex review 11/26 #2-13): {step, channel, locale} only; anything else is rejected.
async function recordShareFunnelStep(request, env) {
  // 2026-12-05（F1 Gemini 8）：同じ系統の記録の API とそろえて、ほかのサイトからの送信を断り、本文は上限まで少しずつ読む
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) throw apiError('origin-forbidden', 403);
  const text = await readSmallBody(request, 160);
  let body;
  try { body = JSON.parse(text); } catch { throw apiError('invalid-action', 400); }
  if (!body || !validShareFunnel(body.step, body.channel, body.locale)) throw apiError('invalid-action', 400);
  return jsonResponse({ stored: await recordShareFunnel(env, body.step, body.channel, body.locale) });
}
