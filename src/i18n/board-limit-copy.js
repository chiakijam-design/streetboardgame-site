// 2026-12-22（参加の上限を500人に）：人数の多いクイズの順位と、作った人の画面の「続きを見る」。
// 数は「上位100 / 全体500」の形にして、単数・複数の言い方に左右されないようにする。
// shown＝順位の一部だけを見せているとき。 self＝見ている人が、見せている行より下にいるときの見出し。 more＝続きを見る（残りの数）。
// Machine translated; native-language review remains unverified, as for existing catalogs.
const rows = `ja|上位{shown}人を表示しています（全体{total}人）。|あなたの順位|続きを見る（残り{rest}人）
en|Showing the top {shown} of {total}.|Your rank|Show more ({rest} left)
es|Mostrando los primeros {shown} de {total}.|Tu puesto|Ver más (quedan {rest})
fr|Affichage des {shown} premiers sur {total}.|Ton rang|Voir plus (reste : {rest})
de|Die besten {shown} von {total} werden angezeigt.|Dein Platz|Mehr anzeigen (noch {rest})
it|Mostrati i primi {shown} su {total}.|La tua posizione|Mostra altri (ancora {rest})
pt|Mostrando os primeiros {shown} de {total}.|Sua posição|Ver mais (faltam {rest})
ru|Показаны лучшие {shown} из {total}.|Ваше место|Показать ещё (осталось: {rest})
uk|Показано найкращі {shown} з {total}.|Ваше місце|Показати ще (залишилось: {rest})
pl|Pokazano najlepsze {shown} z {total}.|Twoje miejsce|Pokaż więcej (pozostało: {rest})
nl|De beste {shown} van {total} worden getoond.|Jouw plaats|Meer tonen (nog {rest})
sv|Visar de {shown} bästa av {total}.|Din placering|Visa fler ({rest} kvar)
da|Viser de {shown} bedste af {total}.|Din placering|Vis flere ({rest} tilbage)
no|Viser de {shown} beste av {total}.|Din plassering|Vis flere ({rest} igjen)
fi|Näytetään parhaat {shown} / {total}.|Sijoituksesi|Näytä lisää (jäljellä {rest})
cs|Zobrazeno nejlepších {shown} z {total}.|Tvoje pořadí|Zobrazit další (zbývá: {rest})
el|Εμφανίζονται οι πρώτοι {shown} από {total}.|Η θέση σου|Δες περισσότερα (απομένουν {rest})
ro|Se afișează primii {shown} din {total}.|Locul tău|Vezi mai mult (au rămas: {rest})
hu|Az első {shown} látható, összesen: {total}.|A helyezésed|Továbbiak (még {rest})
bg|Показани са първите {shown} от {total}.|Твоето място|Покажи още (остават: {rest})
hr|Prikazano je najboljih {shown} od {total}.|Tvoje mjesto|Prikaži više (preostalo: {rest})
sk|Zobrazených najlepších {shown} z {total}.|Tvoje poradie|Zobraziť ďalšie (zostáva: {rest})
tr|Toplam {total} içinden ilk {shown} gösteriliyor.|Sıran|Devamını gör (kalan: {rest})
ar|يتم عرض أفضل {shown} من أصل {total}.|ترتيبك|عرض المزيد (المتبقي: {rest})
he|מוצגים {shown} הראשונים מתוך {total}.|המקום שלך|הצגת עוד (נותרו: {rest})
hi|{total} में से शीर्ष {shown} दिखाए जा रहे हैं।|आपका स्थान|और देखें (बाकी: {rest})
bn|{total} জনের মধ্যে প্রথম {shown} জনকে দেখানো হচ্ছে।|আপনার স্থান|আরও দেখুন (বাকি: {rest})
id|Menampilkan {shown} teratas dari {total}.|Peringkatmu|Lihat lainnya (sisa {rest})
ms|Memaparkan {shown} teratas daripada {total}.|Kedudukan anda|Lihat lagi (baki {rest})
th|แสดง {shown} อันดับแรกจากทั้งหมด {total} คน|อันดับของคุณ|ดูเพิ่มเติม (เหลือ {rest} คน)
vi|Đang hiển thị {shown} người đứng đầu trong tổng số {total}.|Thứ hạng của bạn|Xem thêm (còn {rest})
ko|전체 {total}명 중 상위 {shown}명을 표시합니다.|내 순위|더 보기 (남은 인원 {rest}명)
zh-Hans|显示前{shown}名（共{total}人）。|你的排名|查看更多（剩余{rest}人）
zh-Hant|顯示前{shown}名（共{total}人）。|你的排名|查看更多（剩餘{rest}人）`;

export const BOARD_LIMIT_COPY = Object.freeze(Object.fromEntries(rows.split('\n').map((row) => {
  const [locale, shown, self, more] = row.split('|');
  return [locale, Object.freeze({ shown, self, more })];
})));

export function boardLimitCopy(locale, key, values = {}) {
  return (BOARD_LIMIT_COPY[locale] || BOARD_LIMIT_COPY.en)[key]
    .replace(/\{(shown|total|rest)\}/g, (_, name) => String(Math.trunc(Number(values[name]) || 0)));
}
