// 季節の10問パック（src/challenge/seasonal-packs.js）のページの文と、トップに季節の間だけ出す入口（2026-12-24）。
// 日本語だけの書き下ろし。翻訳データは通さない。notes は、お題の番号ごとのひとこと（src/content/pack-notes.js と同じ考え方）。
import { activeSeasonalPacks } from '../challenge/seasonal-packs.js';

export const SEASONAL_COPY = Object.freeze({
  'new-year-holidays': {
    title: 'お正月・冬休みの10問',
    summary: 'おせち、お年玉、こたつの過ごし方。家族や友だちと集まる日に向いたお題。',
    description: 'おせちで最初に取るもの、お年玉の使いみち、こたつに入ってすることなど、お正月と冬休みのお題を集めた10問パック。帰省や冬休みの集まりで遊ぶこつも紹介。登録なし・無料で作れます。',
    lead: '帰省で集まった家族とも、冬休みで会えない友だちとも遊べる、この時期だけのお題を集めました。',
    body: [
      'おせちの重箱で最初に箸が伸びるもの、おみくじを引いたあとの行動、こたつに入って最初に始めること。毎年くり返しているのに、あらためて聞いたことのないお題ばかりです。家ごとの習慣が出るので、友だちの答えには「うちと違う」という発見があります。',
      '家族に出すなら、当たりそうで外れるのがこのパックのおもしろいところです。親は子どものころの好みで答え、本人はもう違うものを選んでいる、ということがよく起こります。冬休みで会えない友だちには、URLを送っておけば好きな時間に答えてもらえます。',
    ],
    scenes: ['帰省して、家族や親せきが集まった日の食後', '冬休みで会えないクラスや部活の友だち', '初詣の待ち合わせまでの時間', '年明けに久しぶりに顔を合わせる同僚'],
    tips: ['年配の家族とは、ひとつのスマホを囲んで問題を読み上げると、画面の操作を気にせず遊べます。', 'おもちの数やおせちの中身は地域で違います。選択肢にない答えがある家では、書きかえてから送ってください。', 'お年玉の金額を聞くような書きかえは、気まずくなりやすいので避けましょう。'],
    talk: ['「子どものころのお正月で、いちばん覚えているのは？」', '「うちだけの変わった習慣ってあると思う？」', '「この冬のうちに、ほかに行きたい所はある？」'],
    related: ['memories-past', 'food-preferences', 'holiday-outings'],
    guides: [['family-quiz-questions', '家族・親子で遊ぶ理解度クイズ', '帰省した日の進め方と、避けたい質問'], ['online-long-distance', '離れている友だちと遊ぶ理解度クイズ', '冬休みに会えない友だちと通話しながら'], ['question-order', '3問・5問・10問の使い分けと、問題の並べ方', '年配の家族と短く遊びたいときに'], ['conversation-starter-questions', '会話のきっかけになる質問60', '親せきとの会話が途切れたときに']],
    notes: {
      Q543: '初詣に行きたい人と、寝正月を決めこむ人。三が日の予定を思い出せば、かなりの確率で当てられます。',
      SNY01: '重箱のどこから手をつけるかは、意外と本人も気づいていません。毎年となりで見ている家族が有利なお題です。',
      SNY02: 'いつも早く寝てしまう人が、この日だけは起きているのか。年越しの瞬間に何をしていたかの話につながります。',
      SNY03: 'もらう年齢を過ぎた人は「もし今もらえたら」で答えてください。昔は何に消えていたかを聞くと盛り上がります。',
      SNY04: 'みかんに手が伸びる人と、5分で寝てしまう人。こたつがない家の人は、毛布に入ったつもりで選べば大丈夫です。',
      SNY05: '数だけでなく、丸もちか角もちか、すましか白みそかまで話が広がります。出身地が違う相手ほど聞いてみたいお題です。',
      SNY06: '大吉なら持ち帰り、凶なら結ぶ、という人もいるはず。最近引いたおみくじの結果も、ついでに聞いてみてください。',
      HLD285: '布団から出るために何が必要か、というお題です。「あと5分の睡眠」を選んだ人には、毎朝の目覚ましの数を聞きましょう。',
      SNY07: '冬休みの終わりに思い当たるものを選んでください。宿題のあせりを選んだ人には、いま何割終わっているかを聞けます。',
      HLD458: '最後は景色のお題で締めます。答えがそろったら、そのまま次に会う場所の候補になります。',
    },
  },
  'my-year-in-review': {
    title: 'この1年のわたし10問',
    summary: '増えたもの、お金を使ったこと、新しい年の目標。1年をふり返るお題。',
    description: 'この1年を漢字1文字で言うなら何か、いちばん増えたもの、やり残したこと、新しい年に頑張りたいことなど、1年のふり返りを友だちに当ててもらう10問パック。登録なし・無料で作れます。',
    lead: '「今年どうだった？」と聞かれると困る人でも、選ぶだけで1年をふり返れるパックです。',
    body: [
      'この1年を漢字1文字で言うなら、もう一度やりたいこと、やり残したこと。前半の7問でこの1年をふり返り、後半の3問で新しい年の話をします。日記をつけていなくても、選択肢を見ているうちに思い出せるように作りました。',
      '近くにいた友だちほど、あなたの1年をよく見ています。「忙」を選ぶと思っていた、と言われたら、そう見えていた理由を聞いてみてください。自分では気づかなかった頑張りを教えてもらえることがあります。',
    ],
    scenes: ['年末の集まりや、忘年会の前後', '一年間同じクラスやチームだった仲間', '年明けのあいさつの代わりに', '近況をしばらく話していなかった友だち'],
    tips: ['年末は「この1年」をふり返るつもりで、年が明けてからは過ぎた1年を思い出して答えれば、どちらの時期でも遊べます。', 'つらいことが多かった年なら、無理にふり返らず後半の3問だけで作ってもかまいません。', '友だちにも同じパックで作ってもらうと、おたがいの1年を見せ合えます。'],
    talk: ['「それが増えたのは、いつごろから？」', '「この1年のわたし、どう見えてた？」', '「やり残したこと、来月いっしょにやらない？」'],
    related: ['values-future', 'my-manual', 'memories-past'],
    guides: [['birthday-farewell-party', '誕生日・送別会・歓迎会で使う「主役のクイズ」', '忘年会や新年会の余興に'], ['quiz-score-meaning', '理解度クイズは何点なら高い？', '一年いっしょにいたのに外れたときに'], ['team-icebreaker-quiz', '職場・チームのアイスブレイクに使う自分クイズ', '仕事始めの朝会の話題に'], ['couple-quiz-questions', 'カップル・夫婦で遊ぶ理解度クイズ', '二人の1年をふり返るときに']],
    notes: {
      SYR01: '同じ「忙」でも、楽しくて忙しかったのか、大変だったのかで意味が変わります。選んだ理由まで聞いてみてください。',
      SYR02: 'スマホの写真が増えた人には、いちばん見返している1枚を見せてもらいましょう。答え合わせがそのまま近況報告になります。',
      SYR03: '金額ではなく「何に使ったか」のお題です。よく一緒に出かけた相手なら、買い物袋の中身を思い出せば当てられます。',
      SYR04: '自分で自分をほめる機会はあまりありません。当てた人は、その賞にぴったりだと思った出来事もひとこと添えてあげてください。',
      SYR05: '何もしない一日を選ぶ人も、きっといます。写真を見返しながら答えると、忘れていた日のことまで話せます。',
      SYR06: '片づけや運動は、毎年やり残す人が多そうな選択肢です。「特にない」と言い切れた人には、こつを聞きたいところです。',
      SYR07: '本人は変わっていないつもりでも、まわりには変化が見えていることがあります。答えがいちばん食いちがいやすい1問です。',
      SYR08: '目標を人に当ててもらうと、口に出したのと同じ効き目があります。来年の今ごろ、もう一度聞いてみてください。',
      SYR09: '答えが合った人とは、行く月まで決めてしまいましょう。日にちが決まれば、このお題は約束に変わります。',
      SYR10: '最後は自分へのひとことです。外した人が選んだ言葉も、あなたにかけたいと思ってくれた言葉かもしれません。',
    },
  },
});

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const MARK = 'data-seasonal-band';

// トップの「作る」の欄のすぐ下に、季節の間だけ出す。押すと、そのパックを選んだ状態で作る画面が開く。
export function renderSeasonalBand(now = Date.now()) {
  const packs = activeSeasonalPacks(false, now);
  if (!packs.length) return '';
  const link = (pack) => `<a href="/challenge?pack=${encodeURIComponent(pack.slug)}" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:72px;padding:8px 6px;border:2.5px solid #1A1A1A;border-radius:12px;background:#FFFFFF;color:#1A1A1A;box-shadow:3px 3px 0 #FFE26B;font-size:14px;font-weight:900;line-height:1.4;text-align:center;text-decoration:none"><span aria-hidden="true" style="font-size:20px;line-height:1.2">${pack.band[0]}</span><span>${pack.band[1].map((part) => `<span style="display:inline-block">${escapeHtml(part)}</span>`).join('')}</span></a>`;
  return `<section ${MARK} data-testid="seasonal-band" aria-labelledby="seasonal-band-title" style="margin:0 24px 18px;padding:12px 14px 16px;position:relative;z-index:1;background:#FFF9D7;color:#1A1A1A;border:3px solid #1A1A1A;border-radius:18px;box-shadow:5px 5px 0 #D63A75">`
    + '<h2 id="seasonal-band-title" style="margin:0 0 10px;font-size:14px;font-weight:900;line-height:1.5;text-align:center">いまの季節の10問で作る</h2>'
    + `<div style="display:grid;grid-template-columns:repeat(${Math.min(2, packs.length)},minmax(0,1fr));gap:12px">${packs.map(link).join('')}</div></section>`;
}

export function injectSeasonalBand(html, now = Date.now()) {
  if (!html || html.includes(MARK)) return html;
  const band = renderSeasonalBand(now);
  const at = band ? html.indexOf('<div data-testid="top-character-visual"') : -1;
  return at < 0 ? html : html.slice(0, at) + band + html.slice(at);
}
