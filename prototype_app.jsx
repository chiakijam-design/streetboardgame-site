import { BOARD_GAME_PRODUCT } from './src/product/config.js';
import { renderNotebookQuestionCard } from './src/challenge/question-card.js';
import { startCreatorGame } from './src/home/start.js';
import { clipText } from './src/challenge/name.js';
import { isEnglish, localizeDom } from './src/i18n/runtime.js';
import { BOARD_COPY } from './src/i18n/challenge-board-copy.js';

const { useEffect, useState } = React;

const theme = {
  pink: '#EC4F88',
  pinkDeep: '#D63A75',
  cyan: '#5BD4E8',
  yellow: '#FFE26B',
  black: '#1A1A1A',
  white: '#FFFFFF',
  cream: '#FFF8F1',
  display: '"Noto Sans JP", sans-serif',
  body: '"Noto Sans JP", sans-serif',
  caption: '"Noto Sans JP", sans-serif',
};

function App() {
  const requested = window.__INITIAL_SCREEN || 'top';
  const screen = ['top', 'challengePage', 'about', 'product'].includes(requested) ? requested : 'top';
  window.__INITIAL_SCREEN = null;

  useEffect(() => {
    window.scrollTo(0, 0);
    if (screen !== 'about' || !window.__SCROLL_TO_CONTACT) return;
    window.__SCROLL_TO_CONTACT = false;
    requestAnimationFrame(() => document.getElementById('contact-section')?.scrollIntoView());
  }, [screen]);

  if (screen === 'challengePage') return <ChallengeGuide />;
  if (screen === 'about') return <AboutPage />;
  if (screen === 'product') return <ProductPage />;
  return <TopPage />;
}

export function TopPage() {
  const [creatorName, setCreatorName] = useState('');
  const [error, setError] = useState('');

  const start = (mode) => {
    const message = startCreatorGame(mode, creatorName);
    setError(message);
    // Move to the name field so the message is not missed on phones.
    if (message) document.getElementById('top-creator-name')?.focus();
  };

  return (
    <main aria-labelledby="site-title" style={pageStyle()}>
      <Decor />
      <SiteMenu />
      <h1 id="site-title" style={srOnly()}>
        わたし理解度診断｜私のこと、ちゃんと分かってるよね？
      </h1>
      <section style={{ padding: '50px 20px 20px', textAlign: 'center', position: 'relative', zIndex: 1 }}>
        <Pill>わたし理解度診断</Pill>
        <div data-testid="top-title-lockup" style={{ margin: '26px auto 0', position: 'relative', width: 'fit-content', maxWidth: '100%' }}>
          <TitleSpark style={{ top: 7, left: 4, width: 19, color: theme.yellow }} />
          <TitleSpark style={{ top: 58, right: 8, width: 25, color: theme.cream }} />
          <Logo>私のこと、</Logo>
          <Logo accent>ちゃんと</Logo>
          <Logo>分かってるよね？</Logo>
        </div>
        <p style={{ margin: '14px 0 0', color: theme.white, opacity: .85, fontFamily: theme.caption, fontSize: 10, letterSpacing: '.2em' }}>
          STREET BOARD GAME / vol.01
        </p>
      </section>

      <form onSubmit={(event) => { event.preventDefault(); start('challenge'); }} data-testid="top-start-form" style={{
        display: 'grid',
        gap: 10,
        margin: '0 24px 18px',
        padding: '14px 16px 12px',
        position: 'relative',
        zIndex: 1,
        background: '#FFEAF1',
        color: theme.black,
        border: `3px solid ${theme.black}`,
        borderRadius: 18,
        boxShadow: `5px 5px 0 ${theme.pinkDeep}`,
      }}>
        <label htmlFor="top-creator-name" style={{ fontSize: 12, fontWeight: 900 }}>
          あなたの名前（12文字まで）
        </label>
        <input
          id="top-creator-name"
          value={creatorName}
          maxLength={12}
          autoComplete="nickname"
          placeholder="例：ちあき"
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={error ? 'top-name-error' : undefined}
          onChange={(event) => { setCreatorName(clipText(event.target.value, 12)); setError(''); }}
          style={inputStyle()}
        />
        {error && <p id="top-name-error" role="alert" style={{ margin: 0, color: '#B81745', fontSize: 12, fontWeight: 900 }}>{error}</p>}
        <div data-testid="top-mode-pillars" style={{
          display: 'grid',
          gap: 10,
          marginTop: 8,
        }}>
          <button type="submit" aria-label="わたし理解度診断を作る" style={primaryButton()}>
            わたし理解度診断を作る
            <span aria-hidden="true">▶</span>
          </button>
          <p style={{
            margin: '-2px 0 2px',
            textAlign: 'center',
            fontSize: 12,
            fontWeight: 800,
            lineHeight: 1.5,
          }}>
            URLを送って、好きな時間に回答
          </p>

        </div>
      </form>

      <div data-testid="top-character-visual" style={{
        minHeight: 315,
        padding: '4px 14px 20px',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        position: 'relative',
        zIndex: 1,
      }}>
        {/* 2026-12-31：絵の透明な所が左のカードにかぶさるので、押したのは下のカードへ通す */}
        <div style={{ width: '42%', maxWidth: 210, marginRight: -42, zIndex: 2, pointerEvents: 'none' }}>
          <Girl
            variant="full"
            height={310}
            style={{ maxWidth: 'none' }}
            loading="eager"
            fetchPriority="high"
            alt="わたし理解度診断のメインキャラクター"
          />
        </div>
        <CommonCardStack />
      </div>

      <section data-testid="top-common-rules" aria-labelledby="rules-title" style={{
        margin: '0 24px 22px',
        padding: '18px 16px 16px',
        position: 'relative',
        zIndex: 1,
        background: 'linear-gradient(160deg, #FFD6E5 0%, #FFEAF1 100%)',
        color: theme.black,
        border: `3px solid ${theme.black}`,
        borderRadius: 18,
        boxShadow: `5px 5px 0 ${theme.pinkDeep}`,
      }}>
        <h2 id="rules-title" style={{
          margin: 0,
          textAlign: 'center',
          fontSize: 'clamp(14px, 4.2vw, 18px)',
          lineHeight: 1.5,
        }}>
          <span data-testid="top-rules-title-line" style={{ display: 'block', whiteSpace: 'nowrap' }}>
            あなたの「わたし理解度診断」を
          </span>
          <span data-testid="top-rules-title-line" style={{ display: 'block', whiteSpace: 'nowrap' }}>
            作って、みんなに挑戦してもらおう
          </span>
        </h2>
        <Rules />
      </section>

      {/* 2026-11-22（Gemini 見直し16）：右の空きに10問パックへの入口 */}
      <nav aria-label="ゲームシリーズの紹介ページ" style={{ padding: '4px 24px 0', position: 'relative', zIndex: 1 }}>
        <h2 id="top-guide-links-title" style={{ margin: '0 0 10px', color: theme.white, fontSize: 14 }}>まずはどんなゲームか知りたい</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 10 }}>
          <ModeLink href="/challenge-guide" icon="📣" title="みんなに挑戦してもらう" note="1〜10問・最大500人" />
          <ModeLink href="/challenge/library" icon="📚" title="人気の10問パック" note="お題ライブラリ" />
        </div>
      </nav>
      <p style={{ margin: '16px 24px 0', textAlign: 'center', position: 'relative', zIndex: 1 }}>
        <span data-testid="top-free-notice" style={{ color: theme.white, fontSize: 13, fontWeight: 800, lineHeight: 1.8 }}>
          クイズ作成・回答は無料です。
        </span>
      </p>
      <SiteFooter />
    </main>
  );
}

function Rules() {
  const steps = [
    '出題する問題を選ぶ・作る（1〜10問）',
    '自分の正解を選ぶ',
    'URL・QRコードで友達に問題を送信',
    '何問正解かでみんなの理解度を診断',
  ];
  const colors = [theme.cyan, theme.pink, theme.yellow, theme.white];
  return (
    <ol style={{ display: 'grid', gap: 8, margin: '14px 0 0', padding: 0, listStyle: 'none' }}>
      {steps.map((step, index) => (
        <li key={step} data-testid="top-common-rule-step" style={{
          position: 'relative',
          display: 'grid',
          gridTemplateColumns: '34px minmax(0,1fr)',
          gap: 10,
          alignItems: 'center',
          minHeight: 46,
          padding: '7px 10px 7px 8px',
          border: `2px solid ${theme.black}`,
          borderRadius: 12,
          background: theme.white,
          boxShadow: '2px 2px 0 #000',
          fontSize: 12,
          lineHeight: 1.55,
          fontWeight: 900,
        }}>
          <b style={{
            display: 'grid',
            placeItems: 'center',
            width: 32,
            height: 32,
            border: `2px solid ${theme.black}`,
            borderRadius: '50%',
            background: colors[index],
            color: index === 1 ? theme.white : theme.black,
          }}>{index + 1}</b>
          <span>{step}</span>
          {/* 2026-12-31：箱を押す人がいるので、箱全体を作る画面へのリンクにする（見た目は同じ。キーボードと読み上げは上のボタンを使う） */}
          <a href="/challenge" tabIndex={-1} aria-hidden="true" style={{ position: 'absolute', top: -2, right: -2, bottom: -2, left: -2, borderRadius: 12 }} />
        </li>
      ))}
    </ol>
  );
}

function CommonCardStack() {
  const cards = [
    ['休日にしたいこと', ['動画を見る', '買い物', 'ゲーム', '外へ行く', 'のんびり']],
    ['今ほしいもの', ['時間', '旅行', '服', 'ごほうび', '睡眠']],
    ['好きな食べもの', ['お寿司', '焼き肉', 'とんかつ', 'ラーメン', 'パンケーキ']],
  ];
  return (
    <div aria-hidden="true" style={{ position: 'relative', width: '58%', maxWidth: 300, height: 215 }}>
      {cards.map(([title, choices], index) => (
        // 2026-12-31：カードを押す人が多いので、作る画面へのリンクにする（見た目は同じ。キーボードと読み上げは下のボタンを使う）
        <a
          key={title}
          href="/challenge"
          tabIndex={-1}
          className="top-question-card"
          data-testid="top-question-card"
          style={{
            display: 'block',
            textDecoration: 'none',
            position: 'absolute',
            top: [22, 0, 30][index],
            left: [0, '28%', '52%'][index],
            width: 118,
            aspectRatio: '756 / 1122',
            overflow: 'hidden',
            transform: `rotate(${[-8, 4, -3][index]}deg)`,
            zIndex: [1, 3, 2][index],
            border: '3px solid #fff',
            borderRadius: 10,
            background: '#fff',
            boxShadow: '0 12px 24px rgba(0,0,0,.25)',
            color: theme.black,
          }}
          dangerouslySetInnerHTML={{ __html: renderNotebookQuestionCard({ title, choices }) }}
        />
      ))}
    </div>
  );
}

export function ChallengeGuide() {
  const steps = [
    '名前を入力して、出題する1〜10問を選ぶ・作る',
    '自分の正解を選ぶ',
    '参加URL・QRコードを友達へ送る',
    '何問正解かを確認し、答え合わせを楽しむ',
  ];
  const recommendations = [
    '友達が自分のことをどれだけ分かっているか知りたい',
    '休み時間・放課後・旅行で会話のきっかけがほしい',
    'LINEやSNSで参加URLを送り、離れた相手にも挑戦してほしい',
    '点数を競うより、意外な答えから次の会話を楽しみたい',
  ];
  const faqs = [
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
  ];
  // Detailed how-to sections. Each string is one text node so the catalog
  // translates whole sentences; links are kept as separate lines.
  const details = [
    {
      id: 'guide-creator-title',
      title: '出題する人：クイズの作り方',
      before: ['トップページの「わたし理解度診断を作る」か、クイズ作成画面の「クイズを作る」から始めます。表示する名前（12文字まで）を入れると、共通のお題が1問ずつ表示されます。自分の答えに合う色のボタンを押すと、その1問が完成します。'],
      items: [
        '合わないお題は「この問題をスキップ」で次のお題へ進めます。',
        '「問題・選択肢を編集する」で、問題文や5つの選択肢を自分たち向けに書き換えられます。',
        '「自分で問題を作る」でオリジナルのお題を、「過去に作った問題を使う」で以前に作ったお題を入れられます。',
        '1問から作れて、最大10問まで追加できます。途中までの内容はこの端末に自動保存されます。',
      ],
    },
    {
      id: 'guide-packs-title',
      title: 'お題をまとめて選ぶなら',
      before: ['お題ライブラリでは、「初対面でも答えやすい10問」「食べものの好み10問」「わたしのトリセツ10問」など、テーマごとの10問パックを選べます。週ごとに入れ替わる「今週のお題」もあります。パックを選ぶと、そのテーマの問題でそのままクイズを作れます。'],
      link: { href: '/challenge/library', label: 'お題ライブラリを見る' },
    },
    {
      id: 'guide-share-title',
      title: '参加URLの送り方',
      background: '#FFE4EE',
      before: ['クイズが完成すると、参加用のURLが発行されます。送り方は次の中から選べます。'],
      items: [
        'リンクをコピーして、LINEやメッセージに貼る',
        'X・LINE・WhatsAppのボタンから、参加URLつきで送る',
        'Instagram用にリンクをコピーする、ストーリー用の文章と画像を保存する',
        '招待画像を保存して、グループに送る',
      ],
      after: ['1つのクイズには最大500人まで参加できます。回答する人はアプリのインストールや会員登録をしなくても、届いたURLを開くだけで遊べます。'],
    },
    {
      id: 'guide-player-title',
      title: '回答する人：答えの予想と結果',
      items: [
        'URLを開いたら、表示名（12文字まで）を入れて挑戦を始めます。本名や学校名など、個人が分かる名前は避けてください。',
        '1問ずつ、出題者が選んだと思う答えを色のボタンで予想します。',
        '最後まで答えると「何問中何問正解」かが表示され、1問ごとの正解・不正解も見られます。',
        '回答を完了すると、表示名と点数がそのクイズの理解度ボードに自動で載ります。同じ端末から再挑戦すると最高点に更新されます。',
        '「私のことも当ててみて」から、同じ問題で、今度は自分がクイズを作れます。別の問題で作るときは「新しいお題で作る」を選びます。',
      ],
    },
    {
      id: 'guide-organizer-title',
      title: '答え合わせのあと：主催者用の画面',
      items: [
        '出題者の端末には、回答状況・理解度ボード・参加者の回答をまとめて見られる主催者用の画面が表示されます。',
        '2人以上が全問を答え終えると、「会話のきっかけ」になる問題が表示されます。順位を競うためではなく、答え合わせのあとに話すネタを見つけるための機能です。',
        '「最近作った診断へ保存」を押すと、この端末からあとで開き直せます。',
        '主催者用URLは回答内容を見られる秘密のURLです。この端末に保存され、30日後に無効になります。参加者や第三者には送らないでください。',
      ],
    },
    {
      id: 'guide-result-title',
      title: '結果の見方',
      items: [
        '点数は「出題者が選んだ答えと同じものを何問選べたか」です。点数が低くても、相手をよく知らないという意味ではありません。',
        '答え合わせレポートでは、1問ごとに出題者の答えと自分の予想を並べて見られます。外れた問題ほど、理由を聞くと会話が広がります。',
        'みんなの答えは、3人以上が答え終えると表示されます。誰がどれを選んだかは表示されず、選んだ人数だけが分かります。',
      ],
    },
    {
      id: 'guide-audience-title',
      title: '相手別・おすすめの出し方',
      items: [
        'クラスや部活の友達には：学校生活や放課後のお題を中心に、5問くらいで気軽に送るのがおすすめです。',
        '仲のいい親友には：好きな食べものや休日の過ごし方など、知っているつもりで意外と外れやすいお題に挑戦してみましょう。',
        '家族には：子どものころの思い出や、家での過ごし方のお題を入れると、ふだん話さない話題が出てきます。',
        'はじめて会った人や新しいグループには：「初対面でも答えやすい10問」パックから始めると安心です。',
      ],
    },
    {
      id: 'guide-tips-title',
      title: '盛り上がる遊び方のコツ',
      background: theme.cream,
      items: [
        'はじめての相手には3〜5問くらいの短いクイズがおすすめです。答えるのに時間がかからず、気軽に挑戦してもらえます。',
        'みんなの予想が分かれそうなお題を1〜2問まぜると、答え合わせが盛り上がります。',
        '結果画像をグループに送って、「なんでそれを選んだの？」と理由を聞いてみてください。点数より、その会話がこのゲームのいちばんの楽しみです。',
      ],
    },
    {
      id: 'guide-safety-title',
      title: '安心して遊ぶために',
      items: [
        '名前や自作の問題には、本名・学校名・住所など個人が分かる内容を入れないでください。',
        '自作・編集した問題は、問題ごとに送ると選んだときだけ掲載候補として運営へ送られ、運営が編集して他の利用者へ公開することがあります。選ばなければ送られません。',
        '性的な内容、いじめ、容姿への攻撃、差別的な表現は審査の対象です。',
      ],
      link: { href: '/content-guidelines', label: 'コンテンツ・肖像権ガイドラインを見る' },
    },
  ];

  return (
    <main data-testid="challenge-guide-page" style={pageStyle()}>
      <Decor />
      <SiteMenu />
      <header data-testid="challenge-guide-hero" style={{
        minHeight: 240,
        padding: '76px 22px 31px', // 2026-11-22（Gemini 見直し17）：左上の「← トップへ」と重ならない高さ
        position: 'relative',
        overflow: 'hidden',
        background: theme.black,
        color: theme.white,
        textAlign: 'center',
      }}>
        <a href="/" style={{
          position: 'absolute',
          top: 18,
          left: 18,
          zIndex: 3,
          minHeight: 44,
          display: 'inline-flex',
          alignItems: 'center',
          padding: '9px 14px',
          border: `2px solid ${theme.black}`,
          borderRadius: 999,
          background: theme.white,
          color: theme.black,
          boxShadow: `3px 3px 0 ${theme.cyan}`,
          textDecoration: 'none',
          fontSize: 14,
          fontWeight: 900,
        }}>
          ← トップへ
        </a>
        <div aria-hidden="true" style={{
          position: 'absolute',
          right: 0,
          bottom: -22,
          width: 176,
          opacity: .84,
          filter: 'drop-shadow(0 5px 13px rgba(236,79,136,.38))',
          pointerEvents: 'none',
        }}>
          <Girl variant="default" width="100%" height="auto" loading="eager" fetchPriority="high" />
        </div>
        <div style={{ position: 'relative', zIndex: 2 }}>
          <Pill>CHALLENGE</Pill>
          <h1 style={{
            maxWidth: 430,
            margin: '17px auto 0',
            color: theme.white,
            fontFamily: theme.display,
            fontSize: 'clamp(27px,7.5vw,38px)',
            lineHeight: 1.35,
            textShadow: `4px 4px 0 ${theme.cyan}`,
          }}>
            クイズの作り方・答え方
          </h1>
          <p style={{
            margin: '10px 0 0',
            color: theme.yellow,
            fontSize: 13,
            lineHeight: 1.55,
            fontWeight: 900,
          }}>
            URLを送って、好きな時間に回答
          </p>
        </div>
      </header>

      <div style={contentWrap()}>
        <section data-testid="challenge-guide-intro" style={guideCardStyle()}>
          <span style={aboutLabelStyle(theme.cyan)}>クイズ</span>
          <h2 style={{ margin: '12px 0 0', color: theme.pinkDeep, fontSize: 22, lineHeight: 1.5 }}>
            あなたの答えを、<br />最大500人が予想します
          </h2>
          <p style={paragraph()}>
            出題者が1〜10問を選び、自分の正解を先に登録して、発行された参加URLをみんなへ送る「わたし理解度診断」です。
            回答する人は、届いたURLからあなたの答えを予想します。
          </p>
          <p style={paragraph()}>
            問題は共通のお題ライブラリから1問ずつ選び、スキップ・編集・自作もできます。
            1〜10問後は正解とすれ違いを振り返る答え合わせレポートを確認できます。
          </p>
        </section>

        <GuideTryOneQuestion />

        <section aria-label="おすすめの利用場面" style={{
          padding: '15px',
          border: `3px solid ${theme.black}`,
          borderRadius: 14,
          background: theme.black,
          color: theme.white,
          boxShadow: '4px 4px 0 #000',
        }}>
          <div style={{
            marginBottom: 11,
            color: theme.yellow,
            fontFamily: theme.caption,
            fontSize: 10,
            letterSpacing: '.16em',
          }}>
            PLAY SCENE
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {['休み時間', '放課後', 'LINE', '友達グループ', '旅行'].map((scene) => (
              <span key={scene} style={{
                minHeight: 30,
                display: 'inline-flex',
                alignItems: 'center',
                padding: '5px 10px',
                border: `2px solid ${theme.black}`,
                borderRadius: 999,
                background: theme.yellow,
                color: theme.black,
                boxShadow: '2px 2px 0 #000',
                fontSize: 11,
                fontWeight: 900,
              }}>
                {scene}
              </span>
            ))}
          </div>
        </section>

        <section aria-labelledby="guide-recommend-title" style={guideCardStyle()}>
          <h2 id="guide-recommend-title" style={{ margin: '0 0 12px', fontSize: 18 }}>
            こんな人におすすめ
          </h2>
          <div style={{ display: 'grid', gap: 10 }}>
            {recommendations.map((item) => (
              <div key={item} style={{
                display: 'grid',
                gridTemplateColumns: '24px minmax(0,1fr)',
                gap: 9,
                alignItems: 'start',
                fontSize: 14,
                lineHeight: 1.65,
                fontWeight: 800,
              }}>
                <span aria-hidden="true" style={{
                  width: 22,
                  height: 22,
                  display: 'grid',
                  placeItems: 'center',
                  border: `2px solid ${theme.black}`,
                  borderRadius: '50%',
                  background: theme.cyan,
                  boxShadow: '1px 1px 0 #000',
                  fontSize: 11,
                }}>✓</span>
                <span>{item}</span>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="guide-steps-title" style={{
          padding: 16,
          border: `3px solid ${theme.black}`,
          borderRadius: 14,
          background: '#FFE4EE',
          boxShadow: '4px 4px 0 #000',
        }}>
          <h2 id="guide-steps-title" style={{ margin: '0 0 12px', fontSize: 18 }}>遊び方</h2>
          <div style={{ display: 'grid', gap: 9 }}>
            {steps.map((item, index) => (
              <div key={item} style={{
                minHeight: 56,
                display: 'grid',
                gridTemplateColumns: '38px minmax(0,1fr)',
                gap: 10,
                alignItems: 'center',
                padding: 9,
                border: `2.5px solid ${theme.black}`,
                borderRadius: 12,
                background: theme.white,
                boxShadow: '2px 2px 0 #000',
                fontSize: 14,
                lineHeight: 1.55,
                fontWeight: 900,
              }}>
                <span style={{
                  width: 34,
                  height: 34,
                  display: 'grid',
                  placeItems: 'center',
                  border: `2px solid ${theme.black}`,
                  borderRadius: '50%',
                  background: [theme.cyan, theme.pink, theme.yellow, theme.white][index],
                  color: index === 1 ? theme.white : theme.black,
                }}>
                  {index + 1}
                </span>
                <span>{item}</span>
              </div>
            ))}
          </div>
        </section>

        <section data-testid="challenge-guide-promise" style={{
          padding: '15px 16px',
          border: `3px solid ${theme.black}`,
          borderRadius: 14,
          background: theme.white,
          boxShadow: `4px 4px 0 ${theme.cyan}`,
          textAlign: 'center',
        }}>
          <span style={aboutLabelStyle(theme.yellow)}>このゲームの約束</span>
          <h2 style={{ margin: '11px 0 0', fontSize: 17, lineHeight: 1.6 }}>
            相手を理解できるまで、<br />何度でも挑戦できる
          </h2>
          <p style={paragraph()}>
            {BOARD_COPY.ja.rule}
          </p>
        </section>

        <a href="/challenge" style={{ ...primaryButton(), minHeight: 68, textDecoration: 'none', display: 'flex' }}>
          1〜10問の理解度診断を作る <span style={{ color: theme.yellow }}>▶</span>
        </a>

        {details.map((section) => (
          <section key={section.id} aria-labelledby={section.id} data-testid="challenge-guide-detail" style={{ ...guideCardStyle(), background: section.background || theme.white }}>
            <h2 id={section.id} style={{ margin: '0 0 4px', fontSize: 18, lineHeight: 1.5 }}>{section.title}</h2>
            {(section.before || []).map((text) => <p key={text} style={paragraph()}>{text}</p>)}
            {section.items && (
              <ul style={{ margin: '10px 0 0', paddingInlineStart: '1.3em', display: 'grid', gap: 6, fontSize: 14, lineHeight: 1.75, fontWeight: 700 }}>
                {section.items.map((item) => <li key={item}>{item}</li>)}
              </ul>
            )}
            {(section.after || []).map((text) => <p key={text} style={paragraph()}>{text}</p>)}
            {section.link && (
              <p style={paragraph()}>
                <a href={section.link.href} style={{ color: theme.black, fontWeight: 900, textDecorationColor: theme.pinkDeep, textDecorationThickness: 2, textUnderlineOffset: 3 }}>{section.link.label} →</a>
              </p>
            )}
          </section>
        ))}

        <section aria-labelledby="guide-faq-title" style={{ ...guideCardStyle(), background: theme.cream }}>
          <h2 id="guide-faq-title" style={{ margin: '0 0 12px', fontSize: 18 }}>よくある質問</h2>
          <div style={{ display: 'grid', gap: 10 }}>
            {faqs.map((item) => (
              <article key={item.question} style={{
                padding: 12,
                border: `2px solid ${theme.black}`,
                borderRadius: 12,
                background: theme.white,
              }}>
                <h3 style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>{item.question}</h3>
                <p style={{ margin: '6px 0 0', fontSize: 14, lineHeight: 1.75, fontWeight: 700 }}>{item.answer}</p>
              </article>
            ))}
          </div>
        </section>

        <HomeLink />
      </div>
      <SiteFooter />
    </main>
  );
}

// 2026-12-03 (Astra #2-2): without an invite, a visitor can try one question as the answering side. The creator is
// fictional, the check happens only on this device (nothing is sent), and the end leads to making one's own quiz.
// The question and choices are library card Q519, so every language already has them.
const GUIDE_TRY = { title: '日帰りで行くなら', choices: ['温泉', 'テーマパーク', '海', '山', '食べ歩き'], answer: 2 };
const GUIDE_TRY_COLORS = ['#FF8A3D', '#FFE26B', '#5BD4E8', '#8BD46E', '#C99BFF'];
function GuideTryOneQuestion() {
  const [picked, setPicked] = useState(null);
  const done = picked !== null;
  return (
    <section data-testid="challenge-guide-try" aria-labelledby="challenge-guide-try-title" style={guideCardStyle()}>
      <span style={aboutLabelStyle(theme.yellow)}>ためしに1問</span>
      <h2 id="challenge-guide-try-title" style={{ margin: '12px 0 0', color: theme.pinkDeep, fontSize: 20, lineHeight: 1.5 }}>ためしに1問、答えを予想してみよう</h2>
      <p style={paragraph()}>架空の出題者「ミナ」さんが選んだ答えを予想してください。答え合わせはこの端末の中だけで行います。</p>
      <p style={{ margin: '12px 0 8px', fontSize: 17, fontWeight: 900 }}>Q. {GUIDE_TRY.title}</p>
      <div style={{ display: 'grid', gap: 8 }}>
        {GUIDE_TRY.choices.map((choice, index) => (
          <button key={choice} type="button" disabled={done} aria-pressed={picked === index}
            onClick={() => setPicked(index)}
            style={{ ...secondaryButton(), background: done && index === GUIDE_TRY.answer ? GUIDE_TRY_COLORS[index] : picked === index ? '#FFF9D7' : theme.white,
              boxShadow: `3px 3px 0 ${GUIDE_TRY_COLORS[index]}`, cursor: done ? 'default' : 'pointer', opacity: done && index !== GUIDE_TRY.answer && picked !== index ? 0.55 : 1 }}>
            {choice}
          </button>
        ))}
      </div>
      {done ? (
        <div role="status" style={{ marginTop: 12 }}>
          <p style={{ margin: 0, fontSize: 20, fontWeight: 900, color: picked === GUIDE_TRY.answer ? theme.pinkDeep : theme.black }}>{picked === GUIDE_TRY.answer ? '当たり！' : 'ハズレ'}</p>
          <p style={paragraph()}><span>ミナさんの答え：</span><b>{GUIDE_TRY.choices[GUIDE_TRY.answer]}</b></p>
          <p style={paragraph()}>ミナさんの理由：「何もしないで、波の音を聞いていたいから」</p>
          <p style={paragraph()}>本番では、友だちがあなたの答えを予想します。外れた問題ほど「なんでそっちなの？」と話が広がります。</p>
          <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
            <a href="/challenge" style={{ ...primaryButton(), display: 'flex', textDecoration: 'none' }}>今度は自分の答えで作る</a>
            <button type="button" onClick={() => setPicked(null)} style={secondaryButton()}>別の答えで試す</button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function guideCardStyle() {
  return {
    padding: 16,
    border: `3px solid ${theme.black}`,
    borderRadius: 14,
    background: theme.white,
    boxShadow: '4px 4px 0 #000',
  };
}

export function AboutPage() {
  return (
    <main data-testid="about-page" style={pageStyle()}>
      <Decor />
      <SiteMenu />
      <header data-testid="about-hero" style={{
        minHeight: 228,
        padding: '76px 22px 28px', // 2026-11-22（Gemini 見直し17）
        position: 'relative',
        overflow: 'hidden',
        background: theme.black,
        color: theme.white,
        textAlign: 'center',
      }}>
        <a href="/" style={{
          position: 'absolute',
          top: 18,
          left: 18,
          zIndex: 3,
          minHeight: 44,
          display: 'inline-flex',
          alignItems: 'center',
          padding: '9px 14px',
          border: `2px solid ${theme.black}`,
          borderRadius: 999,
          background: theme.white,
          color: theme.black,
          boxShadow: '3px 3px 0 rgba(91,212,232,.85)',
          textDecoration: 'none',
          fontSize: 14,
          fontWeight: 900,
        }}>
          ← トップへ
        </a>
        <div aria-hidden="true" style={{
          position: 'absolute',
          left: -28,
          bottom: -10,
          width: 172,
          opacity: .9,
          filter: 'drop-shadow(0 5px 13px rgba(236,79,136,.38))',
          pointerEvents: 'none',
        }}>
          <Girl variant="default" width="100%" height="auto" flip loading="eager" fetchPriority="high" />
        </div>
        <div style={{ position: 'relative', zIndex: 2 }}>
          <div aria-hidden="true" style={{ marginBottom: 3, fontSize: 32 }}>💌</div>
          <h1 style={{
            margin: 0,
            color: theme.white,
            fontFamily: theme.display,
            fontSize: 'clamp(34px,10vw,44px)',
            lineHeight: 1.25,
            textShadow: `4px 4px 0 ${theme.cyan}`,
          }}>
            About
          </h1>
          <p style={{
            margin: '8px 0 0',
            color: theme.white,
            opacity: .78,
            fontFamily: theme.caption,
            fontSize: 10,
            letterSpacing: '.2em',
          }}>
            STREET BOARD GAME とは
          </p>
        </div>
      </header>
      <div style={contentWrap()}>
        <section aria-labelledby="about-concept-title">
          <AboutSectionTitle id="about-concept-title">♡ コンセプト</AboutSectionTitle>
          <AboutCard>
            <span style={aboutLabelStyle(theme.cyan)}>わたし理解度診断</span>
            <h2 style={{ margin: '13px 0 0', color: theme.pinkDeep, fontSize: 22, lineHeight: 1.5 }}>
              私のこと、ちゃんと<br />分かってるよね？
            </h2>
            <p style={{ margin: '10px 0 0', fontSize: 16, lineHeight: 1.65, fontWeight: 900 }}>
              当てるより、話すための1〜10問。
            </p>
            <p style={paragraph()}>
              自分の答えをみんなに予想してもらい、答え合わせから次の会話を生むゲームです。
              出題者が1〜10問を作り、回答する人へ参加URLを送って遊びます。
            </p>
          </AboutCard>
        </section>

        <section aria-labelledby="about-promise-title">
          <AboutSectionTitle id="about-promise-title">♡ 大切にしていること</AboutSectionTitle>
          <AboutCard>
            <div data-testid="about-brand-promise" style={{
              padding: '13px 14px',
              border: `2.5px solid ${theme.black}`,
              borderRadius: 12,
              background: theme.black,
              color: theme.white,
              boxShadow: `3px 3px 0 ${theme.cyan}`,
              textAlign: 'center',
              fontSize: 15,
              lineHeight: 1.6,
              fontWeight: 900,
            }}>
              相手を理解できるまで、何度でも挑戦できる
            </div>
            <div style={{ display: 'grid', gap: 9, marginTop: 15 }}>
              <AboutValue
                icon="↻"
                title="もう一度、答えを予想できる"
                text={BOARD_COPY.ja.rule}
              />
              <AboutValue
                icon="○"
                title="理解度ボード"
                text={BOARD_COPY.ja.notice}
              />
              <AboutValue
                icon="✎"
                title="答え合わせを会話の入口に"
                text="結果画像と答え合わせレポートで、当たった理由や意外な違いを話せます。"
              />
            </div>
          </AboutCard>
        </section>

        <section aria-labelledby="about-modes-title">
          <AboutSectionTitle id="about-modes-title">♡ 遊び方</AboutSectionTitle>
          <nav aria-label="遊び方" style={{ display: 'grid', gap: 10 }}>
            <AboutMode
              href="/challenge"
              icon="📣"
              label="クイズ"
              title="みんなに挑戦してもらう"
              text="URLを送って、好きな時間に回答"
              color={theme.cyan}
            />
          </nav>
        </section>

        <a href="/product" style={{
          minHeight: 64,
          display: 'flex',
          alignItems: 'center',
          gap: 11,
          padding: '11px 14px',
          border: `2.5px solid ${theme.black}`,
          borderRadius: 13,
          background: '#FFE4EE',
          color: theme.black,
          boxShadow: '3px 3px 0 #000',
          textDecoration: 'none',
        }}>
          <span aria-hidden="true" style={{ fontSize: 27 }}>🎴</span>
          <span style={{ flex: 1 }}>
            <strong style={{ display: 'block', fontSize: 14 }}>カードで遊べる製品版もあります</strong>
            <span style={{ display: 'block', marginTop: 3, fontSize: 12, lineHeight: 1.55, fontWeight: 700 }}>
              スマホを置いて、その場でカードを囲む
            </span>
          </span>
          <span aria-hidden="true">›</span>
        </a>

        <section id="contact-section" aria-labelledby="about-contact-title" style={{ scrollMarginTop: 20 }}>
          <AboutSectionTitle id="about-contact-title">♡ 感想・改善要望・お問い合わせ</AboutSectionTitle>
          <AboutCard>
            <p style={{ ...paragraph(), marginTop: 0 }}>
              使ってみた感想や改善してほしいこと、不具合・ご質問を送れます。短い一言だけでも歓迎です。
            </p>
            <ContactForm />
          </AboutCard>
        </section>
        <HomeLink />
      </div>
      <SiteFooter />
    </main>
  );
}

function AboutSectionTitle({ id, children }) {
  return (
    <h2 id={id} style={{
      display: 'inline-flex',
      margin: '0 0 11px',
      padding: '6px 13px',
      border: `2.5px solid ${theme.black}`,
      borderRadius: 8,
      background: theme.yellow,
      color: theme.black,
      boxShadow: '2px 2px 0 #000',
      fontSize: 15,
      lineHeight: 1.4,
      transform: 'rotate(-1deg)',
    }}>
      {children}
    </h2>
  );
}

function AboutCard({ children }) {
  return (
    <div style={{
      padding: 17,
      border: `2.5px solid ${theme.black}`,
      borderRadius: 16,
      background: theme.white,
      boxShadow: '4px 4px 0 #000',
    }}>
      {children}
    </div>
  );
}

function AboutValue({ icon, title, text }) {
  return (
    <article style={{
      display: 'grid',
      gridTemplateColumns: '42px minmax(0,1fr)',
      gap: 10,
      alignItems: 'center',
      padding: 10,
      border: `2px solid ${theme.black}`,
      borderRadius: 11,
      background: theme.cream,
    }}>
      <span aria-hidden="true" style={{
        width: 38,
        height: 38,
        display: 'grid',
        placeItems: 'center',
        border: `2px solid ${theme.black}`,
        borderRadius: '50%',
        background: theme.pink,
        color: theme.white,
        fontSize: 19,
        fontWeight: 900,
      }}>
        {icon}
      </span>
      <div>
        <h3 style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>{title}</h3>
        <p style={{ margin: '3px 0 0', color: '#6D5861', fontSize: 12, lineHeight: 1.65, fontWeight: 700 }}>{text}</p>
      </div>
    </article>
  );
}

function AboutMode({ href, icon, label, title, text, color }) {
  return (
    <a href={href} style={{
      minHeight: 92,
      display: 'grid',
      gridTemplateColumns: '48px minmax(0,1fr) 18px',
      gap: 10,
      alignItems: 'center',
      padding: 13,
      border: `2.5px solid ${theme.black}`,
      borderRadius: 14,
      background: theme.white,
      color: theme.black,
      boxShadow: '4px 4px 0 #000',
      textDecoration: 'none',
    }}>
      <span aria-hidden="true" style={{ fontSize: 28, textAlign: 'center' }}>{icon}</span>
      <span>
        <span style={{ ...aboutLabelStyle(color), padding: '3px 9px', fontSize: 10 }}>{label}</span>
        <strong style={{ display: 'block', marginTop: 6, fontSize: 14, lineHeight: 1.5 }}>{title}</strong>
        <span style={{ display: 'block', marginTop: 3, color: '#6D5861', fontSize: 12, lineHeight: 1.55, fontWeight: 700 }}>{text}</span>
      </span>
      <span aria-hidden="true" style={{ fontSize: 20, fontWeight: 900 }}>›</span>
    </a>
  );
}

function aboutLabelStyle(background) {
  return {
    display: 'inline-flex',
    padding: '5px 10px',
    border: `2px solid ${theme.black}`,
    borderRadius: 999,
    background,
    color: theme.black,
    fontSize: 11,
    lineHeight: 1.2,
    fontWeight: 900,
  };
}

function ContactForm() {
  const [status, setStatus] = useState('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [openedAt] = useState(() => Date.now());
  const sending = status === 'sending';
  const sent = status === 'sent';
  const contactSubject = 'streetboardgame.com 感想・改善要望・お問い合わせ';

  const submit = async (event) => {
    event.preventDefault();
    if (sending) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const field = (name) => String(fields.get(name) || '');
    const payload = {
      name: field('name'),
      email: field('email'),
      message: field('message'),
      hp: field('_gotcha'),
      elapsedMs: Date.now() - openedAt,
      extra: {
        subject: field('_subject'),
        topic: field('topic'),
        feedback_type: field('feedback_type'),
        usage_scene: field('usage_scene'),
      },
    };
    setStatus('sending');
    setErrorMessage('');
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.ok !== true) {
        setStatus('error');
        setErrorMessage('送信に失敗しました。時間をおいてもう一度お試しください。'); // 回数の上限（429）もこの文（時間をおく案内）
        return;
      }
      form.reset();
      setStatus('sent');
      if (typeof window.trackEvent === 'function') {
        window.trackEvent('contact_form_submit', { result: 'success' });
      }
    } catch {
      // 2026-12-22（見直し B5）：ここに来るのは通信そのものの失敗だけ。ブラウザの英語の文（Failed to fetch など）は出さない。
      setStatus('error');
      setErrorMessage('通信エラーが発生しました。ネット接続を確認してください。');
    }
  };

  return (
    // 2026-12-31：送ったあとに次の文を書き始めたら、もう1通送れるようにする（同じ内容の二度押しは今までどおり止まる）。
    <form onSubmit={submit} onInput={() => { if (sent) setStatus('idle'); }} style={{ display: 'grid', gap: 12, marginTop: 16 }}>
      <input type="hidden" name="_subject" value={contactSubject} />
      {(
        <>
          <div data-testid="feedback-prompt" style={{
            display: 'grid',
            gap: 8,
            padding: 12,
            border: `2px solid ${theme.black}`,
            borderRadius: 12,
            background: '#FFF4B8',
            boxShadow: '2px 2px 0 #000',
          }}>
            <strong style={{ fontSize: 14, lineHeight: 1.5 }}>こんな声を聞かせてください</strong>
            <ul style={{ display: 'grid', gap: 5, margin: 0, paddingLeft: 21, fontSize: 13, lineHeight: 1.55, fontWeight: 700 }}>
              <li>どんなふうに遊んで、何が楽しかったか</li>
              <li>困ったこと・分かりにくかったこと</li>
              <li>こうなったらもっと使いたい、というアイデア</li>
            </ul>
          </div>
          <label htmlFor="contact-kind" style={contactLabelStyle()}>
            送りたい内容
            <select id="contact-kind" name="feedback_type" defaultValue="感想" required style={{ ...inputStyle(), marginTop: 5 }} disabled={sending}>
              <option value="感想">感想を送りたい</option>
              <option value="改善要望">改善してほしいことがある</option>
              <option value="不具合報告">困ったこと・不具合を知らせたい</option>
              <option value="質問・その他">使い方・その他を問い合わせたい</option>
            </select>
          </label>
          <label htmlFor="contact-scene" style={contactLabelStyle()}>
            使った場面 <span style={{ fontSize: 12, color: '#6D5861' }}>（任意）</span>
            <select id="contact-scene" name="usage_scene" defaultValue="" style={{ ...inputStyle(), marginTop: 5 }} disabled={sending}>
              <option value="">選ばなくても送れます</option>
              <option value="問題を作った">自分の問題を作った</option>
              <option value="問題に回答した">届いた問題に回答した</option>
              <option value="結果・共有">結果・答え合わせ・共有を見た</option>
              <option value="未利用">まだ使っていない</option>
              <option value="その他">その他</option>
            </select>
          </label>
        </>
      )}
      <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
        <label htmlFor="contact-company">入力しないでください</label>
        <input id="contact-company" name="_gotcha" tabIndex="-1" autoComplete="off" />
      </div>
      <label htmlFor="contact-name" style={contactLabelStyle()}>
        お名前 {<span style={{ fontSize: 12, color: '#6D5861' }}>（任意）</span>}
        <input id="contact-name" name="name" maxLength={50} autoComplete="name" style={{ ...inputStyle(), marginTop: 5 }} disabled={sending} />
      </label>
      <label htmlFor="contact-email" style={contactLabelStyle()}>
        メールアドレス {<span style={{ fontSize: 12, color: '#6D5861' }}>（返信が必要な場合のみ）</span>}
        <input id="contact-email" name="email" type="email" maxLength={160} autoComplete="email" inputMode="email" style={{ ...inputStyle(), marginTop: 5 }} disabled={sending} />
      </label>
      <label htmlFor="contact-message" style={contactLabelStyle()}>
        感想・改善してほしいこと
        <textarea
          id="contact-message"
          name="message"
          required
          maxLength={2000}
          rows={7}
          placeholder={'例：楽しかったところ、困ったところ、こうなったらもっと使いたい、など。短い一言だけでも大歓迎です。'}
          style={{ ...inputStyle(), minHeight: 150, marginTop: 5, resize: 'vertical', lineHeight: 1.6 }}
          disabled={sending}
        />
      </label>
      <p style={{ margin: 0, fontSize: 12, lineHeight: 1.65, fontWeight: 700 }}>
        送信内容はサービス改善・不具合調査・お問い合わせ対応に利用します。個別の返信が必要な場合はメールアドレスをご入力ください。詳しくは<a href="/privacy">プライバシーポリシー</a>をご確認ください。
      </p>
      {status === 'error' && (
        <p role="alert" style={{ margin: 0, padding: 10, border: '2px solid #B81745', borderRadius: 10, background: '#FFE7EF', color: '#8E1237', fontSize: 13, lineHeight: 1.6, fontWeight: 900 }}>
          {errorMessage}
        </p>
      )}
      {sent && (
        <p role="status" style={{ margin: 0, padding: 10, border: '2px solid #16805D', borderRadius: 10, background: '#DFF8EF', color: '#075940', fontSize: 13, lineHeight: 1.6, fontWeight: 900 }}>
          送信しました。声を届けていただきありがとうございます。
        </p>
      )}
      <button type="submit" disabled={sending || sent} style={{ ...primaryButton(), opacity: sending ? .72 : 1 }}>
        {sent ? '送信済み ✓' : sending ? '送信中…' : '送信する ✉'}
      </button>
    </form>
  );
}

function contactLabelStyle() {
  return { display: 'grid', fontSize: 14, lineHeight: 1.5, fontWeight: 900 };
}

export function ProductPage() {
  const scenes = [
    ['🏫', '休み時間・放課後に', '友達同士でカードを囲んで、会話のきっかけに。'],
    ['🏠', 'おうち時間に', '友達と、スマホを置いてゆっくり答え合わせ。'],
    ['🧳', '旅行・集まりに', '移動中や宿泊先で、みんなの意外な答えを発見。'],
    ['🎁', 'プレゼントにも', '一緒に遊ぶ時間まで贈れる、54問入りのカードゲーム。'],
  ];
  return (
    <main data-testid="product-page" style={pageStyle()}>
      <Decor />
      <SiteMenu />
      <Header title="製品版もあります" label="BOARD GAME EDITION" />
      <div style={contentWrap()}>
        <section data-testid="product-showcase" aria-labelledby="product-title" style={{
          padding: 4,
          background: theme.yellow,
          border: `3px solid ${theme.black}`,
          borderRadius: 20,
          boxShadow: '5px 5px 0 #000',
        }}>
          <div style={{ padding: 15, background: theme.white, borderRadius: 15 }}>
            <figure data-testid="product-package-photo" style={{
              width: '100%',
              margin: 0,
              position: 'relative',
              overflow: 'hidden',
              border: `2.5px solid ${theme.black}`,
              borderRadius: 13,
              background: '#EEF5F8',
              boxShadow: '0 8px 18px rgba(0,0,0,.12)',
            }}>
              <img
                src={BOARD_GAME_PRODUCT.packageImage}
                width="1280"
                height="960"
                loading="eager"
                fetchPriority="high"
                decoding="async"
                alt={BOARD_GAME_PRODUCT.packageImageAlt}
                style={{
                  width: '100%',
                  height: 'auto',
                  display: 'block',
                  aspectRatio: '4 / 3',
                  objectFit: 'cover',
                }}
              />
              <figcaption style={{
                position: 'absolute',
                left: 12,
                bottom: 12,
                padding: '6px 11px',
                border: `2px solid ${theme.black}`,
                borderRadius: 999,
                background: 'rgba(255,255,255,.94)',
                color: theme.black,
                boxShadow: '2px 2px 0 #000',
                fontSize: 11,
                fontWeight: 900,
              }}>
                実物パッケージ
              </figcaption>
            </figure>

            <span style={{
              display: 'inline-block',
              marginTop: 14,
              padding: '4px 10px',
              borderRadius: 5,
              background: theme.black,
              color: theme.yellow,
              fontFamily: theme.caption,
              fontSize: 10,
              letterSpacing: '.14em',
            }}>
              BOARD GAME EDITION
            </span>
            <h2 id="product-title" style={{ margin: '11px 0 0', color: theme.pink, fontSize: 22, lineHeight: 1.45 }}>
              {BOARD_GAME_PRODUCT.title}
            </h2>
            <p style={paragraph()}>{BOARD_GAME_PRODUCT.description}</p>
            <p style={paragraph()}>
              当てるより、話すための10問。
            </p>
            <p style={{
              margin: '9px 0 0',
              color: '#6D5861',
              fontSize: 12,
              lineHeight: 1.65,
              fontWeight: 700,
            }}>
              {BOARD_GAME_PRODUCT.packageNote}
            </p>
            <div aria-label="製品版の特徴" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8, marginTop: 15 }}>
              <ProductFeature label="54問入り" />
              <ProductFeature label="カードで遊ぶ" />
              <ProductFeature label="スマホ不要" />
            </div>
            <a href={BOARD_GAME_PRODUCT.amazonUrl} rel="sponsored noopener noreferrer" target="_blank" style={{
              ...primaryButton(),
              display: 'flex',
              marginTop: 18,
              background: '#FF9900',
              color: theme.black,
              textDecoration: 'none',
              boxShadow: '4px 4px 0 #000',
            }}>
              {BOARD_GAME_PRODUCT.cta}
            </a>
            <p style={{ margin: '10px 0 0', color: '#6D5861', fontSize: 12, lineHeight: 1.6, textAlign: 'center' }}>
              {BOARD_GAME_PRODUCT.disclosure}
            </p>
          </div>
        </section>

        <section aria-labelledby="product-scenes-title">
          <h2 id="product-scenes-title" style={productSectionTitle()}>♡ こんな場面にぴったり</h2>
          <div style={{ display: 'grid', gap: 10 }}>
            {scenes.map(([icon, title, description]) => (
              <article key={title} style={{
                display: 'grid',
                gridTemplateColumns: '46px minmax(0,1fr)',
                gap: 11,
                alignItems: 'center',
                padding: 13,
                border: `2.5px solid ${theme.black}`,
                borderRadius: 13,
                background: theme.white,
                boxShadow: '3px 3px 0 #000',
              }}>
                <span aria-hidden="true" style={{ fontSize: 27, textAlign: 'center' }}>{icon}</span>
                <div>
                  <h3 style={{ margin: 0, fontSize: 15 }}>{title}</h3>
                  <p style={{ margin: '4px 0 0', color: '#6D5861', fontSize: 12, lineHeight: 1.6, fontWeight: 700 }}>{description}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="product-ways-title" style={{
          padding: 16,
          border: `3px solid ${theme.black}`,
          borderRadius: 16,
          background: '#FFE4EE',
          boxShadow: '4px 4px 0 #000',
        }}>
          <h2 id="product-ways-title" style={{ margin: 0, fontSize: 19, textAlign: 'center' }}>
            遊び方
          </h2>
          <div style={{ display: 'grid', gap: 9, marginTop: 14 }}>
            <ProductWay label="クイズ" title="URLを送って、好きな時間に回答" href="/challenge" />
            <ProductWay label="製品版" title="スマホを置いて、その場でカードを囲む" />
          </div>
          <p style={{ ...paragraph(), marginBottom: 0, textAlign: 'center' }}>
            どの遊び方でも、合言葉は「当てるより、話すため」。
          </p>
        </section>
        <HomeLink />
      </div>
      <SiteFooter />
    </main>
  );
}

function ProductFeature({ label }) {
  return (
    <span style={{
      minHeight: 42,
      display: 'grid',
      placeItems: 'center',
      padding: '7px 4px',
      border: `2px solid ${theme.black}`,
      borderRadius: 9,
      background: theme.pink,
      color: theme.white,
      boxShadow: '2px 2px 0 #000',
      fontSize: 12,
      fontWeight: 900,
      textAlign: 'center',
    }}>
      {label}
    </span>
  );
}

function ProductWay({ label, title, href }) {
  const content = (
    <>
      <span style={{
        minWidth: 65,
        padding: '5px 8px',
        border: `2px solid ${theme.black}`,
        borderRadius: 999,
        background: label === '製品版' ? theme.yellow : theme.cyan,
        color: theme.black,
        fontSize: 11,
        fontWeight: 900,
        textAlign: 'center',
      }}>{label}</span>
      <strong style={{ flex: 1, fontSize: 13, lineHeight: 1.55 }}>{title}</strong>
      {href && <span aria-hidden="true">›</span>}
    </>
  );
  const style = {
    minHeight: 58,
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    border: `2.5px solid ${theme.black}`,
    borderRadius: 12,
    background: theme.white,
    color: theme.black,
    boxShadow: '2px 3px 0 #000',
    textDecoration: 'none',
  };
  return href ? <a href={href} style={style}>{content}</a> : <div style={style}>{content}</div>;
}

function productSectionTitle() {
  return {
    display: 'inline-flex',
    margin: '2px 0 12px',
    padding: '7px 12px',
    border: `2.5px solid ${theme.black}`,
    borderRadius: 999,
    background: theme.black,
    color: theme.yellow,
    boxShadow: `3px 3px 0 ${theme.cyan}`,
    fontSize: 17,
  };
}

function Header({ title, label }) {
  return (
    <header style={{ padding: '76px 22px 30px', background: theme.black, color: theme.white, textAlign: 'center', position: 'relative' }}>
      <a href="/" style={{ position: 'absolute', top: 18, left: 18, padding: '10px 14px', borderRadius: 999, background: theme.white, color: theme.black, border: `2px solid ${theme.black}`, textDecoration: 'none', fontWeight: 900 }}>
        ← トップへ
      </a>
      <Pill>{label}</Pill>
      <h1 style={{ margin: '16px 0 0', fontSize: 'clamp(28px,8vw,42px)', textShadow: `3px 3px 0 ${theme.cyan}` }}>{title}</h1>
    </header>
  );
}

function HomeLink() {
  return <a href="/" style={{ ...primaryButton(), display: 'flex', textDecoration: 'none' }}>トップページへ戻る</a>;
}

// 2026-12-18（本人 OK・AdSense の直し）：どの画面にも上にメニューを置く（読みもののページと同じ考え方）。
// 言葉は訳のあるものだけ。「読みもの」は記事のある4言語だけに出す（フッターと同じ仕組み・src/i18n/footer-guide-link.js）。
// トップへの戻りは、各画面の「← トップへ」とトップ自身があるので入れない（幅320でも1行に収める）。
function SiteMenu() {
  const links = [
    ['遊び方', '/challenge-guide'],
    ['お題ライブラリ', '/challenge/library'],
    ['読みもの', '/guide/', true],
    ['About', '/about'],
  ];
  return (
    <nav data-testid="site-menu" aria-label="メニュー" style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 0, padding: '4px 4px', position: 'relative', zIndex: 2, background: theme.white, borderBottom: `3px solid ${theme.black}` }}>
      {links.map(([label, href, guide]) => <a key={href} href={href} data-footer-guide={guide ? '' : undefined} data-native-copy={guide ? '' : undefined} style={{ padding: '0 6px', color: theme.black, fontSize: 14, fontWeight: 900, lineHeight: '44px', textDecoration: 'none', whiteSpace: 'nowrap' }}>{label}</a>)}
    </nav>
  );
}

function SiteFooter() {
  const links = [
    ['クイズ', '/challenge'],
    ['遊び方', '/challenge-guide'],
    ['About', '/about'],
    ['お題ライブラリ', '/challenge/library'],
    // 2026-12-05（本人 OK）：読みもの。記事のない言語では隠す（src/i18n/footer-guide-link.js）
    ['読みもの', '/guide/', true],
    ['製品版', '/product'],
    ['利用規約', '/terms'],
    ['プライバシー', '/privacy'],
    ['運営者情報', '/legal'],
  ];
  return (
    <footer style={{ padding: '24px 20px 32px', display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '10px 18px', position: 'relative', zIndex: 1 }}>
      {links.map(([label, href, guide]) => <a key={href} href={href} data-footer-guide={guide ? '' : undefined} data-native-copy={guide ? '' : undefined} style={{ color: theme.white, fontSize: 12, fontWeight: 800 }}>{label}</a>)}
    </footer>
  );
}

function ModeLink({ href, icon, title, note }) {
  return (
    <a href={href} style={{ minHeight: 112, padding: 12, borderRadius: 14, border: `2px solid ${theme.yellow}`, boxShadow: '3px 3px 0 #000', background: 'rgba(255,255,255,.2)', color: theme.white, textAlign: 'center', textDecoration: 'none' }}>
      <div style={{ fontSize: 28 }}>{icon}</div>
      <div style={{ marginTop: 4, fontSize: 12, fontWeight: 900, lineHeight: 1.5 }}>{title}</div>
      <span style={{ display: 'inline-block', marginTop: 7, padding: '3px 8px', borderRadius: 999, background: theme.yellow, color: theme.black, fontSize: 10, fontWeight: 900 }}>{note}</span>
    </a>
  );
}

function Pill({ children }) {
  return <span style={{ display: 'inline-flex', minHeight: 32, alignItems: 'center', padding: '5px 14px', borderRadius: 999, border: '2px solid currentColor', color: theme.white, fontFamily: theme.caption, fontSize: 11, letterSpacing: '.12em', fontWeight: 900 }}>{children}</span>;
}

function TitleSpark({ style }) {
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 28" style={{ position: 'absolute', height: 'auto', pointerEvents: 'none', ...style }}><path d="M12 0C12 9 9 14 0 14c9 0 12 5 12 14 0-9 3-14 12-14C15 14 12 9 12 0Z" fill="currentColor" /></svg>;
}

function Logo({ children, accent = false }) {
  return <div data-testid="top-title-line" style={{ color: theme.white, fontFamily: theme.display, fontSize: 'clamp(34px,10vw,48px)', fontWeight: 800, lineHeight: 1.3, textShadow: 'none', WebkitTextStroke: `3px ${theme.cyan}`, paintOrder: 'stroke fill' }}>
    <span style={{ position: 'relative', display: 'inline-block', isolation: 'isolate' }}>
      {accent && <span data-testid="top-title-accent" aria-hidden="true" style={{ position: 'absolute', left: '-2%', right: '-2%', bottom: '8%', height: '0.16em', borderRadius: '50% 35% 45% 30%', background: theme.yellow, transform: 'rotate(-2deg)', zIndex: -1, pointerEvents: 'none' }} />}
      {children}
    </span>
  </div>;
}

function Decor() {
  return <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: 'radial-gradient(circle at 12% 10%,rgba(255,255,255,.2) 0 5px,transparent 6px),radial-gradient(circle at 88% 20%,rgba(255,255,255,.15) 0 4px,transparent 5px)' }} />;
}

function pageStyle() {
  return {
    width: '100%',
    maxWidth: 600,
    minHeight: '100dvh',
    margin: '0 auto',
    background: theme.pink,
    color: theme.black,
    fontFamily: theme.body,
    position: 'relative',
    overflow: 'hidden',
  };
}

function contentWrap() {
  return { display: 'grid', gap: 18, maxWidth: 720, margin: '0 auto', padding: '24px 20px' };
}

function paragraph() {
  return { margin: '10px 0 0', fontSize: 14, lineHeight: 1.85, fontWeight: 700 };
}

function inputStyle() {
  return { width: '100%', minHeight: 50, padding: '11px 14px', border: `2.5px solid ${theme.black}`, borderRadius: 12, background: theme.white, color: theme.black, fontFamily: theme.body, fontSize: 16, fontWeight: 800, boxShadow: '2px 2px 0 #000', outline: 'none' };
}

function primaryButton() {
  return { width: '100%', minHeight: 60, padding: '14px 16px', alignItems: 'center', justifyContent: 'center', gap: 6, border: `2.5px solid ${theme.black}`, borderRadius: 14, background: theme.black, color: theme.white, boxShadow: `4px 4px 0 ${theme.cyan}`, fontFamily: theme.display, fontSize: 16, fontWeight: 800, lineHeight: 1.35, textAlign: 'center', cursor: 'pointer' };
}

function secondaryButton() {
  return { width: '100%', minHeight: 48, padding: '10px 14px', border: `2.5px solid ${theme.black}`, borderRadius: 12, background: theme.white, color: theme.black, boxShadow: `3px 3px 0 ${theme.yellow}`, fontFamily: theme.body, fontSize: 14, fontWeight: 900, lineHeight: 1.35, textAlign: 'center', cursor: 'pointer' };
}

function srOnly() {
  return { position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0,0,0,0)', whiteSpace: 'nowrap', border: 0 };
}

if (typeof document !== 'undefined') {
  const root = document.getElementById('root');
  if (isEnglish) {
    // 2026-12-22（見直し ③17）：日本語以外のページは、最初の HTML がもう訳されている。描き直しと訳を同じ処理の中で終え、
    // いったん日本語に戻った中身が画面や検索の読み取りに出ないようにする。
    ReactDOM.flushSync(() => ReactDOM.createRoot(root).render(<App />));
    localizeDom(document);
  } else if (root.dataset.prerendered === 'top' && (window.__INITIAL_SCREEN || 'top') === 'top') {
    ReactDOM.hydrateRoot(root, <App />);
  } else {
    root.removeAttribute('data-prerendered');
    ReactDOM.createRoot(root).render(<App />);
  }
}
