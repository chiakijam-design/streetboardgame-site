// 「みんなの答え」のページ（guide/answers.html と guide/answers-*.html）を作る（2026-12-24・改善案9）。
// pnpm run build の最初に動く。文は src/content/answer-copy.js、お題の割りふりは src/content/answer-groups.js、数字は src/generated/answer-stats.js。
import { readFile, writeFile } from 'node:fs/promises';
import { ANSWER_ARTICLES } from '../src/content/answer-articles.js';
import { ANSWER_COPY } from '../src/content/answer-copy.js';
import { ANSWER_GROUPS } from '../src/content/answer-groups.js';
import { dailyQuestions } from '../src/daily-quiz/pick.js';
import { ANSWER_STATS, ANSWER_STATS_FROM, ANSWER_STATS_TO } from '../src/generated/answer-stats.js';

const ORIGIN = 'https://www.streetboardgame.com';
const COMMON_IMAGE = 'ogp-challenge-v4.jpg?v=20261115-jpg';
const PUBLISHED = '2026-12-24';
const root = new URL('../', import.meta.url);
const esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const day = (value) => { const [y, m, d] = value.split('-').map(Number); return `${y}年${m}月${d}日`; };
const PERIOD = `${day(ANSWER_STATS_FROM)}〜${day(ANSWER_STATS_TO)}`;
// 段の最後に1〜2文字だけの行を作らない：最後の4文字をつなぐ
const glue = (text) => text.replace(/([^<>⁠\s])([^<>⁠\s])([^<>⁠\s])([^<>⁠\s])$/u, '$1\u2060$2\u2060$3\u2060$4');
const p = (text) => `<p>${glue(text)}</p>`;

function numbers(id) {
  const row = ANSWER_STATS[id];
  if (!row) throw new Error(`answer-copy.js の文に使っているお題 ${id} の数字がありません。文を書き直してください`);
  return row;
}
const helpers = {
  t: (id) => numbers(id)[2].map(([choice, share]) => `「${esc(choice)}」${share}%`).join('、'),
  h: (id) => `${numbers(id)[3]}%`,
};

function shell({ path, title, heading, sub, description, lead, crumb, body, nav, items, image, eyebrow = 'みんなの答え', modified = ANSWER_STATS_TO, style = '', script = '', period = `数字は${PERIOD}に作られたクイズの集計です。` }) {
  const url = `${ORIGIN}/guide/${path}`;
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Article', headline: title, description, inLanguage: 'ja', datePublished: PUBLISHED, dateModified: modified, author: { '@type': 'Person', name: '平川智章', url: `${ORIGIN}/legal` }, publisher: { '@type': 'Organization', name: 'わたし理解度診断', url: `${ORIGIN}/` }, mainEntityOfPage: url },
    { '@type': 'BreadcrumbList', itemListElement: items.map(([name, item], index) => ({ '@type': 'ListItem', position: index + 1, name, item })) },
  ] };
  return `<!doctype html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${esc(title)}｜わたし理解度診断</title>
  <meta name="description" content="${esc(description)}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <link rel="canonical" href="${url}" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="わたし理解度診断" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${url}" />
  <meta property="og:image" content="${ORIGIN}/assets/${image}" />
  <meta name="twitter:card" content="summary_large_image" />
  <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
  <link rel="icon" href="/favicon.ico" />
  <script defer src="/analytics.js"></script>
  <link rel="stylesheet" data-build-style="legal" href="/dist/legal.css" />${style}
</head>
<body class="guide-page">
  <header class="site-header"><div class="header-inner"><a class="brand" href="/">わたし理解度診断</a><a class="home-link" href="/challenge">クイズを作る</a></div></header>
  <nav class="site-menu" aria-label="サイトの主なページ"><ul><li><a href="/">トップ</a></li><li><a href="/challenge-guide">遊び方</a></li><li><a href="/challenge/library">お題一覧</a></li><li><a href="/guide/">読みもの</a></li><li><a href="/about">About</a></li></ul></nav>
  <main class="page-shell">
    <nav class="breadcrumb" aria-label="現在地">${crumb}</nav>
    <section class="hero"><p class="eyebrow">${eyebrow}</p><h1>${heading}${sub ? `<br /><span class="h1-sub">${sub}</span>` : ''}</h1><p class="lead">${glue(lead)}</p><p class="answer-period">${glue(period)}</p></section>
    <article class="legal-card">
${body}
    </article>
    <nav class="legal-nav" aria-label="読みもの"><strong>${nav.name}</strong><ul>
${nav.links.map(([href, name]) => `      <li><a href="${href}">${glue(name)}</a></li>`).join('\n')}
    </ul></nav>
  </main>
  <footer class="site-footer"><p><a href="/">わたし理解度診断</a>｜運営者：平川智章</p><p class="footer-links"><a href="/legal">運営者情報</a><a href="/about?to=contact">お問い合わせ</a><a href="/terms">利用規約</a><a href="/privacy">プライバシーポリシー</a></p><p class="disclaimer">本サービスはYouTube、Google、Instagramその他の外部サービスの提携・承認サービスではありません。</p></footer>
${script}</body>
</html>
`;
}

const questionItem = (id) => {
  const [title, total, top, hit] = ANSWER_STATS[id];
  const bars = top.map(([choice, share]) => `<div class="answer-bar"><span class="answer-bar__name">${esc(choice)}</span><span class="answer-bar__track"><span style="width:${share}%"></span></span><b>${share}%</b></div>`).join('');
  return `        <li data-qid="${esc(id)}"><h3>${esc(title)}</h3>${bars}<p class="answer-meta">クイズ${total}件の答え・友だちが当てた割合 ${hit}%　<a href="/challenge?question=${encodeURIComponent(id)}">このお題で作る</a></p></li>`;
};
const rank = (ids, value, text) => [...ids].sort((a, b) => value(b) - value(a) || (a < b ? -1 : 1)).slice(0, 3)
  .map((id) => `<li data-qid="${esc(id)}"><strong>${esc(ANSWER_STATS[id][0])}</strong><br />${text(ANSWER_STATS[id])}</li>`).join('');
const nb = (text) => text.split(/(?<=[、？・])/).map((part) => `<span class="nb">${esc(part)}</span>`).join('');

const live = ANSWER_GROUPS.map((group) => ({ ...group, ids: group.ids.filter((id) => ANSWER_STATS[id]) }));
const links = (current) => [['/guide/answers', '「みんなの答え」の入口'], ['/guide/daily-quiz', '毎日3問の答え当て'], ...live.filter((group) => group.slug !== current).map((group) => [`/guide/${group.slug}`, group.name]), ...ANSWER_ARTICLES.map((article) => [`/guide/${article.slug}`, article.crumb]), ['/guide/', '読みものの一覧']];
const top = ([, , [[choice, share]]]) => `1位は「${esc(choice)}」${share}%`;

// テーマ別の「○○編」（src/challenge/theme-packs.js）へのつなぎ
const THEME_LINK = {
  'answers-love': `\n      <p>${glue('恋をしたときの自分だけを当ててもらう<a href="/challenge/library/love-story">「恋愛編10問」</a>もあります。')}</p>`,
  'answers-school': `\n      <p>${glue('授業中のくせやテスト前の夜を当ててもらう<a href="/challenge/library/school-days">「学校編10問」</a>もあります。')}</p>`,
  'answers-hobby-travel': `\n      <p>${glue('推しのいる毎日だけを当ててもらう<a href="/challenge/library/oshi-fan-life">「推し活編10問」</a>もあります。')}</p>`,
};

for (const group of live) {
  const copy = ANSWER_COPY[group.slug];
  const sections = copy.body(helpers).map(([title, texts]) => `      <h2>${nb(title)}</h2>\n${texts.map((text) => `      ${p(text)}`).join('\n')}`).join('\n\n');
  // 出題者に多く答えられた順
  const ordered = [...group.ids].sort((a, b) => ANSWER_STATS[b][1] - ANSWER_STATS[a][1] || (a < b ? -1 : 1));
  const body = `${sections}

      <h2>この分野の早見</h2>
      <h3>答えがそろったお題</h3>
      <ul>${rank(group.ids, (id) => ANSWER_STATS[id][2][0][1], top)}</ul>
      <h3>答えが割れたお題</h3>
      <ul>${rank(group.ids, (id) => -ANSWER_STATS[id][2][0][1], top)}</ul>
      <h3>友だちに当ててもらえたお題</h3>
      <ul>${rank(group.ids, (id) => ANSWER_STATS[id][3], (row) => `友だちが当てた割合 ${row[3]}%`)}</ul>
      <h3>当ててもらえなかったお題</h3>
      <ul>${rank(group.ids, (id) => -ANSWER_STATS[id][3], (row) => `友だちが当てた割合 ${row[3]}%`)}</ul>

      <h2>お題ごとの集計</h2>
      <p>答えの数が多いお題から順に並べています。選択肢は5つで、多かった答えを3つまで。当てずっぽうで当たる割合は20⁠%⁠で⁠す⁠。</p>
      <ul class="answer-list">
${ordered.map(questionItem).join('\n')}
      </ul>

      <h2>数字の見方</h2>
      <p>クイズを作った人が、自分の答えとして選んだものを数えました。世の中全体の調査ではなく、このサイトで遊んだ人の答えです。名前や、だれがどう答えたかは集計に使っていません。くわしくは<a href="/guide/editorial-policy">編集方針と数字の作り方</a>をご覧くだ⁠さ⁠い⁠。</p>
      <p class="guide-cta"><a href="/challenge?pack=${copy.pack[0]}">${esc(copy.pack[1])}で作る ▶</a></p>${THEME_LINK[group.slug] || ''}`;
  await writeFile(new URL(`guide/${group.slug}.html`, root), shell({
    path: group.slug, image: `pack-share/ja-${copy.pack[0]}.jpg?v=20261127`, title: copy.title, heading: nb(copy.title), sub: '', description: copy.description, lead: copy.lead, body,
    crumb: `<a href="/">トップ</a> › <a href="/guide/">読みもの</a> › <a href="/guide/answers">みんなの答え</a> › ${glue(group.name)}`,
    items: [['トップ', `${ORIGIN}/`], ['読みもの', `${ORIGIN}/guide/`], ['みんなの答え', `${ORIGIN}/guide/answers`], [group.name, `${ORIGIN}/guide/${group.slug}`]],
    nav: { name: 'ほかの分野の「みんなの答え」', links: links(group.slug) },
  }));
}

// 入口
const all = live.flatMap((group) => group.ids);
const hubTitle = `みんなの答え｜自分クイズで選ばれた答えを${all.length}のお題で集計`;
const hubDescription = '自分クイズを作った人が、自分の答えとして選んだものをお題ごとに集計しました。食べもの、学校、友だち、恋愛、性格、もしもなど8つの分野で、多かった答えと、友だちに当ててもらえた割合を見られます。';
const hubBody = `      <h2>分野から見る</h2>
      <ul class="guide-list">
${live.map((group) => `        <li><a href="/guide/${group.slug}">${esc(group.name)}</a>${p(`${ANSWER_COPY[group.slug].lead}（${group.ids.length}のお題）`)}</li>`).join('\n')}
      </ul>

      <h2>いちばん答えがそろった5つのお題</h2>
      <ol>${[...all].sort((a, b) => ANSWER_STATS[b][2][0][1] - ANSWER_STATS[a][2][0][1] || (a < b ? -1 : 1)).slice(0, 5).map((id) => `<li data-qid="${esc(id)}"><strong>${esc(ANSWER_STATS[id][0])}</strong><br />${top(ANSWER_STATS[id])}</li>`).join('')}</ol>

      <h2>この数字は何の役に立つ？</h2>
      ${p('いちばんの使い道は、クイズを作るときのお題選びです。答えがそろうお題は友だちに当ててもらいやすく、割れるお題は、あなたを知っている人だけが当てられます。当ててほしい問題から始めて、割れるお題をまぜると、点数にちょうどよく差がつきます。')}
      ${p('もうひとつは、答え合わせのあとの話のたねです。自分の答えが多いほうだったのか、めずらしいほうだったのか。少ない答えを選んでいたら、理由を話すチャンスです。')}

      <h2>1人で遊ぶ</h2>
      <p><a href="/guide/daily-quiz">みんなの答え当てクイズ</a>では、この集計から毎日3問ずつ、1位の答えを当てられ⁠ま⁠す⁠。</p>

      <h2>数字を使った読みもの</h2>
      <ul class="guide-list">
        <li><a href="/guide/data-how-many-friends-answer">友達クイズを送ると、何人が答えてくれる？</a>${p('作られたクイズ1,900件で、答えた人の数と、最初の1人が答えるまでの時間を数えました。')}</li>
        <li><a href="/guide/data-hard-to-guess-questions">友だちに当ててもらえない質問・当ててもらえる質問</a>${p('265のお題で、当てられた割合を比べました。みんなの答えが割れても当たる質問もありました。')}</li>
        <li><a href="/guide/data-average-score">10問の友達クイズ、平均は何点？</a>${p('4,117回分の点数の分かれ方と、自分の点数がどのあたりなのかを表にしました。')}</li>
      </ul>

      <h2>数字の決まり</h2>
      ${p('出題者の答えが30件以上、友だちの回答が50回分以上、使われたクイズが20個以上あるお題だけをのせています。8件に届かなかった選択肢は出しません。名前、個人の回答、自由に書いた文、性的なお題は入れていません。作り方の全部は<a href="/guide/editorial-policy">編集方針と数字の作り方</a>に書いています。')}
      <p class="guide-cta"><a href="/challenge">自分のクイズを作る ▶</a></p>`;
await writeFile(new URL('guide/answers.html', root), shell({
  path: 'answers', image: COMMON_IMAGE, title: hubTitle, heading: 'みんなの答え', sub: `<span class="nb">自分クイズで選ばれた答えを</span><span class="nb">${all.length}のお題で集計</span>`,
  description: hubDescription, lead: '「みんなはどれを選んだんだろう？」に答えるページです。自分クイズを作った人の答えを、お題ごとに数えました。', body: hubBody,
  crumb: `<a href="/">トップ</a> › <a href="/guide/">読みもの</a> › みんな⁠の⁠答⁠え`,
  items: [['トップ', `${ORIGIN}/`], ['読みもの', `${ORIGIN}/guide/`], ['みんなの答え', `${ORIGIN}/guide/answers`]],
  nav: { name: 'ほかの読みもの', links: [['/guide/', '読みものの一覧'], ['/guide/friend-quiz-how-to', '友達クイズの作り方'], ['/guide/quiz-score-meaning', '理解度クイズは何点なら高い？'], ['/challenge/library', '10問パックとお題の一覧']] },
}));
// 数字で書いた読みものと、編集方針
for (const article of ANSWER_ARTICLES) {
  const body = article.body.split('\n').map((line) => '      ' + (line.startsWith('P:') ? p(line.slice(2)) : line.startsWith('<h2>') ? `<h2>${nb(line.slice(4, -5))}</h2>` : line.replace(/([^<>]+)(?=<\/li>)/g, (text) => glue(text)).replace(/^<table>/, '<div class="answer-table"><table>').replace(/<\/table>$/, '</table></div>'))).join('\n');
  await writeFile(new URL(`guide/${article.slug}.html`, root), shell({
    ...article, path: article.slug, image: COMMON_IMAGE, eyebrow: article.eyebrow || 'データで見る',
    period: article.eyebrow ? `更新日：${day(article.modified)}` : `更新日：${day(article.modified)}。数字は2026年11月24日〜12月24日の集計です。`,
    body: `${body}\n      <p class="guide-cta"><a href="${article.cta[0]}">${article.cta[1]}</a></p>`,
    crumb: `<a href="/">トップ</a> › <a href="/guide/">読みもの</a> › ${glue(article.crumb)}`,
    items: [['トップ', `${ORIGIN}/`], ['読みもの', `${ORIGIN}/guide/`], [article.crumb, `${ORIGIN}/guide/${article.slug}`]],
    nav: { name: 'ほかの読みもの', links: [['/guide/answers', 'みんなの答え（お題ごとの集計）'], ...ANSWER_ARTICLES.filter((other) => other.slug !== article.slug).map((other) => [`/guide/${other.slug}`, other.crumb]), ['/guide/quiz-score-meaning', '理解度クイズは何点なら高い？'], ['/guide/', '読みものの一覧']] },
  }));
}
// 1人で遊べる「みんなの答え当て」（毎日3問・改善案8）。お題は <li data-qid> で置くので、審査で非公開にしたお題はここからも外れる
const daily = dailyQuestions(ANSWER_STATS);
const half = all.filter((id) => ANSWER_STATS[id][2][0][1] >= 50).length;
const average = Math.round(all.reduce((sum, id) => sum + ANSWER_STATS[id][2][0][1], 0) / all.length);
const dailyBody = `      <div id="daily-quiz" class="daily-quiz" aria-live="polite"><p>今日の3問を準備していま⁠す⁠。</p><noscript><p>この遊びには JavaScript が必要です。答えだけを見たいときは<a href="/guide/answers">「みんなの答え」の集計</a>をどうぞ。</p></noscript></div>
      <ul id="daily-quiz-data" hidden>
${daily.map(({ id, title, top: best, hit, choices }) => `        <li data-qid="${esc(id)}" data-daily="${esc(JSON.stringify({ title, top: best, hit, choices }))}"></li>`).join('\n')}
      </ul>

      <h2>遊び方</h2>
      ${p('お題を1つ読んで、いちばん多くの人が選んだ答えを5つの中から当てます。自分の答えではなく、みんなの答えを予想するのがこつです。1日3問、日本時間の午前0時に入れかわります。登録も名前もいりません。')}

      <h2>予想のヒント</h2>
      ${p(`答えは思ったより割れています。${all.length}のお題を数えると、1位の答えを選んだ人は平均${average}%。1位が半数に届いたお題は${half}しかありません。「みんなこれを選ぶはず」と思った答えでも、残りの半分以上の人は別のものを選んでいます。`)}
      ${p('自分ならどれを選ぶかを先に決めて、それから「ほかの人もそうかな」と考えてみてください。外れたときは、自分がめずらしいほうだったのかもしれません。')}

      <h2>この数字は、だれの答え？</h2>
      <p>わたし理解度診断でクイズを作った人が、自分の答えとして選んだものです。1位と2位の差が3ポイントより小さいお題は、どちらが1位か言い切れないので出していません。ここで選んだ予想は、この端末の中だけに残り、サーバーには送りません。くわしくは<a href="/guide/editorial-policy">編集方針と数字の作り方</a>⁠へ⁠。</p>`;
await writeFile(new URL('guide/daily-quiz.html', root), shell({
  path: 'daily-quiz', image: COMMON_IMAGE, title: 'みんなの答え当てクイズ｜1人で遊べる毎日3問', eyebrow: '1人で遊べる',
  heading: '<span class="nb">みんなの答え</span><span class="nb">当てクイズ</span>', sub: '1人で遊べる、毎日3問',
  description: '「1番好きなおでんは？」みんなが選んだ1位を当てる、1人で遊べる無料のクイズです。毎日3問、日本時間の午前0時に入れかわります。登録なし。正解は、実際に選ばれた答えの割合つきで見られます。',
  lead: 'みんなが1番多く選んだ答えはどれ？ 実際の集計から、毎日3問。', body: dailyBody,
  crumb: `<a href="/">トップ</a> › <a href="/guide/">読みもの</a> › みんなの答え当⁠て⁠`,
  items: [['トップ', `${ORIGIN}/`], ['読みもの', `${ORIGIN}/guide/`], ['みんなの答え当て', `${ORIGIN}/guide/daily-quiz`]],
  nav: { name: 'もっと見る', links: [['/guide/answers', 'みんなの答え（お題ごとの集計）'], ['/challenge/library', '10問パック'], ['/guide/self-quiz-questions', '自分クイズの質問例'], ['/guide/data-hard-to-guess-questions', '当ててもらえない質問']] },
  style: `\n  <style>
.daily-quiz{min-height:430px;scroll-margin-top:12px}.daily-quiz .daily-title{margin-top:4px;padding:0;border:0;font-size:1.35rem;outline:0;text-wrap:balance}.daily-count{margin:0;font-weight:800;color:var(--pink-deep)}
.daily-choices{display:grid;gap:10px}.daily-choices button,.daily-go{min-height:52px;width:100%;padding:10px 14px;border:2.5px solid var(--ink);border-radius:14px;background:#fff;color:var(--ink);font:inherit;font-weight:800;line-height:1.35;cursor:pointer;box-shadow:3px 3px 0 var(--ink)}
.daily-choices button:hover{background:#fff0f6}.daily-choices button:focus-visible,.daily-go:focus-visible{outline:3px solid var(--pink-deep);outline-offset:2px}.daily-go{margin-top:6px;background:var(--ink);color:#fff;box-shadow:3px 3px 0 #5bd4e8}
.daily-judge{margin:10px 0 6px}.daily-judge strong{display:inline-block;margin-right:8px;padding:2px 12px;border-radius:999px;background:#e9e3e6}.daily-judge.is-right strong{background:var(--yellow)}
.legal-card .daily-rows{display:grid;gap:4px;margin:0 0 12px;padding:0;list-style:none}.legal-card .daily-rows li{display:grid;grid-template-columns:minmax(0,9.5em) minmax(0,1fr) 3em;align-items:center;gap:8px;margin:0;padding:5px 8px;border-radius:10px}.daily-rows .is-picked{background:#fff0f6}
.daily-name{word-break:auto-phrase;font-weight:800;line-height:1.35;text-wrap:balance}.daily-name em{display:block;font-size:.75rem;font-style:normal;font-weight:700;color:var(--pink-deep)}.daily-share{height:14px;border-radius:999px;background:#f6e3ea;overflow:hidden}.daily-share i{display:block;height:100%;background:var(--pink)}.daily-share--none{height:auto;background:none;font-size:.82rem}.daily-rows b{text-align:right}
.daily-next{margin:18px 0;padding:14px;border:2.5px solid var(--ink);border-radius:16px;background:#fff9d7}.legal-card .daily-next h2{margin-top:0}
</style>`,
  script: '<script defer data-build-entry="daily_quiz" src="/dist/daily_quiz.js"></script>\n',
}));
console.log(`みんなの答え ${live.length}ページ・${all.length}のお題`);
