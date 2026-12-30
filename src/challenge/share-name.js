// リンクのカード（題・説明・絵）に、出題者の名前を出してよいかの確かめ。題と絵で同じ決まりを使う（2026-12-24 に share-meta.js から分けた）。
import { scanQuestionSafety } from '../questions/safety.js';

// Names that would spread abuse, contact details or links through link
// previews are replaced with a generic heading (the name still shows inside
// the game, where the creator chose it).
// 2026-12-31：悪い言葉がたまたま中に入っているだけの、ふつうの名前と地名は止めない（1語まるごと同じときだけ外してから調べる。
// killyou・sexy のようにつなげた言葉は今までどおり止まる）。shita・shito は日本の名前（Yamashita・Yoshito）に多いので当てない。
const ORDINARY_NAMES = new RegExp(`(^|[^a-z])(?:${[
  '(?:mc|mac)?kill(?:ian|ion|een|igrew|arney|op|oran|ough)', 'skill(?:s|ed|ful|et|man)?',
  '(?:es|sus|wes|middle)sex', 'sexton',
  'nazi(?:a|f|h|m|r|ma|mah|ra|ya)',
  'porn(?:chai|thip|tip|pan|sak|sri|sawan|nicha|wan)', '(?:siri|supa|som|jira|natta|kanya|wara|chana|rattana|ratana|sasi|suda|am)porn',
].join('|')})(?![a-z])`, 'gi');
const UNSAFE_LATIN_NAME = /fuck|shit(?!a(?!ss)|o(?!ff))|bitch|sex|porn|nude|nazi|nigg|kill|\bdie\b|https?:|www\.|\.(?:com|net|jp)\b/i;
export function isUnsafeShareName(name) {
  const text = String(name || '').normalize('NFKC');
  if (UNSAFE_LATIN_NAME.test(text.replace(ORDINARY_NAMES, '$1 '))) return true;
  const { moderationFlags, personalInfoFlags } = scanQuestionSafety({ title: text });
  return moderationFlags.length > 0 || personalInfoFlags.some((flag) => flag === 'sns-id' || flag === 'phone-number');
}
