// 結果画像の点数の上に出す2行（「○○さんの／△△さん理解度」）。{0}＝答えた人、{1}＝クイズを作った人。
// 2026-12-28：日本語以外はどの言語でも英語の「○○ on」が出ていた。日本語と英語の画像は今までの形のまま（src/challenge-game/result-image.js）。
// 名前の形が変わる言語（格変化・敬称）でも、入れたままで読める言い方にする。
// Machine translated; native-language review remains unverified, as for existing catalogs.
const rows = `es|Cuánto conoce {0}|a {1}
fr|À quel point {0}|connaît {1}
de|Wie gut {0}|{1} kennt
it|Quanto {0}|conosce {1}
pt|Quanto {0}|conhece {1}
ru|Насколько {0}|знает {1}
uk|Наскільки {0}|знає {1}
pl|Jak dobrze {0}|zna {1}
nl|Hoe goed {0}|{1} kent
sv|Hur väl {0}|känner {1}
da|Hvor godt {0}|kender {1}
no|Hvor godt {0}|kjenner {1}
fi|Kuinka hyvin {0}|tuntee henkilön {1}
cs|Jak dobře {0}|zná {1}
el|Πόσο καλά {0}|γνωρίζει {1}
ro|Cât știe {0}|despre {1}
hu|Mennyire ismeri {0}|{1} válaszait
bg|Колко добре {0}|познава {1}
hr|Koliko dobro {0}|poznaje {1}
sk|Ako dobre {0}|pozná {1}
tr|{0} ne kadar tanıyor:|{1}
ar|مدى معرفة {0}|بـ {1}
he|ההיכרות של {0}|עם {1}
hi|{0} कितना जानते हैं|{1} को
bn|{0} কতটা চেনে|{1}-কে
id|Seberapa kenal {0}|dengan {1}
ms|Sejauh mana {0}|kenal {1}
th|{0} รู้จัก|{1} แค่ไหน
vi|{0} hiểu|{1} đến đâu
ko|{0}님의|{1}님 이해도
zh-Hans|{0}对|{1}的了解度
zh-Hant|{0}對|{1}的了解度`;
export const RESULT_LABEL_COPY = Object.freeze(Object.fromEntries(rows.split('\n').map((row) => {
  const [locale, ...lines] = row.split('|');
  return [locale, Object.freeze(lines)];
})));

export function resultScoreLabel(locale, participantName, creatorName) {
  return RESULT_LABEL_COPY[locale]?.map((line) => line.replace(/\{([01])\}/g, (_, index) => (index === '0' ? participantName : creatorName)));
}
