import { recordQuestionSelections } from '../questions/trends.js';
import { recordOpsEvent } from '../ops/events.js';
import { enforceChallengeRateLimit, CHALLENGE_PLAY_LIMITS } from './rate-limit.js';
import { CHALLENGE_DAILY_ACTIONS, recordDailyAction } from '../analytics/daily-actions.js';
import { validShareAction, recordShareAction } from '../analytics/share-actions.js';
import { validShareFunnel, recordShareFunnel } from '../analytics/share-funnel.js';
import { validQuizLength } from './length.js';
import { hiddenQuestionIds } from '../questions/hidden-public.js';
import { ENGLISH_LIBRARY_CARDS, LIBRARY_CATALOG } from '../generated/library-catalog.js';

export const CHALLENGE_MAX_PARTICIPANTS = 50;
// Respondents see per-question choice counts only when this many people have finished,
// so a single person's answer cannot be read from the totals.
export const ANSWER_STATS_MINIMUM = 3;
export const CHALLENGE_ROOM_TTL_DAYS = 30;
export const CHALLENGE_QUESTION_COUNT = 10;

const ROOM_TTL_MS = CHALLENGE_ROOM_TTL_DAYS * 24 * 60 * 60 * 1000;
const ROOM_CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const TOKEN_PATTERN = /^[a-f0-9]{48}$/i;
export const AUTOMATIC_BOARD_POLICY = 'auto-best-v1';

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
      return await getRanking(env, rankingMatch[1]);
    }
    if (rankingMatch && request.method === 'POST') {
      await enforceChallengeRateLimit(env, request.headers.get('CF-Connecting-IP'), 'ranking', CHALLENGE_PLAY_LIMITS.ranking);
      return await registerRankingScore(request, env, rankingMatch[1]);
    }
    if (rankingMatch && request.method === 'DELETE') {
      return await unregisterRankingScore(request, env, rankingMatch[1]);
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
        metadata: { path, method: request.method, status, traceId },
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

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = createRoomCode();
    if (await insertRoom(env, code, room)) {
      await recordQuestionSelections(env, cards, 'challenge', now).catch(() => false);
      return jsonResponse({
        code,
        manageToken: room.manageToken,
        room: publicRoom(code, room, 0, 0),
      }, 201);
    }
  }
  throw apiError('room-code-exhausted', 503);
}

async function getPublicRoom(env, code) {
  const record = await readRoom(env, code);
  if (!record) return jsonResponse({ error: 'room-not-found' }, 404);
  const counts = await participantCounts(env, code, record);
  return jsonResponse({ room: publicRoom(code, record, counts.total, counts.completed) });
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
  return jsonResponse({
    room: publicRoom(code, record, counts.total, counts.completed),
    participants,
    board: await rankedParticipants(env, code, record),
  });
}

async function getRanking(env, code) {
  const record = await readRoom(env, code);
  if (!record) return jsonResponse({ error: 'room-not-found' }, 404);
  const counts = await participantCounts(env, code, record);
  const participants = await rankedParticipants(env, code, record);
  return jsonResponse({
    room: {
      code,
      creatorName: record.creatorName,
      questionCount: record.cards.length,
      completedParticipants: counts.completed,
      maxParticipants: CHALLENGE_MAX_PARTICIPANTS,
      expiresAt: record.expiresAt,
    },
    participants,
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
          await env.REMOTE_DB.prepare(`UPDATE challenge_participants SET board_auto = 1
            WHERE room_code = ? AND participant_id = ? AND completed_at IS NULL`)
            .bind(code, participant.id).run();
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
  const participantToken = createToken();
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
  const inserted = await insertParticipant(env, code, participant, room);
  if (!inserted) return jsonResponse({ error: 'room-full', maxParticipants: CHALLENGE_MAX_PARTICIPANTS }, 409);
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
  const questionIndex = Number(body.questionIndex);
  const choice = Number(body.choice);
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
  return jsonResponse({
    code,
    creatorName: room.creatorName,
    answerStats: await respondentAnswerStats(env, code, room, counts.completed),
    participant: publicParticipant(participant),
    score: participant.score,
    board: await rankedParticipants(env, code, room),
    completedParticipants: counts.completed,
    maxParticipants: CHALLENGE_MAX_PARTICIPANTS,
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
  const completed = (participants || []).filter((participant) => participant
    && participant.completedAt != null
    && Array.isArray(participant.answers)
    && participant.answers.length === cards.length);
  if (completed.length < minimum) return { minimum, completed: completed.length, questions: null };
  // 2026-11-27（Codex 見直し 11/26 ①-4）：1人終わるたびに数を更新すると、増える前と後の差から、その人が各問で何を
  // 選んだかが分かってしまう。終わった順に minimum 人ずつまとめて数え、まとまりが増えたときだけ更新する。
  const ordered = completed.slice().sort((a, b) => Number(a.completedAt) - Number(b.completedAt));
  const counted = ordered.slice(0, Math.floor(ordered.length / minimum) * minimum);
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
    return aggregateAnswerStats(room.cards, await managedParticipants(env, code, room));
  } catch {
    return { minimum: ANSWER_STATS_MINIMUM, completed: completedCount, questions: null };
  }
}

function sanitizeCards(value) {
  if (!Array.isArray(value) || !validQuizLength(value.length)) return [];
  return Array.from(value).map((card) => {
    const choices = Array.isArray(card && card.choices)
      ? card.choices.slice(0, 5).map((choice) => String(choice || '').trim().slice(0, 40))
      : [];
    const title = String(card && card.title || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!title || choices.length !== 5 || choices.some((choice) => !choice)) {
      throw apiError('invalid-card', 400);
    }
    return {
      id: String(card && card.id || '').slice(0, 24),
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

function sanitizeAnswers(value) {
  if (!Array.isArray(value) || !validQuizLength(value.length)) return [];
  const answers = value.slice(0, CHALLENGE_QUESTION_COUNT).map(Number);
  return Array.from({ length: answers.length }, (_, index) => answers[index])
    .every((answer) => Number.isInteger(answer) && answer >= 0 && answer <= 4)
    ? answers
    : [];
}

function sanitizeName(value, fallback) {
  const text = String(value || '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
  return text || fallback;
}

function publicRoom(code, room, total, completed) {
  return {
    code,
    creatorName: room.creatorName,
    cards: room.cards,
    participantCount: total,
    completedParticipants: completed,
    maxParticipants: CHALLENGE_MAX_PARTICIPANTS,
    full: total >= CHALLENGE_MAX_PARTICIPANTS,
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
    const result = await env.REMOTE_DB.prepare(`
      INSERT OR IGNORE INTO challenge_rooms
        (code, creator_name, cards_json, answer_key_json, manage_token_hash, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(
      code,
      room.creatorName,
      JSON.stringify(room.cards),
      JSON.stringify(room.answerKey),
      await hashToken(room.manageToken),
      room.createdAt,
      room.expiresAt,
    ).run();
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
    const row = await env.REMOTE_DB.prepare(`
      SELECT creator_name, cards_json, answer_key_json, manage_token_hash, created_at, expires_at
      FROM challenge_rooms WHERE code = ?
    `).bind(code).first();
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
    const result = await env.REMOTE_DB.prepare(`
      INSERT INTO challenge_participants
        (room_code, participant_id, participant_token_hash, name, created_at, ranking_consent_at, board_auto)
      SELECT ?, ?, ?, ?, ?, ?, ?
      WHERE (
        SELECT COUNT(*) FROM challenge_participants WHERE room_code = ?
      ) < ?
    `).bind(
      code,
      participant.id,
      await hashToken(participant.token),
      participant.name,
      participant.createdAt,
      participant.rankingConsentAt,
      participant.boardAuto ? 1 : 0,
      code,
      CHALLENGE_MAX_PARTICIPANTS,
    ).run();
    // D1 meta.changes includes anonymous counter trigger writes. The unique
    // room/token predicate still limits the source operation to one row.
    return Number(result?.meta?.changes || 0) > 0;
  }
  const next = { ...room, participants: Array.isArray(room.participants) ? room.participants.slice() : [] };
  if (next.participants.length >= CHALLENGE_MAX_PARTICIPANTS) return false;
  next.participants.push(participant);
  await putKvRoom(env, code, next);
  return true;
}

async function readParticipant(env, code, token, room) {
  if (!TOKEN_PATTERN.test(token)) return null;
  if (await ensureD1(env)) {
    const row = await env.REMOTE_DB.prepare(`
      SELECT participant_id, name, answers_json, score, created_at, completed_at, ranking_consent_at, board_auto, board_best_score, board_first_at, board_best_at
      FROM challenge_participants
      WHERE room_code = ? AND participant_token_hash = ?
    `).bind(code, await hashToken(token)).first();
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
function completionBoardUpdate(score, at) {
  if (at == null) return { sql: '', bindings: [] };
  return { sql: `, board_best_score = CASE WHEN board_auto = 1 THEN MAX(COALESCE(board_best_score, 0), ?) ELSE board_best_score END,
    board_best_at = CASE WHEN board_auto = 1 AND (board_best_score IS NULL OR ? > board_best_score) THEN ? ELSE board_best_at END,
    board_first_at = CASE WHEN board_auto = 1 THEN COALESCE(board_first_at, ?) ELSE board_first_at END,
    ranking_consent_at = CASE WHEN board_auto = 1 THEN COALESCE(ranking_consent_at, ?) ELSE ranking_consent_at END`,
    bindings: [score, score, at, at, at] };
}

async function saveParticipantAnswers(env, code, token, participant, answers, score, completedAt, room) {
  const board = completionBoardUpdate(score, completedAt);
  if (await ensureD1(env)) {
    const result = await env.REMOTE_DB.prepare(`
      UPDATE challenge_participants
      SET answers_json = ?, score = ?, completed_at = ? ${board.sql}
      WHERE room_code = ? AND participant_token_hash = ?
        AND completed_at IS NULL AND answers_json IS NULL
    `).bind(JSON.stringify(answers), score, completedAt, ...board.bindings, code, await hashToken(token)).run();
    // D1 meta.changes includes anonymous counter trigger writes. The unique
    // room/token predicate still limits the source operation to one row.
    return Number(result?.meta?.changes || 0) > 0;
  }
  const next = { ...room, participants: (room.participants || []).map((item) => (
    item.token === token ? { ...item, answers, score, completedAt, ...completedBoardFields(item, score, completedAt) } : item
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
    const result = await env.REMOTE_DB.prepare(`
      UPDATE challenge_participants
      SET answers_json = ?, score = ?, completed_at = ? ${board.sql}
      WHERE room_code = ? AND participant_token_hash = ? AND completed_at IS NULL
        AND ((answers_json IS NULL AND ? IS NULL) OR answers_json = ?)
    `).bind(
      JSON.stringify(answers),
      score,
      completedAt,
      ...board.bindings,
      code,
      await hashToken(token),
      previousJson,
      previousJson,
    ).run();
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
  nextParticipants[index] = { ...current, answers, score, completedAt, ...completedBoardFields(current, score, completedAt) };
  await putKvRoom(env, code, { ...room, participants: nextParticipants });
  return true;
}

async function saveRankingRegistration(env, code, token, registeredAt, room) {
  if (await ensureD1(env)) {
    const result = await env.REMOTE_DB.prepare(`
      UPDATE challenge_participants
      SET ranking_consent_at = COALESCE(ranking_consent_at, ?), board_comment = NULL
      WHERE room_code = ? AND participant_token_hash = ? AND completed_at IS NOT NULL
    `).bind(registeredAt, code, await hashToken(token)).run();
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
    const result = await env.REMOTE_DB.prepare(`
      UPDATE challenge_participants
      SET ranking_consent_at = NULL, board_comment = NULL
      WHERE room_code = ? AND participant_token_hash = ? AND completed_at IS NOT NULL
    `).bind(code, await hashToken(token)).run();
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
    const result = await env.REMOTE_DB.prepare(`
      UPDATE challenge_participants
      SET answers_json = NULL, score = NULL, completed_at = NULL,
        board_auto = CASE WHEN board_auto = 1 OR ? = 1 THEN 1 ELSE 0 END,
        board_best_score = CASE WHEN (board_auto = 1 OR ? = 1) AND ranking_consent_at IS NOT NULL THEN MAX(COALESCE(board_best_score, 0), COALESCE(score, 0)) ELSE board_best_score END,
        board_first_at = CASE WHEN (board_auto = 1 OR ? = 1) AND ranking_consent_at IS NOT NULL THEN COALESCE(board_first_at, ranking_consent_at) ELSE board_first_at END,
        board_best_at = CASE WHEN (board_auto = 1 OR ? = 1) AND ranking_consent_at IS NOT NULL THEN COALESCE(board_best_at, completed_at) ELSE board_best_at END,
        ranking_consent_at = CASE WHEN board_auto = 1 OR ? = 1 THEN ranking_consent_at ELSE NULL END, board_comment = NULL
      WHERE room_code = ? AND participant_token_hash = ? AND completed_at IS NOT NULL
    `).bind(...Array(5).fill(enableAuto ? 1 : 0), code, await hashToken(token)).run();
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
    const row = await env.REMOTE_DB.prepare(`
      SELECT COUNT(*) AS total,
        SUM(CASE WHEN completed_at IS NOT NULL OR board_best_score IS NOT NULL THEN 1 ELSE 0 END) AS completed
      FROM challenge_participants WHERE room_code = ?
    `).bind(code).first();
    return { total: Number(row?.total || 0), completed: Number(row?.completed || 0) };
  }
  const participants = room.participants || [];
  return {
    total: participants.length,
      completed: participants.filter((participant) => participant.completedAt != null || participant.boardBestScore != null).length,
  };
}

async function rankedParticipants(env, code, room) {
  if (await ensureD1(env)) {
    const result = await env.REMOTE_DB.prepare(`
      SELECT name, COALESCE(board_best_score, score) AS score
      FROM challenge_participants
      WHERE room_code = ? AND ranking_consent_at IS NOT NULL AND COALESCE(board_best_score, score) IS NOT NULL
      ORDER BY COALESCE(board_best_score, score) DESC, COALESCE(board_first_at, ranking_consent_at) ASC, participant_id ASC
      LIMIT ?
    `).bind(code, CHALLENGE_MAX_PARTICIPANTS).all();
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
    const result = await env.REMOTE_DB.prepare(`
      SELECT participant_id, name, answers_json, score, created_at, completed_at, ranking_consent_at, board_auto, board_best_score, board_first_at, board_best_at
      FROM challenge_participants
      WHERE room_code = ?
      ORDER BY completed_at IS NULL, score DESC, completed_at ASC, created_at ASC
      LIMIT ?
    `).bind(code, CHALLENGE_MAX_PARTICIPANTS).all();
    participants = (result?.results || []).map((row) => ({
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
  const ids = cards.map((card) => card.id);
  const catalog = new Map();
  if (d1) {
    const { results } = await env.REMOTE_DB.prepare(`
      SELECT question_id, status, title AS catalog_title, category AS catalog_category, choices_json AS catalog_choices
      FROM question_catalog WHERE question_id IN (${ids.map(() => '?').join(', ')})
    `).bind(...ids).all();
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
    const statements = cards.map((card) => env.REMOTE_DB.prepare(`
      INSERT INTO challenge_question_stats
        (question_id, title, category, choices_json, play_count, last_played_at)
      VALUES (?, ?, ?, ?, 1, ?)
      ON CONFLICT(question_id) DO UPDATE SET
        title = excluded.title,
        category = excluded.category,
        choices_json = excluded.choices_json,
        play_count = challenge_question_stats.play_count + 1,
        last_played_at = excluded.last_played_at
    `).bind(card.id, card.title, card.category, JSON.stringify(card.choices), playedAt));
    await env.REMOTE_DB.batch(statements);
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
    const result = await env.REMOTE_DB.prepare(`
      SELECT s.question_id, s.play_count, s.last_played_at,
        c.status, c.title AS catalog_title, c.category AS catalog_category, c.choices_json AS catalog_choices
      FROM challenge_question_stats AS s
      LEFT JOIN question_catalog AS c ON c.question_id = s.question_id
      WHERE c.status = 'approved' OR (c.question_id IS NULL AND s.question_id IN (SELECT value FROM json_each(?)))
      ORDER BY play_count DESC, last_played_at DESC
      LIMIT 50
    `).bind(JSON.stringify([...builtInLibraryCards.keys()])).all();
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
  try {
    return await request.json();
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
  const text = await request.text();
  if (text.length > 160) throw apiError('invalid-action', 400);
  let body;
  try { body = JSON.parse(text); } catch { throw apiError('invalid-action', 400); }
  if (!body || !validShareFunnel(body.step, body.channel, body.locale)) throw apiError('invalid-action', 400);
  return jsonResponse({ stored: await recordShareFunnel(env, body.step, body.channel, body.locale) });
}
