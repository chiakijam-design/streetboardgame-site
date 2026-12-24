import test from 'node:test';
import {clipText} from '../../src/challenge/name.js';
import assert from 'node:assert/strict';
import { themeForCards } from '../../src/challenge/theme-packs.js';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {LOCALE_DETAILS,TARGET_LOCALES} from '../../src/i18n/locales.js';
import {challengeCopy} from '../../src/i18n/challenge-copy.js';
import {buildChallengeInviteText} from '../../src/platform/share.js';
import { challengeGameSources } from '../helpers/challenge-game-source.mjs';
const source=readFileSync(new URL('../../src/platform/inviteShare.js',import.meta.url),'utf8');
const body=source.slice(source.indexOf('export function challengeInvitePayload'),source.indexOf('export async function createChallengeInviteCanvas')).replace('export ','');
const context={URL,clipText,LOCALE_DETAILS,challengeCopy,buildChallengeInviteText,themeForCards};vm.createContext(context);vm.runInContext(body,context);
test('all locale invitation captions keep the actual count and preserve public URL/name without private data',()=>{
  for(const locale of TARGET_LOCALES)for(const count of [1,2,9,10]){
    const room={code:'ABCD10EF',creatorName:'Name10',cards:Array(count).fill({}),manageToken:'PRIVATE_MANAGE_TOKEN',answerKey:['PRIVATE_ANSWER']};
    const payload=context.challengeInvitePayload({origin:'https://example.test',locale,room});
    assert.equal(payload.url,`https://example.test${LOCALE_DETAILS[locale].prefix}/challenge?room=ABCD10EF`);
    assert.ok(payload.text.includes('Name10'));
    assert.doesNotMatch(JSON.stringify(payload),/PRIVATE_MANAGE_TOKEN|PRIVATE_ANSWER|#manage=/);
    // 2026-11-22（Gemini 見直し14）：短いクイズも初めて送る招待の文。問題数を入れ、役割交代の文は使わない
    if(count<10){assert.ok(payload.text.includes(String(count)));assert.doesNotMatch(payload.text,/10 questions|10問/);assert.ok(!payload.text.includes(challengeCopy(locale,'swap')));assert.ok(payload.text.includes('ABCD10EF'));}
  }
});

test('real invitation image preparation passes short and legacy counts to caption and canvas',async()=>{
  // 2026-12-04（W2 の3本目）：prepareInvitationImage は src/challenge-game/actions/share.js の最後の関数になった（次の joinRoom は別のファイル）。
  // その関数があるファイルの中で、前と同じく次の joinRoom の前まで（なければファイルの終わりまで）を切り出す。
  const ui=challengeGameSources().map(([,text])=>text).find((text)=>text.includes('async function prepareInvitationImage'));
  const end=ui.indexOf('async function joinRoom');
  const fn=ui.slice(ui.indexOf('async function prepareInvitationImage'),end<0?undefined:end);
  for(const count of [1,2,9,10]){
    let canvasCount,caption;
    const c={state:{mode:'manage',room:{code:'ABCD10EF',creatorName:'Local10',cards:Array(count).fill({})}},
      invitationKey:()=>String(count),document:{fonts:{ready:Promise.resolve()}},
      location:{origin:'https://example.test'},currentLocale:'en',translateText:x=>x,
      RESULT_GIRL_IMAGE_SRC:'/local.webp',loadResultImage:async()=>({}),
      challengeInvitePayload:args=>{const payload=context.challengeInvitePayload(args);caption=payload.text;return payload;},
      createChallengeInviteCanvas:async args=>{canvasCount=args.questionCount;return {toDataURL:()=> 'data:image/png;base64,LOCAL'};},render(){}};
    vm.createContext(c);vm.runInContext(fn,c);await c.prepareInvitationImage();
    assert.equal(c.invitationImage.error,false);assert.equal(c.invitationImage.busy,false);
    assert.equal(canvasCount,count);if(count<10)assert.ok(caption.includes(count===1?'1 question':`all ${count} answers`));
  }
});
