// 2026-12-04（作り直し W1）：_worker.js の中にあった、説明ページ（遊び方・About・製品版）の題・説明・OGP・よくある質問。
// 中身は移しただけで変えていない（前は1回ごとに作っていた同じ値を、1つの定数にした）。
import { BOARD_COPY } from '../i18n/challenge-board-copy.js';
import { CANONICAL_ORIGIN } from './page-meta.js';

export const INFO_PAGES = {
  '/challenge-guide': {
    // 2026-11-27（Codex 見直し 11/26 ②-5）：検索結果の題で、このページでできること（作り方・答え方）が分かるようにする
    title: '自分クイズの作り方・答え方｜わたし理解度診断',
    description: '「わたし理解度診断」の作り方と遊び方。問題の選び方、URL・QRコードの送り方、答え合わせレポートの見方を紹介します。',
    url: CANONICAL_ORIGIN + '/challenge-guide',
    ogTitle: 'みんなに挑戦してもらう｜わたし理解度診断',
    ogImage: CANONICAL_ORIGIN + '/assets/ogp-challenge-v4.jpg?v=20261115-jpg',
    imageWidth: 1200,
    imageHeight: 630,
    imageAlt: 'わたし理解度診断｜私のこと、ちゃんと分かってるよね？｜当てるより、話すための1〜10問。',
    pageId: CANONICAL_ORIGIN + '/challenge-guide#webpage',
    noscriptTitle: 'みんなに挑戦してもらう｜1〜10問クイズの遊び方',
    noscriptBody: '自分が先に1〜10問へ回答し、発行された専用URLを参加者へ送ると、最大500人があなたの答えを予想できます。',
    // 画面の「よくある質問」と同じ6問・同じ文（2026-11-16）。
    faq: [
      {
        question: 'どうやって理解度診断を作りますか？',
        answer: '共通のお題から1問ずつ選び、自分の正解を登録して1〜10問を完成させます。問題文と5つの選択肢は編集でき、自分で問題を作ることもできます。',
      },
      {
        question: '何人まで挑戦できますか？',
        answer: '1つの理解度診断へ最大500人まで参加できます。回答する人は、届いた参加URLから自分のスマホで1〜10問へ回答します。',
      },
      {
        question: '無料で遊べますか？',
        answer: 'クイズ作成、参加URL・QRコードの共有、1〜10問の答え合わせ、答え合わせレポートを無料で利用できます。',
      },
      {
        question: '点数は必ず公開されますか？',
        answer: BOARD_COPY.ja.notice,
      },
      {
        question: 'スマホ以外でも遊べますか？',
        answer: 'パソコンやタブレットのブラウザーでも遊べます。アプリのインストールや会員登録は必要ありません。',
      },
      {
        question: 'クイズはいつまで遊べますか？',
        answer: '作成から30日たつと、クイズと参加情報は自動で削除されます。',
      },
    ],
  },
  '/about': {
    title: 'About｜わたし理解度診断・私のこと、ちゃんと分かってるよね？',
    description: '「わたし理解度診断」のコンセプトと大切にしていること、理解度ボードのしくみ、感想・お問い合わせの送り方を紹介します。',
    url: CANONICAL_ORIGIN + '/about',
    ogTitle: 'About｜わたし理解度診断',
    imageAlt: 'わたし理解度診断「私のこと、ちゃんと分かってるよね？」',
    pageId: CANONICAL_ORIGIN + '/about#webpage',
    noscriptTitle: 'About｜わたし理解度診断',
    noscriptBody: '「わたし理解度診断」のコンセプトと大切にしていること、理解度ボードのしくみ、感想・お問い合わせの送り方を紹介します。',
  },
  '/product': {
    title: '製品版｜私のこと、ちゃんと分かってるよね？',
    description: 'Amazonで販売中のカードゲーム版「私のこと、ちゃんと分かってるよね？」を紹介するページです。54問入りで、集まりや旅行、おうち時間でも遊べます。',
    url: CANONICAL_ORIGIN + '/product',
    ogTitle: '製品版｜私のこと、ちゃんと分かってるよね？',
    imageAlt: 'ボードゲーム版 私のこと、ちゃんと分かってるよね？',
    pageId: CANONICAL_ORIGIN + '/product#webpage',
    preloadImage: '/assets/product/board-game-package-photo.webp',
    noscriptTitle: '製品版｜私のこと、ちゃんと分かってるよね？',
    noscriptBody: 'Amazonで販売中のカードゲーム版「私のこと、ちゃんと分かってるよね？」を紹介するページです。54問入りで、集まりや旅行、おうち時間でも遊べます。',
  },
};
