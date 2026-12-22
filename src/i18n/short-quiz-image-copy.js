// 2026-12-22（見直し ③25）：10問未満のクイズの結果画像のコメント。前は1行だけで、枠の下が大きく空いていた。
// 点数の称号の文は10問のときのものなので使わず、点数によらない文を並べる。間の1行は challengeCopy の 'talk'（理由を聞いて、もっと話そう。）。
// Machine translated; native-language review remains unverified, as for existing catalogs.
import { challengeCopy } from './challenge-copy.js';

const rows = `ja|短いクイズでも、\\n意外な一面は見えてくる。|次は問題を足して、もう一回！
en|Even a short quiz\\ncan show a side you didn’t know.|Add more questions next time!
es|Hasta un quiz corto puede mostrar un lado que no conocías.|¡La próxima vez, añade más preguntas!
fr|Même un petit quiz peut révéler une facette inattendue.|La prochaine fois, ajoute des questions !
de|Auch ein kurzes Quiz kann eine neue Seite zeigen.|Nimm nächstes Mal mehr Fragen dazu!
it|Anche un quiz breve può mostrare un lato inatteso.|La prossima volta aggiungi altre domande!
pt|Até um quiz curto pode mostrar um lado que você não conhecia.|Na próxima, coloque mais perguntas!
ru|Даже короткий тест может открыть новую сторону человека.|В следующий раз добавь больше вопросов!
uk|Навіть короткий тест може відкрити нову сторону людини.|Наступного разу додай більше запитань!
pl|Nawet krótki quiz może pokazać nieznaną stronę.|Następnym razem dodaj więcej pytań!
nl|Ook een korte quiz kan een onbekende kant laten zien.|Voeg de volgende keer meer vragen toe!
sv|Även ett kort quiz kan visa en ny sida.|Lägg till fler frågor nästa gång!
da|Selv en kort quiz kan vise en ny side.|Tilføj flere spørgsmål næste gang!
no|Selv en kort quiz kan vise en ny side.|Legg til flere spørsmål neste gang!
fi|Lyhytkin visa voi paljastaa uuden puolen.|Lisää ensi kerralla enemmän kysymyksiä!
cs|I krátký kvíz může ukázat neznámou stránku.|Příště přidej víc otázek!
el|Ακόμη κι ένα σύντομο κουίζ μπορεί να δείξει μια άγνωστη πλευρά.|Την επόμενη φορά πρόσθεσε κι άλλες ερωτήσεις!
ro|Chiar și un quiz scurt poate arăta o latură necunoscută.|Data viitoare adaugă mai multe întrebări!
hu|Egy rövid kvíz is megmutathat egy ismeretlen oldalt.|Legközelebb tegyél bele több kérdést!
bg|Дори кратък тест може да покаже непозната страна.|Следващия път добави още въпроси!
hr|I kratak kviz može pokazati nepoznatu stranu.|Sljedeći put dodaj više pitanja!
sk|Aj krátky kvíz môže ukázať neznámu stránku.|Nabudúce pridaj viac otázok!
tr|Kısa bir test bile bilmediğin bir yönü gösterebilir.|Bir dahaki sefere daha çok soru ekle!
ar|حتى الاختبار القصير قد يكشف جانبًا لم تكن تعرفه.|أضف أسئلة أكثر في المرة القادمة!
he|גם חידון קצר יכול לחשוף צד שלא הכרתם.|בפעם הבאה הוסיפו עוד שאלות!
hi|छोटा क्विज़ भी कोई अनजाना पहलू दिखा सकता है।|अगली बार और सवाल जोड़ें!
bn|ছোট কুইজও অজানা একটা দিক দেখাতে পারে।|পরের বার আরও প্রশ্ন যোগ করুন!
id|Kuis singkat pun bisa menunjukkan sisi yang belum kamu tahu.|Lain kali tambahkan lebih banyak pertanyaan!
ms|Kuiz pendek pun boleh menunjukkan sisi yang belum diketahui.|Lain kali tambah lebih banyak soalan!
th|ควิซสั้น ๆ ก็เผยมุมที่ไม่เคยรู้ได้|ครั้งหน้าลองเพิ่มคำถามอีกนะ!
vi|Câu đố ngắn cũng có thể hé lộ một khía cạnh bất ngờ.|Lần sau hãy thêm nhiều câu hỏi hơn!
ko|짧은 퀴즈로도 몰랐던 모습이 보여요.|다음에는 문제를 더 넣어 봐요!
zh-Hans|再短的测验，也能看到意外的一面。|下次多加几道题吧！
zh-Hant|再短的測驗，也能看到意外的一面。|下次多加幾道題吧！`;

export const SHORT_QUIZ_IMAGE_COPY = Object.freeze(Object.fromEntries(rows.split('\n').map((row) => {
  const [locale, first, last] = row.split('|');
  return [locale, Object.freeze([first.replace(/\\n/g, '\n'), last])];
})));

// 日英は4行の改行つき、ほかの言語は1つの文（絵を描くところで行に分ける）
export function shortQuizImageMessage(locale) {
  const [first, last] = SHORT_QUIZ_IMAGE_COPY[locale] || SHORT_QUIZ_IMAGE_COPY.en;
  return [first, challengeCopy(locale, 'talk'), last].join(locale === 'ja' || locale === 'en' ? '\n' : ' ');
}
