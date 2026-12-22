// 2026-12-22（見直し B1）：音の準備が返事をしなくても、答えたあと次の問題へ進む。
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createQuizFeedbackSoundPlayer } from '../../src/platform/quizFeedbackSound.js';

class StuckAudioContext {
  constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; }
  resume() { return new Promise(() => {}); }
  createOscillator() { throw new Error('準備ができていないのに音を作った'); }
  createGain() { throw new Error('準備ができていないのに音を作った'); }
}

function answering(completed) {
  const source = readFileSync(new URL('../../src/challenge-game/actions/participant.js', import.meta.url), 'utf8');
  const start = source.indexOf('async function answerParticipantQuestion');
  const code = source.slice(start, source.indexOf('async function syncParticipantProgress'));
  const context = {
    state: { mode: 'participant-answer', roomCode: 'ABCD23EF', participantToken: 'a'.repeat(48), questionIndex: 0, answers: [], cards: [{}, {}, {}], answerPending: false },
    quizFeedbackSoundPlayer: createQuizFeedbackSoundPlayer({ AudioContextRef: StuckAudioContext }),
    fetch: async () => ({ ok: true, json: async () => ({ match: true, completed, nextQuestionIndex: completed ? null : 1 }) }),
    setState: (patch) => Object.assign(context.state, patch),
    loadResult: async () => { context.state.mode = 'result'; },
    trackGamePlay() {}, saveParticipantDraft() {}, removeStorage() {}, participantDraftKey: (code) => code,
    syncParticipantProgress: async () => false,
  };
  vm.createContext(context);
  vm.runInContext(code, context);
  return context;
}
const within = (promise, ms) => Promise.race([promise.then(() => true), new Promise((resolve) => { setTimeout(() => resolve(false), ms); })]);

test('音の準備が終わらなくても、答えたら次の問題へ進み、ボタンが押せる', async () => {
  const context = answering(false);
  assert.equal(await within(context.answerParticipantQuestion(1), 200), true, '音を待って止まっている');
  assert.equal(context.state.questionIndex, 1);
  assert.equal(context.state.answerPending, false);
});

test('最後の答えでも、音を待たずに結果へ進む', async () => {
  const context = answering(true);
  assert.equal(await within(context.answerParticipantQuestion(1), 200), true);
  assert.equal(context.state.mode, 'result');
});

test('音の準備が返事をしないときは短い時間であきらめ、あとからまとめて鳴らさない', async () => {
  const player = createQuizFeedbackSoundPlayer({ AudioContextRef: StuckAudioContext });
  assert.equal(await within(player.play(true).then((played) => { assert.equal(played, false); }), 800), true);
});
