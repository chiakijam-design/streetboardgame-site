import test from 'node:test';
import { cleanPlayerName } from '../../src/challenge/name.js';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { handleChallengeApi } from '../../src/challenge/api.js';
import { answeredQuestionCount, completedCreatorQuiz, validQuizLength } from '../../src/challenge/length.js';
import { challengeCopy } from '../../src/i18n/challenge-copy.js';
import { nextQuizCopy } from '../../src/i18n/next-quiz-copy.js';
import { challengeCompletionCopy } from '../../src/i18n/challenge-completion-copy.js';
import { boardCopy } from '../../src/i18n/challenge-board-copy.js';
import { tagShareUrl } from '../../src/platform/resultShare.js';
import { submissionEligibleCards, publicQuizCards } from '../../src/questions/personal-library.js';
import { withSeasonalCards } from '../../src/challenge/seasonal-packs.js';
import { pickChallengeCards } from '../../src/challenge/data.js';
import { challengeGameSources } from '../helpers/challenge-game-source.mjs';

// Execute the real client flow functions against the real API and a fresh KV.
// DOM layout / browser rendering remain separate E2E checks; no bundler or network here.
// 2026-12-04（W2）：関数は入口と分けたファイルのどれかにある。名前の関数があるファイルの中で、前と同じように切り出す。
const sources=challengeGameSources().map(([,text])=>text);
function clientFunction(name) {
  const source=sources.find((text)=>new RegExp(`(?:async )?function ${name}\\(`).test(text))??'';
  const start=source.search(new RegExp(`(?:async )?function ${name}\\(`));
  assert.ok(start>=0,name);
  const tail=source.slice(start),next=tail.slice(1).search(/\n(?:async )?function /);
  return next<0?tail:tail.slice(0,next+1);
}
const code=['answerQuestion','createChallengeRoom','startRoleSwap','beginRoleSwap','deleteCreatorDraft','toCreatorDraftCard',
  'finishConfirmationView','creatorDraft','draftHasWork','earlierDrafts','keepEarlierDraft','takeEarlierDraft','resumeEarlierDraft','deleteEarlierDraft','moveAddress','pageOf','resumeCreate','rankingView','understandingBoard','boardLaterView','boardLaterItems','saveBoardLater','forgetBoardLater','numberedCopy','manageUrl','replaceManageUrl','replaceUnavailableDraftCards','newCreateKey'].map(clientFunction).join('\n');
const cards=Array.from({length:10},(_,i)=>({id:`T${i}`,sourceId:`T${i}`,title:`Topic ${i}`,choices:['A','B','C','D','E']}));
function harness() {
  const values=new Map(),kv={async get(key,options={}){const v=values.get(key);return v?options.type==='json'?JSON.parse(v):v:null;},async put(key,v){values.set(key,String(v));}};
  const saved=new Map();let requests=0;
  const context={pendingRoleSwap:null,QUESTION_COUNT:10,BOARD_LATER_KEY:'board-later',BOARD_LATER_KEEP_MS:30*864e5,BOARD_LATER_MAX:10,writeStorage:(key,v)=>{saved.set(key,structuredClone(v));return true;},CREATOR_DRAFT_KEY:'draft',MANAGE_STATE_KEY:'wataChallengeManage',state:{mode:'creator-edit',cards:structuredClone(cards),answers:[],questionIndex:0,creatorName:'Local creator',finishCount:0,loading:false,questionSubmissionConsent:false},
    allCards:structuredClone(cards),questionCatalogReady:true,pickChallengeCards,hiddenQuestionIdSet:()=>new Set(),currentLocale:'ja',languagePrefix:'',validQuizLength,answeredQuestionCount,completedCreatorQuiz,cleanPlayerName,challengeCopy,nextQuizCopy,challengeCompletionCopy,boardCopy,
    structuredClone,crypto:globalThis.crypto,Uint8Array,Date,Number,Array,JSON,Map,Set,console,window:{},tagShareUrl,submissionEligibleCards,publicQuizCards,
    escapeHtml:x=>String(x).replaceAll('<','&lt;'),translateText:x=>x,shell:(...args)=>args,
    captureCreatorConsent(){},trackGamePlay(){},trackDailyResultAction(){},trackNextQuiz(){},sendShareFunnel(){},rememberShareArrival(){},
    changedQuestionCandidates:()=>[],withSeasonalCards,saveManageRoom(){},keepGroupSource(){},rememberSeenAnswers(){},groupListView:()=>"",removeStorage:key=>saved.delete(key),
    readStorage:key=>saved.get(key),saveCreatorDraft:v=>saved.set('draft',structuredClone(v)),
    shownPage:'',location:{origin:'https://local.test'},URL,URLSearchParams,
    history:{state:null,url:'',pushed:[],pushState(next,_,url){this.pushed.push(url);this.replaceState(next,_,url);},replaceState(next,_,url){this.state=next;this.url=url;}},setState:patch=>Object.assign(context.state,patch),
    challengeUrl:code=>`https://local.test/challenge?room=${code}`,
    async fetch(path,options){requests++;return handleChallengeApi(new Request('https://local.test'+path,options),{CHALLENGE_KV:kv},path);},
  };
  vm.createContext(context);vm.runInContext(code,context);
  return {context,saved,requests:()=>requests};
}
for(const count of [1,2,3,9,10]) test(`real creator flow publishes ${count} answered questions, with no unanswered cards`,async()=>{
  const h=harness(),c=h.context;
  for(let i=0;i<count;i++)await c.answerQuestion(0);
  if(count<10){
    assert.equal(c.state.mode,'creator-edit');assert.equal(h.requests(),0);
    c.state.finishCount=count;
    assert.equal(c.finishConfirmationView()[1],`この${count}問でクイズを完成`);
    assert.match(c.finishConfirmationView()[3],new RegExp(`この${count}問でクイズを完成`));
    assert.doesNotMatch(c.finishConfirmationView()[3],new RegExp(`${count}/10`));
    // Two simultaneous publish actions must create exactly one room.
    await Promise.all([c.createChallengeRoom(c.state.answers.slice(0,count)),c.createChallengeRoom(c.state.answers.slice(0,count))]);
  }
  assert.equal(h.requests(),1);assert.equal(c.state.mode,'manage');
  assert.ok(!c.history.url.includes(c.state.manageToken));
  assert.equal(c.history.state.wataChallengeManage.token,c.state.manageToken);
  assert.equal(c.state.room.cards.length,count);assert.equal(c.state.cards.length,count);
  assert.equal(c.state.room.answerKey,undefined);assert.equal(c.state.finishCount,0);
});
for(const count of [1,2,9,10])test(`role swap / saved resume retains exactly ${count} questions and no original answers`,async()=>{
  const h=harness(),c=h.context;
  c.state.result={participant:{name:'Local player'},answers:cards.slice(0,count).map(card=>({card,correct:4,selected:2}))};
  c.startRoleSwap();assert.equal(c.state.cards.length,count);assert.equal(c.state.answers.length,0);
  assert.equal(c.state.creatorName,'Local player');assert.equal(h.requests(),0);
  c.state.mode='create';c.resumeCreate();assert.equal(c.state.mode,'creator-edit');
  assert.equal(c.state.cards.length,count);assert.equal(c.state.questionIndex,0);
  for(let index=0;index<count;index++) await c.answerQuestion(0);
  assert.equal(c.state.mode,'manage');assert.equal(c.state.room.cards.length,count);
});
// 2026-11-26 (Codex review 11/26 #1-1): an unfinished creator draft is not overwritten by a role swap
test('role swap with an unfinished draft shows the resume / delete choice; delete continues the swap',()=>{
  const h=harness(),c=h.context;
  const old={creatorName:'Old maker',cards:structuredClone(cards),answers:[{cardId:'T0',selected:1}],questionIndex:1,questionSubmissionConsent:true};h.saved.set('draft',structuredClone(old));
  c.state.result={participant:{name:'Local player'},answers:cards.slice(0,3).map(card=>({card,correct:4,selected:2}))};
  c.startRoleSwap();assert.equal(c.state.mode,'create');assert.equal(h.saved.get('draft').creatorName,'Old maker','old draft kept');
  c.deleteCreatorDraft();assert.equal(c.state.mode,'creator-edit');assert.equal(c.state.cards.length,3);assert.equal(h.saved.get('draft').creatorName,'Local player');
  // 2026-12-22（見直し G1）：結果から離れるときに履歴を1つだけ足す（「戻る」で結果に戻れる・二重に足さない）
  assert.deepEqual(c.history.pushed,['/challenge']);assert.equal(c.history.url,'/challenge?role=swap');
  h.saved.set('draft',structuredClone(old));c.state.result={participant:{name:'P2'},answers:cards.slice(0,2).map(card=>({card,correct:4,selected:2}))};
  c.startRoleSwap();c.resumeCreate();assert.equal(c.state.creatorName,'Old maker','resume keeps the old quiz');assert.equal(c.pendingRoleSwap,null);
});
test('zero answers cannot publish; a failed request retains the complete draft for retry',async()=>{
  const h=harness(),c=h.context;await c.createChallengeRoom([]);assert.equal(h.requests(),0);
  await c.answerQuestion(0);c.state.finishCount=1;
  const originalFetch=c.fetch;c.fetch=async()=>{throw new Error('offline-test');};
  await c.createChallengeRoom([0]);assert.equal(c.state.loading,false);assert.equal(c.state.mode,'creator-edit');
  assert.equal(c.state.cards.length,10);assert.equal(c.state.answers.length,1);
  c.fetch=originalFetch;await c.createChallengeRoom([0]);assert.equal(c.state.room.cards.length,1);
});

test('empty board asks for the first friend; an opt-out result is not described as zero answers',()=>{
  const c=harness().context;c.state.room={code:'ABCD23EF',questionCount:2,completedParticipants:0,maxParticipants:50};c.state.ranking=[];
  assert.match(c.rankingView()[3],/board-first-friend-prompt/);
  c.state.room.completedParticipants=1;assert.doesNotMatch(c.rankingView()[3],/board-first-friend-prompt/);
});
// 2026-12-03 (Astra #2-5): a board is kept on this device only after the button, for 30 days, and can be removed again.
test('see this board later: saved by choice, listed until it expires, removable',()=>{
  const c=harness().context;c.state.room={code:'ABCD23EF',questionCount:2,completedParticipants:0,maxParticipants:50,creatorName:'Mina'};c.state.ranking=[];
  assert.match(c.rankingView()[3],/save-board-later/);assert.equal(c.boardLaterItems().length,0);
  c.saveBoardLater('ABCD23EF');assert.equal(c.boardLaterItems().length,1);assert.equal(c.boardLaterItems()[0].creatorName,'Mina');
  assert.match(c.rankingView()[3],/forget-board-later/);
  c.saveBoardLater('bad');assert.equal(c.boardLaterItems().length,1);
  const old=c.readStorage('board-later');old[0].savedAt=Date.now()-31*864e5;assert.equal(c.boardLaterItems().length,0);old[0].savedAt=Date.now();
  c.forgetBoardLater('ABCD23EF');assert.equal(c.boardLaterItems().length,0);assert.match(c.rankingView()[3],/save-board-later/);
});
