// リンクのカード（題・説明・絵）に、出題者の名前を出してよいかの確かめ。題と絵で同じ決まりを使う（2026-12-24 に share-meta.js から分けた）。
import { scanQuestionSafety } from '../questions/safety.js';

// Names that would spread abuse, contact details or links through link
// previews are replaced with a generic heading (the name still shows inside
// the game, where the creator chose it).
const UNSAFE_LATIN_NAME = /fuck|shit|bitch|sex|porn|nude|nazi|nigg|kill|\bdie\b|https?:|www\.|\.(?:com|net|jp)\b/i;
export function isUnsafeShareName(name) {
  const text = String(name || '').normalize('NFKC');
  if (UNSAFE_LATIN_NAME.test(text)) return true;
  const { moderationFlags, personalInfoFlags } = scanQuestionSafety({ title: text });
  return moderationFlags.length > 0 || personalInfoFlags.some((flag) => flag === 'sns-id' || flag === 'phone-number');
}
