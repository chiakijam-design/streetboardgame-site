// 2026-12-22（広がりの直し）：答え終わりから作った人・まだ答えていない友達への案内の文（作った人の画面と理解度ボード）。
// back＝答えたあとに自分のクイズを作った人へ：クイズをくれた友達に送り返す。 resend＝1人以上が答えたあと：まだの友達にも送る。
// themes＝ほかのお題（お題ライブラリ）へのリンク。
// Machine translated; native-language review remains unverified, as for existing catalogs.
const rows = `ja|まずは、クイズをくれた友達に送り返してみよう。|もう答えてくれた友達がいます。まだの友達にも送ってみよう。|ほかのお題を見る
en|Start by sending it back to the friend who sent you a quiz.|Someone has already answered. Send it to friends who haven’t yet.|See other themes
es|Empieza por enviárselo a quien te mandó su cuestionario.|Ya hay respuestas. Envíalo también a quienes aún no han respondido.|Ver otros temas
fr|Commence par l’envoyer à l’ami qui t’a envoyé son quiz.|Quelqu’un a déjà répondu. Envoie-le aussi à ceux qui n’ont pas encore répondu.|Voir d’autres thèmes
de|Schick es zuerst der Person zurück, die dir ihr Quiz geschickt hat.|Es gibt schon Antworten. Schick es auch denen, die noch fehlen.|Andere Themen ansehen
it|Inizia rimandandolo a chi ti ha inviato il suo quiz.|Qualcuno ha già risposto. Invialo anche a chi non l’ha ancora fatto.|Vedi altri temi
pt|Comece enviando de volta para quem mandou o quiz para você.|Já há respostas. Envie também para quem ainda não respondeu.|Ver outros temas
ru|Сначала отправьте его тому, кто прислал вам свой тест.|Ответы уже есть. Отправьте и тем, кто ещё не ответил.|Другие темы
uk|Спочатку надішліть його тому, хто надіслав вам свій тест.|Відповіді вже є. Надішліть і тим, хто ще не відповів.|Інші теми
pl|Najpierw odeślij go osobie, która przysłała ci swój quiz.|Są już odpowiedzi. Wyślij też tym, którzy jeszcze nie odpowiedzieli.|Zobacz inne tematy
nl|Stuur hem eerst terug naar wie jou een quiz stuurde.|Er zijn al antwoorden. Stuur hem ook naar vrienden die nog niet meededen.|Andere thema's bekijken
sv|Börja med att skicka det till vännen som skickade sitt quiz till dig.|Någon har redan svarat. Skicka även till dem som inte har svarat än.|Se andra teman
da|Start med at sende den til vennen, der sendte dig sin quiz.|Der er allerede svar. Send den også til dem, der mangler.|Se andre temaer
no|Start med å sende den til vennen som sendte deg sin quiz.|Noen har allerede svart. Send den også til dem som ikke har svart ennå.|Se andre temaer
fi|Lähetä se ensin ystävälle, joka lähetti sinulle visansa.|Vastauksia on jo tullut. Lähetä myös niille, jotka eivät ole vielä vastanneet.|Katso muita aiheita
cs|Nejprve ho pošli zpět tomu, kdo ti poslal svůj kvíz.|Někdo už odpověděl. Pošli ho i těm, kdo ještě neodpověděli.|Zobrazit další témata
el|Στείλε το πρώτα πίσω στον φίλο που σου έστειλε το κουίζ του.|Υπάρχουν ήδη απαντήσεις. Στείλε το και σε όσους δεν έχουν απαντήσει.|Δες άλλα θέματα
ro|Începe prin a-l trimite înapoi prietenului care ți-a trimis testul lui.|Există deja răspunsuri. Trimite-l și celor care nu au răspuns încă.|Vezi alte teme
hu|Először küldd vissza annak, aki a saját kvízét küldte neked.|Már érkezett válasz. Küldd el azoknak is, akik még nem válaszoltak.|További témák
bg|Първо го изпрати на приятеля, който ти изпрати своя тест.|Вече има отговори. Изпрати го и на онези, които още не са отговорили.|Виж други теми
hr|Najprije ga pošalji natrag prijatelju koji ti je poslao svoj kviz.|Već ima odgovora. Pošalji ga i onima koji još nisu odgovorili.|Pogledaj druge teme
sk|Najprv ho pošli späť tomu, kto ti poslal svoj kvíz.|Niekto už odpovedal. Pošli ho aj tým, ktorí ešte neodpovedali.|Pozrieť ďalšie témy
tr|Önce sana testini gönderen arkadaşına geri gönder.|Yanıt verenler var. Henüz yanıtlamayan arkadaşlarına da gönder.|Diğer temalara bak
ar|ابدأ بإرساله إلى الصديق الذي أرسل إليك اختباره.|وصلت إجابات بالفعل. أرسله أيضًا إلى من لم يجب بعد.|عرض مواضيع أخرى
he|התחילו בשליחה חזרה לחבר ששלח לכם את החידון שלו.|כבר התקבלו תשובות. שלחו גם לחברים שעדיין לא ענו.|לנושאים נוספים
hi|पहले इसे उस दोस्त को भेजें जिसने आपको अपना क्विज़ भेजा था।|जवाब आ चुके हैं। जिन दोस्तों ने अभी जवाब नहीं दिया, उन्हें भी भेजें।|दूसरे विषय देखें
bn|প্রথমে সেই বন্ধুকে পাঠান, যিনি আপনাকে তাঁর কুইজ পাঠিয়েছিলেন।|উত্তর এসে গেছে। যাঁরা এখনও উত্তর দেননি, তাঁদেরও পাঠান।|অন্য বিষয় দেখুন
id|Mulailah dengan mengirimnya ke teman yang mengirimimu kuisnya.|Sudah ada yang menjawab. Kirim juga ke teman yang belum.|Lihat tema lain
ms|Mulakan dengan menghantarnya kepada rakan yang menghantar kuiznya kepada anda.|Sudah ada jawapan. Hantar juga kepada rakan yang belum menjawab.|Lihat tema lain
th|เริ่มจากส่งกลับไปให้เพื่อนที่ส่งควิซมาให้คุณ|มีเพื่อนตอบแล้ว ส่งให้เพื่อนที่ยังไม่ได้ตอบด้วยนะ|ดูหัวข้ออื่น
vi|Trước tiên, hãy gửi lại cho người bạn đã gửi câu đố cho bạn.|Đã có người trả lời. Hãy gửi cả cho những bạn chưa trả lời.|Xem chủ đề khác
ko|먼저 나에게 퀴즈를 보내 준 친구에게 보내 보세요.|이미 답한 친구가 있어요. 아직 답하지 않은 친구에게도 보내 보세요.|다른 주제 보기
zh-Hans|先发回给之前向你出题的朋友吧。|已经有朋友作答了。也发给还没作答的朋友吧。|查看其他主题
zh-Hant|先傳回給之前向你出題的朋友吧。|已經有朋友作答了。也傳給還沒作答的朋友吧。|查看其他主題`;

export const NEXT_QUIZ_COPY = Object.freeze(Object.fromEntries(rows.split('\n').map((row) => {
  const [locale, back, resend, themes] = row.split('|');
  return [locale, Object.freeze({ back, resend, themes })];
})));

export function nextQuizCopy(locale, key) {
  return NEXT_QUIZ_COPY[locale]?.[key] || NEXT_QUIZ_COPY.en[key];
}
