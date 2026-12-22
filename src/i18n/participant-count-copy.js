// 2026-12-22（見直し ③2）：回答した人数・参加した人数。数字の前後で文を切って訳していたため、英語で「1people answered」となっていた。
// 日本語以外は「見出し: 数」の形にして、1人のときの言い方（単数・複数）に左右されないようにする。
// Machine-generated UI translations; native review has not been performed.
export const PARTICIPANT_COUNT_LABELS = Object.freeze({
  en: ['Answered', 'Joined', 'Limit'], es: ['Han respondido', 'Se han unido', 'Límite'], fr: ['Ont répondu', 'Inscrits', 'Limite'],
  de: ['Beantwortet', 'Beigetreten', 'Limit'], it: ['Hanno risposto', 'Partecipanti', 'Limite'], pt: ['Responderam', 'Entraram', 'Limite'],
  ru: ['Ответили', 'Присоединились', 'Лимит'], uk: ['Відповіли', 'Приєдналися', 'Ліміт'], pl: ['Odpowiedzi', 'Dołączyli', 'Limit'],
  nl: ['Beantwoord', 'Meegedaan', 'Limiet'], sv: ['Har svarat', 'Har gått med', 'Gräns'], da: ['Har svaret', 'Deltager', 'Grænse'],
  no: ['Har svart', 'Deltar', 'Grense'], fi: ['Vastanneet', 'Liittyneet', 'Raja'], cs: ['Odpovědělo', 'Připojeno', 'Limit'],
  sk: ['Odpovedalo', 'Pripojení', 'Limit'], hu: ['Válaszoltak', 'Csatlakoztak', 'Korlát'], ro: ['Au răspuns', 'S-au alăturat', 'Limită'],
  bg: ['Отговорили', 'Присъединили се', 'Лимит'], hr: ['Odgovorili', 'Pridružili se', 'Ograničenje'], el: ['Απάντησαν', 'Συμμετέχουν', 'Όριο'],
  tr: ['Yanıtlayan', 'Katılan', 'Sınır'], ar: ['أجابوا', 'انضموا', 'الحد'], he: ['ענו', 'הצטרפו', 'מגבלה'],
  hi: ['जवाब दिए', 'शामिल हुए', 'सीमा'], bn: ['উত্তর দিয়েছেন', 'যোগ দিয়েছেন', 'সীমা'], id: ['Sudah menjawab', 'Bergabung', 'Batas'],
  ms: ['Sudah menjawab', 'Menyertai', 'Had'], vi: ['Đã trả lời', 'Đã tham gia', 'Giới hạn'], th: ['ตอบแล้ว', 'เข้าร่วม', 'สูงสุด'],
  ko: ['답변 완료', '참여', '최대'], 'zh-Hans': ['已回答', '已加入', '上限'], 'zh-Hant': ['已回答', '已加入', '上限'],
});

// joined を渡さないと「回答済み／上限」だけ（参加の画面）。数だけを埋め込むので、そのまま HTML に置いてよい。
export function participantCountMarkup(locale, { completed, joined, limit }) {
  const [done, all, max] = [completed, joined, limit].map((value) => Math.max(0, Math.trunc(Number(value) || 0)));
  const labels = PARTICIPANT_COUNT_LABELS[locale];
  if (!labels) return joined === undefined
    ? `<b>${done}</b>人が回答済み ／ 上限${max}人`
    : `<b>${done}</b>人回答済み ／ <b>${all}</b>人参加 ／ 上限${max}人`;
  const parts = [`${labels[0]}: <b>${done}</b>`, ...(joined === undefined ? [] : [`${labels[1]}: <b>${all}</b>`]), `${labels[2]}: ${max}`];
  return `<span data-native-copy>${parts.map((part) => `<span style="display:inline-block">${part}</span>`).join(' / ')}</span>`;
}
