// 1人で遊べる「みんなの答え当て」の画面（/guide/daily-quiz）。お題はページの中の一覧（data-daily）から読む。
// 選んだ答えは、この端末の中だけに置く（サーバーへは送らない）。日本時間の0時に3問が入れかわる。
import { japanDay, pickDaily } from './pick.js';

const KEY = 'watachan-daily-quiz:v1';
const root = document.getElementById('daily-quiz');
const questions = [...document.querySelectorAll('#daily-quiz-data li')].map((item) => {
  try { return { id: item.dataset.qid, ...JSON.parse(item.dataset.daily) }; } catch { return null; }
}).filter(Boolean);

const escape = (value) => String(value).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
// 段の最後に1〜2文字だけの行を作らない：最後の4文字をつなぐ
const glue = (text) => text.replace(/(\S)(\S)(\S)(\S)$/, '$1\u2060$2\u2060$3\u2060$4');
const percent = (question, choice) => question.top.find(([name]) => name === choice)?.[1];

let day = japanDay();
let today = [];
let picked = [];
let open = 0;

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved?.day !== day || !Array.isArray(saved.picks)) return [];
    // お題が入れかわっていたら、はじめから
    return saved.picks.slice(0, today.length).every((pick, index) => pick?.id === today[index].id && today[index].choices.includes(pick.choice))
      ? saved.picks.slice(0, today.length).map(({ choice }) => choice) : [];
  } catch { return []; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ day, picks: picked.map((choice, index) => ({ id: today[index].id, choice })) })); } catch { /* 保存できなくても遊べる */ }
}

const isRight = (question, choice) => question.top[0][0] === choice;

function answerView(question, choice) {
  const right = isRight(question, choice);
  const rows = question.choices.slice().sort((a, b) => (percent(question, b) ?? -1) - (percent(question, a) ?? -1)).map((name) => {
    const share = percent(question, name);
    return `<li class="${name === choice ? 'is-picked' : ''}"><span class="daily-name">${escape(name)}${name === choice ? '<em>あなたの予想</em>' : ''}</span>${share === undefined ? '<span class="daily-share daily-share--none">少なめ</span>' : `<span class="daily-share"><i style="width:${share}%"></i></span><b>${share}%</b>`}</li>`;
  }).join('');
  return `<p class="daily-judge ${right ? 'is-right' : ''}"><strong>${right ? '正解！' : 'はずれ'}</strong> <span>1位は「${escape(question.top[0][0])}」${question.top[0][1]}%</span></p><ol class="daily-rows">${rows}</ol>`;
}

function summaryView() {
  const score = picked.filter((choice, index) => isRight(today[index], choice)).length;
  const words = ['みんなの答えは、意外とばらばら。', 'ひとつ的中。あしたも3問あります。', 'あと1つで全問正解でした。', '全問正解。みんなの気持ちが読めています。'];
  const yesterday = pickDaily(questions, day - 1);
  return `<h2 class="daily-title" tabindex="-1">今日は${today.length}問中${score}問</h2><p>${glue(words[Math.round(score / today.length * 3)])}</p>
    ${today.map((question, index) => `<section class="daily-done"><h3>${escape(question.title)}</h3>${answerView(question, picked[index])}</section>`).join('')}
    <section class="daily-next"><h2>じゃあ、あなたの答えは？</h2><p>${glue('みんなの答えは当てられても、あなたの答えを当てられる友だちは何人いるでしょう。自分の答えを選んで、友だちに送ってみてください。')}</p><p class="guide-cta"><a href="/challenge?question=${encodeURIComponent(today[0].id)}">「${escape(today[0].title)}」から作る ▶</a></p></section>
    <section><h2>きのうの3問の1位</h2><ul>${yesterday.map((question) => `<li><strong>${escape(question.title)}</strong><br>「${escape(question.top[0][0])}」${question.top[0][1]}%</li>`).join('')}</ul><p>${glue('次の3問は、日本時間の午前0時に入れかわります。')}</p></section>`;
}

function render(focus = false) {
  if (open >= today.length) {
    root.innerHTML = summaryView();
  } else {
    const question = today[open], choice = picked[open];
    root.innerHTML = `<p class="daily-count">今日の${today.length}問　${open + 1}/${today.length}</p><h2 class="daily-title" tabindex="-1">${escape(question.title)}</h2>`
      + (choice === undefined
        ? `<p>いちばん多かった答えはどれ？</p><div class="daily-choices">${question.choices.map((name) => `<button type="button" data-choice="${escape(name)}">${escape(name)}</button>`).join('')}</div>`
        : `${answerView(question, choice)}<p>${glue(`作った人の答えを友だちが当てた割合は${question.hit}%でした。`)}</p><button type="button" class="daily-go" data-next>${open + 1 < today.length ? '次の問題へ ▶' : '今日の結果を見る ▶'}</button>`);
  }
  if (focus) root.querySelector('.daily-title')?.focus({ preventScroll: true });
}

function start() {
  day = japanDay();
  today = pickDaily(questions, day);
  picked = read();
  open = picked.length;
  render();
}

if (root && questions.length) {
  root.addEventListener('click', (event) => {
    const button = event.target.closest?.('button');
    if (!button) return;
    if (button.hasAttribute('data-next')) { open += 1; render(true); root.scrollIntoView({ block: 'start' }); return; }
    if (picked[open] !== undefined || open >= today.length) return;
    picked[open] = button.dataset.choice;
    save();
    render(true);
  });
  // 日付をまたいで開き直したら、新しい3問にする
  document.addEventListener('visibilitychange', () => { if (!document.hidden && japanDay() !== day) start(); });
  start();
}
