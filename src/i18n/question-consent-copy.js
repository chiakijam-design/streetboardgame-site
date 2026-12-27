// 2026-12-05（F1 Codex 15）：クイズ全体の「友達や他の人も使えるようにする」の説明。
// 自分で作った・編集した問題は、その問題の欄で選んだときだけ送る（初期はオフ）。全体の印が効くのは、
// 「私のことも当ててみて」で引き継いだクイズにある、お題ライブラリにない問題だけ。初期状態はONのまま（本人の決定 2026-11-15）。
// 2026-12-05（本人 OK）：スマホで1〜2文字だけの行や語の途中の改行が出ないよう短くした。日本語は句ごとに区切り、
// 句の中では改行しない（区切りのところだけで折り返す）。
// Fixed UI copy only; machine translated, native-language review remains unverified (as for existing catalogs).
const JA_PHRASES = Object.freeze([
  '初期状態はONです。', 'ONのままなら、', '引き継いだクイズの', 'ライブラリにない問題を', '運営へ送ります。',
  '自作・編集した問題は、', '問題ごとに選んだときだけ', '送ります。', '外してもクイズは作れます。',
]);

const rows = `en|On by default. When on, questions from a quiz you took over that are not in the library are sent to the team. Questions you write or edit are sent only if you choose so for each one. You can turn it off and still make your quiz.
es|Activado por defecto. Si está activado, las preguntas de un cuestionario que continuaste y que no están en la biblioteca se envían al equipo. Las que escribes o editas solo se envían si lo eliges en cada una. Puedes desactivarlo y crear tu cuestionario.
fr|Activé par défaut. S’il est activé, les questions d’un quiz repris absentes de la bibliothèque sont envoyées à l’équipe. Celles que vous écrivez ou modifiez ne le sont que si vous le choisissez pour chacune. Vous pouvez le désactiver et créer votre quiz.
de|Standardmäßig an. Wenn an, gehen Fragen aus einem übernommenen Quiz, die nicht in der Bibliothek sind, an das Team. Eigene oder bearbeitete Fragen nur, wenn du es pro Frage wählst. Du kannst es ausschalten und trotzdem dein Quiz erstellen.
it|Attivo per impostazione predefinita. Se attivo, le domande di un quiz ripreso che non sono nella libreria vengono inviate al team. Quelle che scrivi o modifichi solo se lo scegli per ciascuna. Puoi disattivarlo e creare comunque il quiz.
pt|Ativado por padrão. Se ativado, as perguntas de um quiz que você continuou e que não estão na biblioteca são enviadas à equipe. As que você escreve ou edita só são enviadas se você escolher em cada uma. Você pode desativar e criar o quiz mesmo assim.
ru|По умолчанию включено. Если включено, вопросы из перенятого теста, которых нет в библиотеке, отправляются команде. Ваши и изменённые вопросы — только если вы выберете это для каждого. Можно выключить и всё равно создать тест.
uk|Типово увімкнено. Якщо увімкнено, запитання з перейнятого тесту, яких немає в бібліотеці, надсилаються команді. Ваші та змінені запитання — лише якщо ви оберете це для кожного. Можна вимкнути й однаково створити тест.
pl|Domyślnie włączone. Gdy włączone, pytania z przejętego quizu, których nie ma w bibliotece, trafiają do zespołu. Twoje lub edytowane pytania tylko wtedy, gdy wybierzesz to przy każdym. Możesz to wyłączyć i nadal utworzyć quiz.
nl|Standaard aan. Als het aan staat, gaan vragen uit een overgenomen quiz die niet in de bibliotheek staan naar het team. Eigen of bewerkte vragen alleen als je dat per vraag kiest. Je kunt het uitzetten en toch je quiz maken.
sv|På som standard. När det är på skickas frågor från ett övertaget quiz som inte finns i biblioteket till teamet. Egna eller redigerade frågor bara om du väljer det för varje fråga. Du kan stänga av det och ändå skapa ditt quiz.
da|Slået til som standard. Når det er slået til, sendes spørgsmål fra en overtaget quiz, som ikke er i biblioteket, til teamet. Egne eller redigerede spørgsmål kun, hvis du vælger det for hvert spørgsmål. Du kan slå det fra og stadig lave din quiz.
no|På som standard. Når det er på, sendes spørsmål fra en overtatt quiz som ikke er i biblioteket, til teamet. Egne eller redigerte spørsmål bare hvis du velger det for hvert spørsmål. Du kan slå det av og likevel lage quizen.
fi|Oletuksena päällä. Kun päällä, jatketun visan kysymykset, joita ei ole kirjastossa, lähetetään ylläpidolle. Omat tai muokatut kysymykset vain, jos valitset sen kysymyskohtaisesti. Voit poistaa sen ja luoda visan silti.
cs|Ve výchozím stavu zapnuto. Když je zapnuto, otázky z převzatého kvízu, které nejsou v knihovně, se pošlou týmu. Vlastní nebo upravené otázky jen tehdy, když to zvolíte u každé. Můžete to vypnout a kvíz přesto vytvořit.
el|Ενεργό από προεπιλογή. Όταν είναι ενεργό, οι ερωτήσεις ενός κουίζ που συνεχίσατε και δεν υπάρχουν στη βιβλιοθήκη στέλνονται στην ομάδα. Οι δικές σας ή επεξεργασμένες μόνο αν το επιλέξετε σε καθεμία. Μπορείτε να το απενεργοποιήσετε και να φτιάξετε το κουίζ.
ro|Activat implicit. Când e activat, întrebările dintr-un quiz preluat care nu sunt în bibliotecă sunt trimise echipei. Cele scrise sau editate de tine doar dacă alegi asta la fiecare. Îl poți dezactiva și tot poți crea quizul.
hu|Alapból bekapcsolva. Ha be van kapcsolva, az átvett kvíz azon kérdései, amelyek nincsenek a tárban, a csapathoz kerülnek. A saját vagy szerkesztett kérdések csak akkor, ha kérdésenként ezt választod. Kikapcsolhatod, és így is elkészítheted a kvízt.
bg|Включено по подразбиране. Когато е включено, въпросите от поет тест, които ги няма в библиотеката, се изпращат на екипа. Вашите или редактирани въпроси — само ако изберете това за всеки. Можете да го изключите и пак да създадете теста.
hr|Zadano uključeno. Kad je uključeno, pitanja iz preuzetog kviza kojih nema u knjižnici šalju se timu. Vlastita ili uređena pitanja samo ako to odabereš kod svakog. Možeš ga isključiti i svejedno izraditi kviz.
sk|Predvolene zapnuté. Keď je zapnuté, otázky z prevzatého kvízu, ktoré nie sú v knižnici, sa pošlú tímu. Vlastné alebo upravené otázky len vtedy, keď to zvolíte pri každej. Môžete to vypnúť a kvíz aj tak vytvoriť.
tr|Varsayılan olarak açık. Açıkken, devraldığın testte olup kütüphanede bulunmayan sorular ekibe gönderilir. Kendi yazdığın veya düzenlediğin sorular yalnızca her biri için seçersen gönderilir. Kapatıp yine de testini oluşturabilirsin.
ar|مفعّل افتراضيًا. عند تفعيله، تُرسل أسئلة الاختبار الذي أكملته وغير الموجودة في المكتبة إلى الفريق. أما أسئلتك أو التي عدّلتها فلا تُرسل إلا إذا اخترت ذلك لكل سؤال. يمكنك إيقافه وإنشاء اختبارك مع ذلك.
he|מופעל כברירת מחדל. כשהוא מופעל, שאלות מחידון שהמשכת שאינן בספרייה נשלחות לצוות. שאלות שכתבת או ערכת נשלחות רק אם בחרת בכך בכל שאלה. אפשר לכבות ועדיין ליצור את החידון.
hi|यह शुरू से चालू रहता है। चालू रहने पर, आगे बढ़ाए गए क्विज़ के वे सवाल जो लाइब्रेरी में नहीं हैं, टीम को भेजे जाते हैं। आपके लिखे या बदले सवाल तभी भेजे जाते हैं जब आप हर सवाल पर चुनें। बंद करके भी क्विज़ बना सकते हैं।
bn|এটি শুরু থেকে চালু থাকে। চালু থাকলে, এগিয়ে নেওয়া কুইজের যে প্রশ্নগুলো লাইব্রেরিতে নেই সেগুলো টিমের কাছে যায়। আপনার লেখা বা সম্পাদিত প্রশ্ন শুধু প্রতিটিতে বেছে নিলে যায়। বন্ধ করেও কুইজ তৈরি করা যায়।
id|Aktif secara bawaan. Jika aktif, pertanyaan dari kuis yang kamu lanjutkan yang tidak ada di pustaka dikirim ke tim. Pertanyaan buatan atau ubahanmu hanya dikirim jika kamu memilihnya di tiap pertanyaan. Kamu bisa mematikannya dan tetap membuat kuis.
ms|Hidup secara lalai. Apabila hidup, soalan daripada kuiz yang anda sambung yang tiada dalam pustaka dihantar kepada pasukan. Soalan yang anda tulis atau sunting hanya dihantar jika anda memilihnya bagi setiap soalan. Anda boleh mematikannya dan masih mencipta kuiz.
th|ค่าเริ่มต้นคือเปิด เมื่อเปิดไว้ คำถามจากควิซที่รับต่อมาซึ่งไม่มีในคลังจะถูกส่งให้ทีมงาน คำถามที่คุณเขียนหรือแก้ไขจะส่งเฉพาะเมื่อเลือกในแต่ละข้อ ปิดได้และยังสร้างควิซได้
vi|Mặc định bật. Khi bật, câu hỏi trong quiz bạn tiếp nhận mà không có trong thư viện sẽ được gửi cho đội ngũ. Câu hỏi bạn tự viết hoặc sửa chỉ được gửi nếu bạn chọn ở từng câu. Bạn có thể tắt mà vẫn tạo được quiz.
ko|기본으로 켜져 있습니다. 켜 두면 이어받은 퀴즈 중 라이브러리에 없는 질문을 운영팀에 보냅니다. 직접 만들거나 편집한 질문은 질문마다 선택했을 때만 보냅니다. 꺼도 퀴즈를 만들 수 있습니다.
zh-Hans|默认开启。开启时，接手的测验中不在题库里的题目会发送给团队。你写的或编辑过的题目，只有逐题选择时才会发送。关闭后也能创建测验。
zh-Hant|預設為開啟。開啟時，接手的測驗中不在題庫裡的題目會傳送給團隊。你寫的或編輯過的題目，只有逐題選擇時才會傳送。關閉後也能建立測驗。`;

const TABLE = Object.freeze(Object.fromEntries([
  ['ja', JA_PHRASES.join('')],
  ...rows.split('\n').map((row) => {
    const index = row.indexOf('|');
    return [row.slice(0, index), row.slice(index + 1)];
  }),
]));

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

export function generalConsentCopy(locale) {
  return TABLE[locale] || TABLE.en;
}

// 画面に入れる HTML。日本語は句ごとに inline-block で区切る（句の中で改行しない）。
export function generalConsentHtml(locale) {
  if (locale === 'ja') return JA_PHRASES.map((phrase) => `<span style="display:inline-block">${escapeHtml(phrase)}</span>`).join('');
  return escapeHtml(generalConsentCopy(locale));
}

export const GENERAL_CONSENT_COPY_LOCALES = Object.freeze(Object.keys(TABLE));
export const GENERAL_CONSENT_JA_PHRASES = JA_PHRASES;

// 2026-12-05（本人 OK）：同じ欄の見出しと注意の文も、日本語は句ごとに区切る（375px で「する」だけの行や
// 「審査対／象です」のような語の途中の改行が出ていた）。ほかの言語は今までどおりの1つの文（画面の訳で置き換わる）。
const JA_PHRASE_TABLE = Object.freeze({
  // 2026-12-22（見直し ③5）：文節で折れない iPhone でも、見出しが語の途中や1〜2文字で折れないように
  'みんなに挑戦してもらうクイズを作る': ['みんなに', '挑戦してもらう', 'クイズを作る'],
  'この結果、友達に伝えよう': ['この結果、', '友達に伝えよう'],
  '理解度診断ができました': ['理解度診断が', 'できました'],
  'まずは、クイズをくれた友達に送り返してみよう。': ['まずは、', 'クイズをくれた友達に', '送り返してみよう。'],
  'もう答えてくれた友達がいます。まだの友達にも送ってみよう。': ['もう答えてくれた友達がいます。', 'まだの友達にも送ってみよう。'],
  '参加受付は終了しました': ['参加受付は', '終了しました'],
  'クイズを開けませんでした': ['クイズを', '開けませんでした'],
  'このクイズを友達や他の人も使えるようにする': ['このクイズを', '友達や他の人も', '使えるようにする'],
  '送信した内容は運営が編集し、他の利用者へ公開する可能性があります。': ['送信した内容は', '運営が編集し、', '他の利用者へ', '公開する可能性があります。'],
  '性的内容、いじめ、容姿攻撃、差別表現は審査対象です。': ['性的内容、', 'いじめ、', '容姿攻撃、', '差別表現は', '審査対象です。'],
});

// 句ごとに区切った見出しは、読み上げが間に空白を入れるので、見出しの名前は区切りなしの文にする。
export function jaPhraseLabel(locale, text) {
  const html = jaPhraseHtml(locale, text);
  return html.startsWith('<span') ? ` aria-label="${escapeHtml(text)}"` : '';
}

export function jaPhraseHtml(locale, text) {
  const invite = 'さんからの挑戦';
  const phrases = JA_PHRASE_TABLE[text] || (String(text).endsWith(invite) && [text.slice(0, -invite.length), invite]);
  if (locale !== 'ja' || !phrases || phrases.join('') !== text) return escapeHtml(text);
  // 2026-12-28：名前は幅より長いときだけ途中で折る（区切りのない12文字の名前が画面の右で切れ、ページが横に動いていた）
  // ひらがなだけ・カタカナだけ・英数字だけの名前は語の区切りがないので、最後の1〜2文字だけが次の行に残らないよう、2行の長さをそろえる
  const wrap = (phrase) => (JA_PHRASE_TABLE[text] ? '' : `;max-width:100%;overflow-wrap:anywhere${/^(?:[ぁ-んー]+|[ァ-ヶー]+|[\x21-\x7e]+)$/.test(phrase) && phrase !== invite ? ';word-break:break-all;text-wrap:balance' : ''}`);
  return phrases.map((phrase) => `<span style="display:inline-block${wrap(phrase)}">${escapeHtml(phrase)}</span>`).join('');
}
