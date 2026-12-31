// クイズの画面：お題一覧（10問パック・はやり・公開のお題の例）。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。
import { challengeCopy } from '../../i18n/challenge-copy.js';
import { weeklyQuestionPacks, questionPackCards, questionPacks } from '../../challenge/packs.js';
import { activeSeasonalPacks, themePacks } from '../../challenge/seasonal-packs.js';
import { publicQuestionExamples } from '../../challenge/examples.js';
import { loadQuestionTrendMetrics } from '../../questions/catalog.js';
import { buildRecentQuestionGroups } from '../../questions/trends.js';
import { isEnglish, localizeDom, languagePrefix, currentLocale, translateText } from '../../i18n/runtime.js';
import { QUESTION_COUNT, app, allCards, state, questionCatalogReady } from '../../../challenge_game.js';
import { escapeHtml } from '../copy.js';
import { shell } from './common.js';

export { libraryView, scheduleLibraryTrends };

function weeklyPacksView() {
  const week = weeklyQuestionPacks(isEnglish);
  const packs = questionCatalogReady ? week.packs.filter(pack => questionPackCards(allCards, pack.slug, isEnglish, QUESTION_COUNT).length === QUESTION_COUNT) : [];
  return `<section class="challenge-panel" data-testid="weekly-question-packs">
    <h2>${escapeHtml(challengeCopy(currentLocale, 'weekly'))}</h2><time datetime="${week.weekStart}">${week.weekStart}</time>
    ${packs.length ? `<div class="challenge-library">${packs.map(pack => `<article><h3>${escapeHtml(translateText(pack.title))}</h3><p>${escapeHtml(translateText(pack.description))}</p><a class="challenge-secondary" href="${languagePrefix}/challenge?pack=${encodeURIComponent(pack.slug)}">${escapeHtml(translateText('この10問で作る'))}</a></article>`).join('')}</div>` : `<p>${escapeHtml(challengeCopy(currentLocale, 'empty'))}</p>`}
  </section>`;
}

// 2026-12-24（本人 OK）：いまの季節の10問パック（日本語だけ・季節が過ぎたら出ない）。
function seasonalPacksView() {
  const packs = activeSeasonalPacks(isEnglish);
  if (!packs.length) return '';
  return `<section class="challenge-panel" data-testid="seasonal-question-packs">
    <h2>いまの季節の10問</h2>
    <div class="challenge-library">${packs.map((pack) => `<article><h3><a href="/challenge/library/${encodeURIComponent(pack.slug)}" style="color:inherit;text-decoration:underline;text-underline-offset:.18em">${pack.band[0]} ${escapeHtml(pack.title)}</a></h3><p>${escapeHtml(pack.description)}</p><a class="challenge-secondary" href="/challenge?pack=${encodeURIComponent(pack.slug)}">この10問で作る</a></article>`).join('')}</div>
  </section>`;
}

// 2026-12-24（本人 OK）：テーマ別の「○○編」（日本語だけ・一年中）。招待の文と結果の画像が、その編の言葉に変わる。
function themePacksView() {
  const packs = themePacks(isEnglish);
  if (!packs.length) return '';
  return `<section class="challenge-panel" data-testid="theme-question-packs">
    <h2>テーマで選ぶ</h2>
    <p>招待の文と結果の画像も、選んだ編の言葉に変わります。</p>
    <div class="challenge-library">${packs.map((pack) => `<article><h3><a href="/challenge/library/${encodeURIComponent(pack.slug)}" style="color:inherit;text-decoration:underline;text-underline-offset:.18em">${escapeHtml(pack.title)}</a></h3><p>${escapeHtml(pack.description)}</p><a class="challenge-secondary" href="/challenge?pack=${encodeURIComponent(pack.slug)}">この10問で作る</a></article>`).join('')}</div>
  </section>`;
}

function libraryView() {
  const packs = questionPacks(isEnglish);
  return shell(
    '10 QUESTION PACKS',
    'お題ライブラリ',
    'テーマを選ぶだけで、10問をまとめてクイズにできます。',
    `${seasonalPacksView()}${themePacksView()}${weeklyPacksView()}<section class="challenge-panel">
      <p class="challenge-library-status">気分や相手に合うパックを選んでください。選んだ10問ですぐにクイズを作れます。</p>
      <div class="challenge-library challenge-pack-library" data-testid="question-library">
        ${packs.map((pack, packIndex) => {
          const cards = questionCatalogReady ? questionPackCards(allCards, pack.slug, isEnglish, QUESTION_COUNT) : [];
          return `<article class="challenge-library-card challenge-pack-card" data-pack="${escapeHtml(pack.slug)}">
              <a class="challenge-pack-image" href="${languagePrefix}/challenge?pack=${encodeURIComponent(pack.slug)}" tabindex="-1"><img src="${escapeHtml(pack.image)}" width="640" height="360" loading="${packIndex === 0 ? 'eager' : 'lazy'}" fetchpriority="${packIndex === 0 ? 'high' : 'auto'}" decoding="async"
                alt="${escapeHtml(isEnglish ? currentLocale === 'en' ? pack.title + ' illustration' : translateText(pack.title) : pack.title + 'のイメージ画像')}"></a><!-- 2026-12-31：絵を押しても、下のボタンと同じくこの10問で作る画面へ進む -->
            <div class="challenge-pack-copy">
              <span class="challenge-pack-count">10問パック</span>
              <h2>${['ja', 'en', 'es', 'pt'].includes(currentLocale) ? `<a href="${languagePrefix}/challenge/library/${encodeURIComponent(pack.slug)}" style="color:inherit;text-decoration:underline;text-underline-offset:.18em">${escapeHtml(pack.title)}</a>` : escapeHtml(pack.title)}</h2><!-- 2026-11-22（Gemini 見直し24）：題からパックの詳しいページ（会話のネタ・送り方）へ -->
              <p>${escapeHtml(pack.description)}</p>
              <details${questionCatalogReady ? '' : ' inert'}>
                <summary>入っている10問を見る</summary>
                <ol>${cards.map((card) => `<li>${escapeHtml(translateText(card.title))}</li>`).join('')}</ol>
              </details>
            </div>
            <div class="challenge-pack-actions">
              <a href="${languagePrefix}/challenge?pack=${encodeURIComponent(pack.slug)}">この10問で作る</a>
            </div>
          </article>`;
        }).join('')}
      </div>
      ${publicQuestionExamplesView()}
      ${recentQuestionTrendsView()}
      <a class="challenge-primary" href="${languagePrefix}/challenge">パックを使わず1問ずつ選ぶ</a>
    </section>`,
  );
}

function publicQuestionExamplesView() {
  return '<section class="challenge-library-examples" data-testid="public-question-examples"><h2>遊び方</h2><p>遊び方の見本です。実際の回答・利用実績ではありません。</p>' + /* 2026-12-03 (Astra #1-9): only after the review status of the questions has been read */ (questionCatalogReady ? publicQuestionExamples(allCards, isEnglish) : []).map(card => '<article class="challenge-trend-group"><h3>' + escapeHtml(translateText(card.title)) + '</h3><ol>' + card.choices.map(choice => '<li>' + escapeHtml(translateText(choice)) + '</li>').join('') + '</ol><p><strong>' + escapeHtml(translateText(card.choices[0])) + '</strong> = <strong>' + escapeHtml(translateText(card.choices[0])) + '</strong> → ○</p><p>答え合わせの例：出題者と同じ選択肢を選ぶと1問正解です。</p></article>').join('') + '</section>';
}

function recentQuestionTrendsView() {
  const groups = buildRecentQuestionGroups(allCards, state.questionTrends, 4);
  const sections = [{
    key: 'weekly',
    title: '今週よく選ばれたお題',
    description: '今週、作成されたクイズへよく入ったお題です。',
    items: groups.weekly,
  }, {
    key: 'low-skip',
    title: 'スキップ率が低いお題',
    description: '表示されたとき、そのまま選ばれやすかったお題です。',
    items: groups.lowSkip,
  }, {
    key: 'recent',
    title: '最近追加されたお題',
    description: '管理画面で最近採用された新しいお題です。',
    items: groups.recent,
  }].filter(section => section.items.length > 0);
  return `<section class="challenge-recent-trends" data-testid="recent-question-trends" ${sections.length ? '' : 'hidden'} aria-labelledby="recent-question-trends-title" aria-busy="${!state.questionTrendsLoaded}">
    <div class="challenge-recent-heading">
      <span class="challenge-pack-count">採用済みのお題だけ</span>
      <h2 id="recent-question-trends-title">最近人気</h2>
      <p>みんなの選び方を参考に、1問からクイズへ追加できます。</p>
    </div>
    <div class="challenge-trend-groups">
      ${sections.map((section) => trendGroupView(section)).join('')}
    </div>
  </section>`;
}

function trendGroupView(section) {
  return `<article class="challenge-trend-group" data-trend-group="${section.key}">
    <h3>${section.title}</h3>
    <p>${section.description}</p>
    ${section.items.length ? `<ul>
      ${section.items.map(({ card }) => `<li data-question-id="${escapeHtml(card.id)}">
        <div>
          <small>${escapeHtml(card.category || 'みんなのお題')}</small>
          <b>${escapeHtml(translateText(card.title))}</b>
        </div>
        <a href="${languagePrefix}/challenge?question=${encodeURIComponent(card.id)}">このお題を入れて作る</a>
      </li>`).join('')}
    </ul>` : '<p class="challenge-trend-empty">データが集まると表示します。</p>'}
  </article>`;
}

function scheduleLibraryTrends() {
  const section = app.querySelector('[data-testid="recent-question-trends"]');
  if (!section) return;
  const load = async () => {
    state.questionTrends = await loadQuestionTrendMetrics(isEnglish ? 'en' : 'ja');
    state.questionTrendsLoaded = true;
    if (state.mode !== 'library' || !section.isConnected) return;
    // Update only the optional statistics. Do not rebuild packs or close a
    // visitor's expanded question list when the background response arrives.
    const template = document.createElement('template');
    template.innerHTML = recentQuestionTrendsView();
    const updated = template.content.firstElementChild;
    section.replaceWith(updated);
    localizeDom(updated);
  };
  const anchor = app.querySelector('[data-testid="public-question-examples"]');
  if (typeof window.IntersectionObserver !== 'function' || !anchor) { void load(); return; }
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    void load();
  }, { rootMargin: '300px' });
  observer.observe(anchor);
}
