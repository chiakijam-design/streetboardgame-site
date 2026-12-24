import {
  countMatches,
  getScoreBand,
  getScoreLevel,
  isCorrectAnswer,
} from './scoring.js';

export const REVIEW_CATEGORY_LABELS = Object.freeze({
  food: '食べ物・日常の好み',
  outing: 'おでかけ・遊びの感覚',
  lifestyle: '暮らし方・生活リズム',
  personality: '性格・価値観',
  memory: '思い出・過去のツボ',
  fantasy: 'もしも話・想像力',
  entertainment: '推し・エンタメ感性',
  challenge: '苦手なこと・挑戦のクセ',
});

// 2026-12-24（改善案3）：前は、決まりに当たらないお題（公開中の500件の7割）を全部「性格・価値観」に入れていたため、
// 「好きな寿司は」まで性格の分野になり、当たった分野と外れた分野が同じになりやすかった。
// はっきり分からないお題は分野を決めない（''）。そのときレポートは、お題の名前で書く（src/challenge/result.js）。
const CATEGORY_WORDS = Object.freeze([
  ['fantasy', /もし|能力|願い|無人島|宇宙|未来|生まれ変わ|一生|魔法|透明|過去へ/],
  ['food', /食|飲|ご飯|ごはん|お菓子|コンビニ|(?:^|[^意趣興])味|料理|差し入れ|寿司|餃子|おにぎり|おでん|アイス|野菜|果物|漬物|パン(?!ツ|ダ)|刺身|ラーメン|パスタ|スイーツ|スナック|焼き鳥|和菓子|メニュー|グミ|カフェ|ファミレス|デザート|麺|おせち|雑煮/],
  ['outing', /旅|行きたい|行くなら|場所|都道府県|地域|遊び|休日|パーティー|イベント|おでかけ|デート|水族館|動物園|公園|景色|祭り/],
  ['memory', /昔|思い出|過去|子ども|子供|幼稚園|小さいとき|学校|教科|授業|放課後|部活/],
  ['lifestyle', /家(?!族)|部屋|暮らし|寝|お風呂|朝|支度|持ち物|常備|こたつ/],
  ['entertainment', /SNS|映画|推し|本屋|本を|図書|漫画|音楽|アニメ|ゲーム|キャラ|ポケモン|ディズニー|曲|作品|物語|動画|エンタメ/],
  ['challenge', /苦手|怖|挑戦|NG|イライラ|決断/],
  ['personality', /性格|価値観|自分|自己|基準|信じ|人生|言葉|一言|属性|口ぐせ|口癖|私の癖|座右の銘|直感|迷った/],
]);

export function inferReviewCategory(card = {}) {
  const source = `${card.category || ''} ${card.title || ''}`;
  return CATEGORY_WORDS.find(([, words]) => words.test(source))?.[0] || '';
}

// その分野で、片方（当たり・外れ）がもう片方より多いものだけを選ぶ。だから、同じ分野が両方に出ることはない。
function leadingCategory(bucket, other) {
  return Object.keys(bucket)
    .filter((category) => category && bucket[category] > (other[category] || 0))
    .sort((left, right) => (bucket[right] - (other[right] || 0)) - (bucket[left] - (other[left] || 0)) || bucket[right] - bucket[left])[0] || '';
}

export function createReviewContext(answers = [], cards = []) {
  const safeAnswers = Array.isArray(answers) ? answers : [];
  const safeCards = Array.isArray(cards) ? cards : [];
  const hits = {};
  const misses = {};
  safeAnswers.forEach((answer, index) => {
    const category = inferReviewCategory(safeCards[index]);
    const bucket = isCorrectAnswer(answer) ? hits : misses;
    bucket[category] = (bucket[category] || 0) + 1;
  });
  const hitCategory = leadingCategory(hits, misses);
  const missCategory = leadingCategory(misses, hits);
  const score = countMatches(safeAnswers);
  const questionSeed = safeCards.reduce((sum, card, index) => {
    const text = `${card?.category || ''}${card?.title || ''}`;
    const textSeed = Array.from(text).reduce((value, character) => value + character.charCodeAt(0), 0);
    return sum + textSeed + (isCorrectAnswer(safeAnswers[index]) ? 17 : 3);
  }, 0);
  return {
    total: Math.max(1, safeAnswers.length),
    score,
    hits,
    misses,
    hitCategory,
    missCategory,
    hit: REVIEW_CATEGORY_LABELS[hitCategory] || '',
    miss: REVIEW_CATEGORY_LABELS[missCategory] || '',
    hitCount: Object.values(hits).reduce((sum, count) => sum + count, 0),
    missCount: Object.values(misses).reduce((sum, count) => sum + count, 0),
    level: getScoreLevel(score),
    scoreBand: getScoreBand(score),
    questionSeed,
  };
}

export function createReviewTemplateTools(values, context) {
  const fillTemplate = (template) => String(template || '').replace(
    /\{(\w+)\}/g,
    (_, key) => values?.[key] || '',
  );
  const pickVariant = (list, offset = 0) => {
    const safeList = Array.isArray(list) ? list : [];
    if (!safeList.length) return '';
    const seed = context.questionSeed + (context.score * 13) + (context.hit.length * 5)
      + (context.miss.length * 7) + offset;
    return safeList[Math.abs(seed) % safeList.length];
  };
  return { fillTemplate, pickVariant };
}
