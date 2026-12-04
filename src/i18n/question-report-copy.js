// 2026-12-05（F1 Codex 05）：お題の通報の文。通報を受け付けても、すぐ非公開になるのは内容（個人情報など）や人数で
// サーバーが決めたときだけなので、確かめの文・受け付けの文・説明の文をそれに合わせる。
// Fixed UI copy only; machine translated, native-language review remains unverified (as for existing catalogs).
// 列：確かめ|受け付けた（まだ公開のまま）|ボタンの下の説明
const rows = `ja|このお題を運営に通報しますか？|通報を受け付けました。運営が確認します。|通報の内容によっては、確認が終わるまで公開ライブラリから非公開になります。
en|Report this question to the site team?|Thanks for your report. Our team will review it.|Depending on the report, the question may be hidden from the public library until it is reviewed.
es|¿Quieres denunciar esta pregunta al equipo del sitio?|Hemos recibido tu denuncia. El equipo la revisará.|Según el motivo, la pregunta puede ocultarse de la biblioteca pública hasta que se revise.
fr|Signaler cette question à l’équipe du site ?|Signalement reçu. L’équipe va l’examiner.|Selon le signalement, la question peut être masquée de la bibliothèque publique jusqu’à son examen.
de|Diese Frage dem Team melden?|Danke für deine Meldung. Das Team prüft sie.|Je nach Meldung wird die Frage bis zur Prüfung aus der öffentlichen Bibliothek ausgeblendet.
it|Vuoi segnalare questa domanda al team del sito?|Segnalazione ricevuta. Il team la esaminerà.|In base alla segnalazione, la domanda può essere nascosta dalla libreria pubblica fino alla verifica.
pt|Denunciar esta pergunta à equipe do site?|Recebemos sua denúncia. A equipe vai analisá-la.|Dependendo do motivo, a pergunta pode ficar oculta na biblioteca pública até ser analisada.
ru|Пожаловаться на этот вопрос команде сайта?|Жалоба принята. Команда её проверит.|В зависимости от жалобы вопрос может быть скрыт из общей библиотеки до проверки.
uk|Поскаржитися на це запитання команді сайту?|Скаргу прийнято. Команда її перевірить.|Залежно від скарги запитання може бути приховано із загальної бібліотеки до перевірки.
pl|Zgłosić to pytanie zespołowi strony?|Zgłoszenie przyjęte. Zespół je sprawdzi.|W zależności od zgłoszenia pytanie może zostać ukryte w publicznej bibliotece do czasu sprawdzenia.
nl|Deze vraag melden bij het team?|Bedankt voor je melding. Het team bekijkt hem.|Afhankelijk van de melding wordt de vraag tot de controle verborgen in de openbare bibliotheek.
sv|Anmäla den här frågan till webbplatsens team?|Tack för din anmälan. Teamet granskar den.|Beroende på anmälan kan frågan döljas i det offentliga biblioteket tills den har granskats.
da|Vil du anmelde dette spørgsmål til sidens team?|Tak for din anmeldelse. Teamet gennemgår den.|Afhængigt af anmeldelsen kan spørgsmålet blive skjult i det offentlige bibliotek, indtil det er gennemgået.
no|Vil du rapportere dette spørsmålet til nettstedets team?|Takk for rapporten. Teamet går gjennom den.|Avhengig av rapporten kan spørsmålet bli skjult i det offentlige biblioteket til det er gjennomgått.
fi|Ilmoitetaanko tästä kysymyksestä sivuston ylläpidolle?|Ilmoitus vastaanotettu. Ylläpito tarkistaa sen.|Ilmoituksen mukaan kysymys voidaan piilottaa julkisesta kirjastosta tarkistuksen ajaksi.
cs|Nahlásit tuto otázku týmu webu?|Hlášení jsme přijali. Tým ho zkontroluje.|Podle hlášení může být otázka do kontroly skryta z veřejné knihovny.
el|Αναφορά αυτής της ερώτησης στην ομάδα του ιστότοπου;|Η αναφορά σας ελήφθη. Η ομάδα θα την ελέγξει.|Ανάλογα με την αναφορά, η ερώτηση μπορεί να κρυφτεί από τη δημόσια βιβλιοθήκη μέχρι να ελεγχθεί.
ro|Raportezi această întrebare echipei site-ului?|Am primit raportul. Echipa îl va verifica.|În funcție de raport, întrebarea poate fi ascunsă din biblioteca publică până la verificare.
hu|Jelented ezt a kérdést az oldal csapatának?|Megkaptuk a jelentést. A csapat átnézi.|A jelentéstől függően a kérdés az ellenőrzésig rejtve lehet a nyilvános könyvtárban.
bg|Да докладвате ли този въпрос на екипа на сайта?|Сигналът е приет. Екипът ще го прегледа.|В зависимост от сигнала въпросът може да бъде скрит от публичната библиотека до проверката.
hr|Prijaviti ovo pitanje timu stranice?|Prijava je zaprimljena. Tim će je pregledati.|Ovisno o prijavi, pitanje može biti skriveno iz javne knjižnice dok se ne pregleda.
sk|Nahlásiť túto otázku tímu stránky?|Hlásenie sme prijali. Tím ho skontroluje.|Podľa hlásenia môže byť otázka do kontroly skrytá z verejnej knižnice.
tr|Bu soruyu site ekibine bildirmek istiyor musun?|Bildirimin alındı. Ekip inceleyecek.|Bildirime göre soru, incelenene kadar herkese açık kütüphaneden gizlenebilir.
ar|هل تريد الإبلاغ عن هذا السؤال إلى فريق الموقع؟|تم استلام بلاغك. سيراجعه الفريق.|بحسب البلاغ، قد يُخفى السؤال من المكتبة العامة حتى تتم مراجعته.
he|לדווח על השאלה הזו לצוות האתר?|הדיווח התקבל. הצוות יבדוק אותו.|בהתאם לדיווח, השאלה עשויה להיות מוסתרת מהספרייה הציבורית עד לבדיקה.
hi|क्या इस सवाल की शिकायत साइट टीम से करनी है?|आपकी शिकायत मिल गई। टीम इसकी जाँच करेगी।|शिकायत के आधार पर, जाँच पूरी होने तक यह सवाल सार्वजनिक लाइब्रेरी से छिपाया जा सकता है।
bn|এই প্রশ্নটি সাইটের টিমের কাছে রিপোর্ট করবেন?|আপনার রিপোর্ট পাওয়া গেছে। টিম এটি পর্যালোচনা করবে।|রিপোর্টের ধরন অনুযায়ী, পর্যালোচনা শেষ না হওয়া পর্যন্ত প্রশ্নটি পাবলিক লাইব্রেরি থেকে লুকানো থাকতে পারে।
id|Laporkan pertanyaan ini ke tim situs?|Laporanmu sudah diterima. Tim akan memeriksanya.|Tergantung laporannya, pertanyaan ini bisa disembunyikan dari pustaka publik sampai selesai diperiksa.
ms|Laporkan soalan ini kepada pasukan laman?|Laporan anda telah diterima. Pasukan akan menyemaknya.|Bergantung pada laporan, soalan ini mungkin disembunyikan daripada pustaka awam sehingga disemak.
th|ต้องการรายงานคำถามนี้ให้ทีมงานทราบไหม?|ได้รับรายงานแล้ว ทีมงานจะตรวจสอบ|ขึ้นอยู่กับรายงาน คำถามนี้อาจถูกซ่อนจากคลังสาธารณะจนกว่าจะตรวจสอบเสร็จ
vi|Báo cáo câu hỏi này cho đội ngũ trang web?|Đã nhận báo cáo của bạn. Đội ngũ sẽ xem xét.|Tùy nội dung báo cáo, câu hỏi có thể bị ẩn khỏi thư viện công khai cho đến khi được xem xét.
ko|이 질문을 운영팀에 신고할까요?|신고가 접수되었습니다. 운영팀이 확인합니다.|신고 내용에 따라 확인이 끝날 때까지 공개 라이브러리에서 숨겨질 수 있습니다.
zh-Hans|要向网站团队举报这个题目吗？|已收到举报。团队会进行确认。|根据举报内容，该题目在确认完成前可能会从公开题库中隐藏。
zh-Hant|要向網站團隊檢舉這個題目嗎？|已收到檢舉。團隊會進行確認。|依檢舉內容，此題目在確認完成前可能會從公開題庫中隱藏。`;

const TABLE = Object.freeze(Object.fromEntries(rows.split('\n').map((row) => {
  const [locale, confirm, received, notice] = row.split('|');
  return [locale, Object.freeze({ confirm, received, notice })];
})));

export function questionReportCopy(locale, key) {
  return (TABLE[locale] || TABLE.en)[key];
}

export const QUESTION_REPORT_COPY_LOCALES = Object.freeze(Object.keys(TABLE));
