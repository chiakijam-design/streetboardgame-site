import { THEME_PACKS } from './theme-packs.js';

// 季節の10問パック（2026-12-24 本人 OK）。日本語の画面だけに出す。
// - season の間（日本時間・初日と最終日を含む）だけ、トップとお題ライブラリのいちばん上に出る。過ぎたら自動で下がる。
//   パックのページ（/challenge/library/<slug>）は一年中開ける（来年も同じ住所で使う）。
// - 次の季節を足すときは、ここに1つ足し、src/content/seasonal-copy.js に同じ slug の文、assets/question-packs/ に絵、
//   assets/pack-share/ja-<slug>.jpg（tools/build-pack-share-images.mjs）を足す。sitemap.xml と llms.txt にも1行ずつ。
// - cards は、このパックを選んだときだけ使うお題（ふだんの1問ずつの出題・お題の一覧には混ざらない）。番号は「S」＋季節の印＋2桁。
//   ids は出す順番。前からあるお題（Q…・HLD…）も入れられる。先頭の10問が使われ、残りは非公開になったときの予備。
export const SEASONAL_PACKS = Object.freeze([
  {
    slug: 'new-year-holidays',
    title: 'お正月・冬休みの10問',
    description: 'おせち、お年玉、こたつの過ごし方。集まった家族や友だちと、すぐ始められます。',
    image: '/assets/question-packs/new-year-holidays.svg',
    band: ['🎍', ['お正月・', '冬休みの', '10問']], // トップの入口の絵と、句ごとに区切った題
    season: ['12-20', '01-12'],
    ids: ['Q543', 'SNY01', 'SNY02', 'SNY03', 'SNY04', 'SNY05', 'SNY06', 'HLD285', 'SNY07', 'HLD458', 'Q525', 'Q501', 'Q528'],
    cards: [
      { id: 'SNY01', category: '食べ物・飲み物', title: 'おせちで最初に取るのは', choices: ['伊達巻', '栗きんとん', 'えび', '黒豆', 'かまぼこ'] },
      { id: 'SNY02', category: '休日・遊び', title: '大みそかの夜にしているのは', choices: ['テレビを見る', 'ゲーム', '友だちと通話', 'もう寝ている', '初詣に出かける'] },
      { id: 'SNY03', category: '定番のお題', title: 'お年玉の使いみちは', choices: ['貯金する', '服やコスメ', 'ゲーム', '推し活', '食べもの'] },
      { id: 'SNY04', category: '家・暮らし', title: 'こたつに入ったら始めるのは', choices: ['昼寝', 'みかんを食べる', 'スマホを見る', 'ゲーム', '宿題や仕事'] },
      { id: 'SNY05', category: '食べ物・飲み物', title: 'お雑煮のおもちはいくつ', choices: ['1個', '2個', '3個', '4個以上', 'おもちなし'] },
      { id: 'SNY06', category: '思い出・行事', title: 'おみくじを引いたあとは', choices: ['すぐ結ぶ', '写真に撮る', '財布に入れる', '友だちと見せ合う', 'そもそも引かない'] },
      { id: 'SNY07', category: '休日・遊び', title: '冬休みにいちばん増えるのは', choices: ['睡眠時間', '体重', 'ゲームの時間', '家族との会話', '宿題のあせり'] },
    ],
  },
  {
    slug: 'my-year-in-review',
    title: 'この1年のわたし10問',
    description: 'いちばん増えたもの、お金を使ったこと、新しい年の自分へのひとこと。1年をふり返るパックです。',
    image: '/assets/question-packs/my-year-in-review.svg',
    band: ['📅', ['この1年の', 'わたし10問']],
    season: ['12-20', '01-12'],
    ids: ['SYR01', 'SYR02', 'SYR03', 'SYR04', 'SYR05', 'SYR06', 'SYR07', 'SYR08', 'SYR09', 'SYR10', 'Q206', 'Q159', 'Q432'],
    cards: [
      { id: 'SYR01', category: '自己イメージ', title: 'この1年を漢字1文字で言うなら', choices: ['楽', '忙', '笑', '変', '眠'] },
      { id: 'SYR02', category: '性格・価値観', title: 'この1年でいちばん増えたのは', choices: ['笑った回数', '睡眠', '買い物', 'スマホの写真', 'ひとりの時間'] },
      { id: 'SYR03', category: '定番のお題', title: 'この1年でお金を使ったのは', choices: ['食べもの', '服や美容', '推しや趣味', 'ゲーム', 'おでかけ'] },
      { id: 'SYR04', category: '自己イメージ', title: 'この1年の自分にあげたい賞は', choices: ['よく頑張った賞', 'よく食べた賞', 'よく寝た賞', 'よく笑った賞', 'よく遊んだ賞'] },
      { id: 'SYR05', category: '思い出・行事', title: 'この1年でもう一度やりたいのは', choices: ['旅行', '学校や職場の行事', '友だちと遊んだ日', 'ライブや試合', '何もしない一日'] },
      { id: 'SYR06', category: '性格・価値観', title: 'この1年でやり残したのは', choices: ['部屋の片づけ', '運動', '勉強', '会いたい人に会う', '特にない'] },
      { id: 'SYR07', category: '自己イメージ', title: 'この1年でいちばん変わったのは', choices: ['見た目', '生活リズム', '好きなもの', '人づきあい', '変わっていない'] },
      { id: 'SYR08', category: '性格・価値観', title: '新しい年に頑張りたいのは', choices: ['勉強や仕事', '運動', 'お金をためる', '人づきあい', '早起き'] },
      { id: 'SYR09', category: 'おでかけ・旅行', title: '新しい年に行きたいのは', choices: ['テーマパーク', '海外', '温泉', 'ライブ', '友だちの家'] },
      { id: 'SYR10', category: '性格・価値観', title: '新しい年の自分にひとこと', choices: ['無理しないで', 'もっと遊べ', '早く寝て', '貯金して', 'そのままでいい'] },
    ],
  },
]);

// パックを選んだときだけ使うお題（季節のパックと、テーマ別の「○○編」）
export const SEASONAL_CARDS = Object.freeze([...SEASONAL_PACKS, ...THEME_PACKS].flatMap((pack) => pack.cards));

export function seasonalPacks(isEnglish = false) {
  return isEnglish ? [] : SEASONAL_PACKS.map((pack) => ({ slug: pack.slug, title: pack.title, description: pack.description,
    image: pack.image, featured: false, questionIds: pack.ids.slice(), band: pack.band, season: pack.season }));
}

// テーマ別の「○○編」（theme-packs.js）。一年中、お題ライブラリに出る
export function themePacks(isEnglish = false) {
  return isEnglish ? [] : THEME_PACKS.map((pack) => ({ slug: pack.slug, title: pack.title, description: pack.description,
    image: pack.image, featured: false, questionIds: pack.ids.slice(), theme: pack.theme }));
}

// 日本語だけのパック全部（ページ・サイトマップ・共有の絵で使う）
export function jaOnlyPacks(isEnglish = false) {
  return [...themePacks(isEnglish), ...seasonalPacks(isEnglish)];
}

const monthDay = (now) => new Date(Number(now) + 9 * 3600000).toISOString().slice(5, 10);
// 年をまたぐ季節（12-20〜01-12）もそのまま書ける
export function inSeason([from, to], now = Date.now()) {
  const today = monthDay(now);
  return from <= to ? today >= from && today <= to : today >= from || today <= to;
}
export function activeSeasonalPacks(isEnglish = false, now = Date.now()) {
  return seasonalPacks(isEnglish).filter((pack) => inSeason(pack.season, now));
}

// 番号からお題を引くとき用（公開中のお題＋季節のお題）
export function withSeasonalCards(cards) {
  return [...(cards || []), ...SEASONAL_CARDS];
}

// パックのページのお題の題を押したとき（/challenge?question=SNY01）に、そのお題を1問目にする
export function seasonalCard(id, isEnglish = false) {
  return isEnglish || !id ? null : SEASONAL_CARDS.find((card) => card.id === String(id)) || null;
}
