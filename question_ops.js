import { safetyFlagLabels } from './src/questions/safety.js';
import { assessQuestionQuality } from './src/questions/quality.js';
import {
  findSimilarQuestionsCooperative,
  questionSkipRate,
  sortQuestionsForOperations,
} from './src/questions/similarity.js';
import { OPERATIONS_PAGE_SIZE, pageWindow } from './src/questions/operations-pagination.js';
import { withSavedCatalog, withReviewedSubmission } from './src/questions/operations-state.js';
import { downloadQuestionBackup } from './src/questions/export.js';
import { languageNameJa } from './src/questions/question-language.js';
import {
  clearAdminSessionToken,
  getAdminSessionToken,
  hasTrustedAdminSession,
  restoreAdminSessionToken,
  revokeAdminSession,
  saveAdminSessionToken,
} from './src/admin/session-client.js';

const tokenInput = document.getElementById('adminToken');
const otpInput = document.getElementById('adminOtp');
const rememberDeviceInput = document.getElementById('rememberDevice');
const authPanel = document.getElementById('authPanel');
const forgetTrustedDeviceButton = document.getElementById('forgetTrustedDevice');
const dashboard = document.getElementById('dashboard');
const authStatus = document.getElementById('authStatus');
const staticQuestions = buildStaticQuestions();
const dirtyQuestionIds = new Set();
let overview = { catalog: [], submissions: [], selectionStats: [] };
let hasLoadedOverview = false;
let allQuestions = [];
let similarityMatches = new Map();
const catalogRowCache = new Map();
const pendingRowCache = new Map();
let catalogPage = 0;
let pendingOffset = 0;
let pendingTotal = 0;
let loading = false;
let loadController;
const busyButtons = new Map();
let needsFullOverviewRefresh = false;

sessionStorage.removeItem('live:admin-token');
tokenInput.value = '';
document.getElementById('loadQuestions').addEventListener('click', loadOverview);
document.getElementById('forgetSession').addEventListener('click', forgetAdminSession);
forgetTrustedDeviceButton.addEventListener('click', forgetAdminSession);
document.getElementById('questionSearch').addEventListener('input', () => { catalogPage = 0; renderAllQuestions(); });
document.getElementById('questionFilter').addEventListener('change', () => { catalogPage = 0; renderAllQuestions(); });
document.getElementById('questionSort').addEventListener('change', () => { catalogPage = 0; renderAllQuestions(); });
document.getElementById('questionPrevious').addEventListener('click', () => { catalogPage -= 1; renderAllQuestions(); });
document.getElementById('questionNext').addEventListener('click', () => { catalogPage += 1; renderAllQuestions(); });
document.getElementById('pendingPrevious').addEventListener('click', () => loadPendingPage(Math.max(0, pendingOffset - OPERATIONS_PAGE_SIZE)));
document.getElementById('pendingNext').addEventListener('click', () => loadPendingPage(pendingOffset + (overview.submissions || []).length));
document.getElementById('saveAllQuestions').addEventListener('click', saveAllQuestions);
document.getElementById('exportQuestionsCsv').addEventListener('click', exportQuestionsCsv);
document.getElementById('showQuarantined').addEventListener('click', () => {
  document.getElementById('questionSearch').value = '';
  document.getElementById('questionFilter').value = 'quarantined';
  catalogPage = 0;
  renderAllQuestions();
  document.getElementById('questionFilter').scrollIntoView({ block: 'center' });
});
// 2026-12-31：未保存の直しがあるときだけ、閉じる・読み込み直す前に確かめる
window.addEventListener('beforeunload', (event) => {
  if (!hasUnsavedEdits()) return;
  event.preventDefault();
  event.returnValue = '';
});
void restoreAdminSessionToken().then((restored) => { if (restored) void loadOverview(); });

async function loadOverview({ snapshot = null } = {}) {
  if (loading) return;
  const controller = new AbortController();
  loadController = controller;
  setLoading(true);
  showStatus('問題を読み込んでいます…');
  try {
    if (tokenInput.value.trim() || otpInput.value.trim()) await createAdminSession();
    else if (!getAdminSessionToken() && !await restoreAdminSessionToken()) throw apiError('admin-session-required', 401);
    const nextOverview = snapshot || await adminApi(`/api/questions/admin/overview?submissionOffset=${pendingOffset}`);
    if (!snapshot) needsFullOverviewRefresh = false;
    if (controller.signal.aborted) return;
    overview = nextOverview;
    hasLoadedOverview = true;
    pendingTotal = Number(overview.submissionPagination?.total ?? (overview.submissions || []).filter((item) => item.status === 'pending').length);
    allQuestions = sortQuestionsForOperations(mergeQuestionSelectionStats(
      mergeQuestionOverview(staticQuestions, overview.catalog),
      overview.selectionStats,
    ));
    similarityMatches = await findSimilarQuestionsCooperative([
      ...allQuestions,
      ...(overview.submissions || []).filter((item) => item.status === 'pending'),
    ], 0.58, { signal: controller.signal, onProgress: showComparisonProgress });
    discardCleanCachedRows(catalogRowCache);
    discardCleanCachedRows(pendingRowCache);
    dashboard.hidden = false;
    setAuthenticatedUi(true);
    renderPending();
    renderAllQuestions();
    showStatus('読み込みました。問題は50問ずつ表示します。ページを移動しても未保存の編集は保持されます。');
    return true;
  } catch (error) {
    if (error.name === 'AbortError' || controller.signal.aborted) return;
    if (error.status === 401) clearAdminSessionToken();
    // Read budgets must not discard loaded decisions or unsaved edits.
    const keepLoaded = hasLoadedOverview && error.status !== 401 && error.status !== 403;
    dashboard.hidden = !keepLoaded;
    setAuthenticatedUi(keepLoaded);
    showStatus(humanError(error), true);
  } finally {
    if (loadController === controller) { setLoading(false); loadController = null; }
  }
}

async function loadPendingPage(offset) {
  if (loading) return;
  const controller = new AbortController();
  loadController = controller;
  setLoading(true);
  showStatus('審査待ちの次のページを読み込んでいます…');
  try {
    const next = await adminApi(`/api/questions/admin/overview?submissionOffset=${offset}&view=pending`);
    if (controller.signal.aborted) return;
    const submissions = next.submissions || [];
    const matches = await findSimilarQuestionsCooperative([...allQuestions, ...submissions.filter((item) => item.status === 'pending')], 0.58, {
      signal: controller.signal, onProgress: showComparisonProgress,
      compareIds: new Set(submissions.map((item) => String(item.id))),
    });
    overview.submissions = submissions;
    pendingOffset = Number(next.submissionPagination?.offset ?? offset);
    pendingTotal = Number(next.submissionPagination?.total ?? submissions.length);
    for (const [id, candidates] of matches) similarityMatches.set(id, candidates);
    renderPending();
    showStatus('審査待ちのページを表示しました。未保存の編集はこの画面を閉じるまで保持されます。');
  } catch (error) {
    if (error.name !== 'AbortError' && !controller.signal.aborted) showFailure(error);
  } finally {
    if (loadController === controller) { setLoading(false); loadController = null; }
  }
}

function showComparisonProgress({ completed, total }) {
  showStatus(`類似候補を確認しています… ${total ? Math.floor(completed / total * 100) : 100}%`);
}

function setLoading(value) {
  if (value) {
    for (const button of dashboard.querySelectorAll('button')) {
      if (!busyButtons.has(button)) busyButtons.set(button, button.disabled);
      button.disabled = true;
    }
  } else {
    for (const [button, disabled] of busyButtons) button.disabled = disabled;
    busyButtons.clear();
  }
  loading = value;
  document.getElementById('loadQuestions').disabled = value;
  document.getElementById('questionSearch').disabled = value;
  document.getElementById('questionFilter').disabled = value;
  document.getElementById('questionSort').disabled = value;
  dashboard.setAttribute('aria-busy', String(value));
  updatePageControls();
}

function hasDirtyRow(rows) {
  return rows.some((row) => row.classList.contains('dirty') || row.querySelector('.dirty'));
}

function hasUnsavedEdits() {
  return dirtyQuestionIds.size > 0 || [...catalogRowCache.values(), ...pendingRowCache.values()].some(hasDirtyRow);
}

function discardCleanCachedRows(cache) {
  for (const [id, rows] of cache) {
    if (!hasDirtyRow(rows)) cache.delete(id);
  }
}

// 2026-12-31：操作の失敗を必ず画面に出す。ログインが切れたときは認証の欄を出し、直しかけの行はそのまま残す
// （認証し直して読み込むと、未保存の行は残ったまま続けられる）。
function showFailure(error) {
  if (error?.status === 401) {
    clearAdminSessionToken();
    setAuthenticatedUi(false);
    authPanel.scrollIntoView({ block: 'start' });
  }
  showStatus(humanError(error), true);
}

// ほかの画面や通報で先に変わっていたお題は、保存せずに最新の内容へ読み直す（ほかの行の直しは残す）
async function handleSaveFailure(error, id) {
  if (error?.message !== 'question-catalog-conflict') return showFailure(error);
  const title = catalogRowCache.get(String(id))?.[0]?.querySelector('[data-field="title"]')?.value.trim() || id;
  dirtyQuestionIds.delete(String(id));
  catalogRowCache.delete(String(id));
  await reloadAfterConflict(title);
}

async function reloadAfterConflict(title) {
  const reloaded = await loadOverview();
  if (!getAdminSessionToken()) return;
  showStatus(reloaded
    ? `「${title}」はほかで変わっていたので、保存していません。最新の内容を読み直しました。もう一度直してください。`
    : `「${title}」はほかで変わっていたので、保存していません。読み直しもできませんでした。通信を確かめて、画面を開き直してください。`, true);
}

// 比較欄の1枚を、最新の内容で描き直す（同じ行のほかの直しは残す）
function redrawComparisonCard(card) {
  const comparisonId = card.closest('[data-comparison]')?.dataset.comparison;
  const item = allQuestions.find((question) => String(question.id) === card.dataset.compareCatalog);
  if (!comparisonId || !item) return;
  const holder = document.createElement('div');
  holder.innerHTML = comparisonCard(html(card.querySelector('.pill').textContent), item, comparisonId);
  bindComparisonEditors(holder);
  card.replaceWith(holder.firstElementChild);
}

function updatePageControls() {
  document.getElementById('pendingPrevious').disabled = loading || pendingOffset === 0;
  const visiblePending = (overview.submissions || []).filter(item => item.status === 'pending').length;
  document.getElementById('pendingNext').disabled = loading || pendingOffset + visiblePending >= pendingTotal;
  document.getElementById('pendingPageStatus').textContent = pendingTotal
    ? `${pendingOffset + 1}〜${Math.min(pendingOffset + visiblePending, pendingTotal)}問／審査待ち全${pendingTotal}問`
    : '審査待ち0問';
  const total = Number(document.getElementById('questionPageStatus').dataset.total || 0);
  document.getElementById('questionPrevious').disabled = loading || catalogPage === 0;
  document.getElementById('questionNext').disabled = loading || (catalogPage + 1) * OPERATIONS_PAGE_SIZE >= total;
}

function appendCachedRows(target, items, cache, rowHtml, bind) {
  const body = target.querySelector('tbody');
  for (const item of items) {
    const id = String(item.id);
    if (!cache.has(id)) {
      const table = document.createElement('table');
      table.innerHTML = `<tbody>${rowHtml(item)}</tbody>`;
      bind(table.tBodies[0]);
      cache.set(id, Array.from(table.tBodies[0].children));
    }
    body.append(...cache.get(id));
  }
}

async function createAdminSession() {
  const response = await fetch('/api/questions/admin/session', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-live-admin-token': tokenInput.value.trim(),
      'x-live-admin-otp': otpInput.value.trim(),
      'x-live-admin-remember': rememberDeviceInput.checked ? '1' : '0',
    },
    body: '{}',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw apiError(data.error || 'request-failed', response.status);
  saveAdminSessionToken(data.csrfToken, Boolean(data.trusted));
  tokenInput.value = '';
  otpInput.value = '';
  showStatus(`二要素認証に成功しました。管理セッション有効期限：${formatDate(data.expiresAt)}`);
}

function setAuthenticatedUi(authenticated) {
  authPanel.hidden = authenticated;
  forgetTrustedDeviceButton.hidden = !authenticated || !hasTrustedAdminSession();
}

async function forgetAdminSession() {
  // 2026-12-31：サーバーで解除できなかったときは「解除しました」と出さない（共用の端末で次の人が入れてしまう）
  if (!await revokeAdminSession()) {
    showStatus('この端末の認証を解除できませんでした。通信を確かめて、もう一度押してください。', true);
    return;
  }
  loadController?.abort();
  tokenInput.value = '';
  otpInput.value = '';
  dashboard.hidden = true;
  setAuthenticatedUi(false);
  allQuestions = [];
  overview = { catalog: [], submissions: [], selectionStats: [] };
  hasLoadedOverview = false;
  catalogRowCache.clear(); pendingRowCache.clear(); dirtyQuestionIds.clear();
  document.getElementById('allQuestions').textContent = '';
  document.getElementById('pendingSubmissions').textContent = '';
  showStatus('この端末に保存した管理認証を解除しました。');
}

function renderPending() {
  const pending = (overview.submissions || []).filter((item) => item.status === 'pending');
  const target = document.getElementById('pendingSubmissions');
  target.innerHTML = pending.length ? `
    <div class="table-wrap pending-table">
      <table class="question-table">
        <thead><tr>
          <th class="question-col">問題文</th>
          ${choiceHeaders()}
          <th class="quality-col">会話品質</th>
          <th class="similar-col">類似候補</th>
          <th class="action-col">審査</th>
        </tr></thead>
        <tbody></tbody>
      </table>
    </div>
  ` : '<div class="empty">審査待ちのお題はありません。</div>';
  if (pending.length) appendCachedRows(target, pending.slice(0, OPERATIONS_PAGE_SIZE), pendingRowCache, pendingRow, bindPendingRows);
  updatePageControls();
}

function bindPendingRows(target) {
  target.querySelectorAll('[data-submission] input,[data-submission] textarea').forEach((control) => control.addEventListener('input', () => control.closest('[data-submission]').classList.add('dirty')));
  target.querySelectorAll('[data-approve]').forEach((button) => button.addEventListener('click', () => review(button.dataset.approve, 'approved')));
  target.querySelectorAll('[data-reject]').forEach((button) => button.addEventListener('click', () => review(button.dataset.reject, 'rejected')));
  bindComparisonButtons(target);
  bindComparisonEditors(target);
  bindQualityEditors(target);
}

// 2026-12-05（F1 Gemini 9・Codex 10）：終わった呼び方は使わない。どの言語の画面から送られたかを出す
// （審査のときに本文の言語を確かめられるように。採用するとその言語の画面だけに出る）。
function submissionSourceLabel(item) {
  if (String(item.sourceMode || '').startsWith('live-challenge')) return 'LIVE版から（過去の投稿）';
  return `クイズ（${languageNameJa(item.language)}）から`;
}

function pendingRow(item) {
  const matches = topMatches(item.id);
  return `
    <tr data-submission="${attr(item.id)}">
      <td>
        <textarea class="sheet-input sheet-title" data-field="title" maxlength="180">${html(item.title)}</textarea>
        <div class="meta">
          <span class="pill warning">審査待ち</span>
          <span class="pill">${html(submissionSourceLabel(item))}</span>
          ${(item.safetyFlags || []).length ? `<span class="pill critical">重点審査：${html(safetyFlagLabels(item.safetyFlags).join('・'))}</span>` : ''}
          <br>送信：${formatDate(item.submittedAt)}
        </div>
        <input data-field="reviewNote" maxlength="300" placeholder="審査メモ（非公開）" value="${attr(item.reviewNote || '')}">
      </td>
      ${choiceCells(item)}
      <td class="quality-col" data-quality-cell>${qualityCell(item, matches)}</td>
      <td>${similarityCell(item.id, matches)}</td>
      <td>
        <div class="row-actions">
          <button class="button compact good" data-approve="${attr(item.id)}">採用</button>
          <button class="button compact danger" data-reject="${attr(item.id)}">却下</button>
        </div>
      </td>
    </tr>
    ${comparisonRow(item.id, item, matches, 9)}
  `;
}

function renderAllQuestions() {
  const query = normalizeSearch(document.getElementById('questionSearch').value);
  const filter = document.getElementById('questionFilter').value;
  const skipOrder = document.getElementById('questionSort').value === 'asc' ? 'asc' : 'desc';
  const filtered = sortQuestionsForOperations(allQuestions.filter((item) => {
    const searchable = normalizeSearch(`${item.id} ${item.title} ${(item.choices || []).join(' ')}`);
    const textMatches = !query || searchable.includes(query);
    const matches = similarityMatches.get(String(item.id)) || [];
    const filterMatches = filter === 'all'
      || filter === item.status
      || filter === 'similar' && matches.length
      || filter === 'quality' && assessQuestionQuality(item, { similarMatches: matches }).status !== 'ready'
      || filter === 'custom' && item.sourceKind === 'custom' && item.status === 'approved';
    return textMatches && filterMatches;
  }), { skipOrder });
  const approvedCount = allQuestions.filter((item) => item.status === 'approved').length;
  const heldCount = allQuestions.filter((item) => item.status === 'held').length;
  const disabledCount = allQuestions.filter((item) => item.status === 'disabled').length;
  const quarantinedCount = allQuestions.filter((item) => item.status === 'quarantined').length;
  document.querySelector('#questionFilter option[value="quarantined"]').textContent = `隔離のみ（${quarantinedCount}問）`;
  document.getElementById('quarantineNotice').hidden = quarantinedCount === 0;
  document.getElementById('quarantineNoticeText').textContent = `通報で隠れたお題が${quarantinedCount}問あります。`;
  const similarCount = allQuestions.filter((item) => (similarityMatches.get(String(item.id)) || []).length).length;
  const qualityReviewCount = allQuestions.filter((item) => assessQuestionQuality(item, {
    similarMatches: similarityMatches.get(String(item.id)) || [],
  }).status !== 'ready').length;
  const window = pageWindow(filtered, catalogPage);
  catalogPage = window.page;
  document.getElementById('questionCount').textContent = `${window.items.length}問を表示（対象${filtered.length}問／採用${approvedCount}問／保留${heldCount}問／無効化${disabledCount}問／隔離${quarantinedCount}問／全${allQuestions.length}問）`;
  const pageStatus = document.getElementById('questionPageStatus');
  pageStatus.dataset.total = String(filtered.length);
  pageStatus.textContent = filtered.length ? `${window.start + 1}〜${window.start + window.items.length}問／対象${filtered.length}問` : '該当0問';
  document.getElementById('similaritySummary').textContent = `類似候補：${similarCount}問`;
  document.getElementById('qualitySummary').textContent = `品質要確認：${qualityReviewCount}問`;
  const target = document.getElementById('allQuestions');
  target.innerHTML = filtered.length ? `
    <div class="table-wrap">
      <table class="question-table">
        <thead><tr>
          <th class="status-col">採用</th>
          <th class="status-col">保留</th>
          <th class="status-col">無効化</th>
          <th class="question-col">問題文</th>
          ${choiceHeaders()}
          <th class="skip-col">スキップ率<br>（${skipOrder === 'desc' ? '高い順' : '低い順'}）</th>
          <th class="quality-col">会話品質</th>
          <th class="similar-col">類似候補</th>
          <th class="action-col">保存</th>
        </tr></thead>
        <tbody></tbody>
      </table>
    </div>
  ` : '<div class="empty">条件に一致するお題はありません。</div>';
  if (window.items.length) appendCachedRows(target, window.items, catalogRowCache, questionRow, bindCatalogRows);
  updateBulkButton();
  updatePageControls();
}

function bindCatalogRows(target) {
  target.querySelectorAll('[data-save]').forEach((button) => button.addEventListener('click', () => saveQuestion(button.dataset.save)));
  target.querySelectorAll('input,textarea').forEach((control) => control.addEventListener('input', () => {
    const row = control.closest('[data-catalog]');
    markDirty(row);
    updateQualityCell(row);
  }));
  target.querySelectorAll('[data-status]').forEach((control) => control.addEventListener('change', () => {
    const row = control.closest('[data-catalog]');
    row.dataset.statusRow = control.value;
    markDirty(row);
  }));
  bindModerationActions(target);
  bindComparisonButtons(target);
  bindComparisonEditors(target);
  bindQualityEditors(target);
  updateBulkButton();
}

function questionRow(item) {
  const id = String(item.id);
  const status = normalizeCatalogStatus(item.status);
  const matches = topMatches(id);
  return `
    <tr data-catalog="${attr(id)}" data-status-row="${status}" data-updated-at="${Number(item.updatedAt) || 0}">
      <td class="status-col"><label class="status-choice"><input type="radio" name="status-${attr(id)}" data-status value="approved" ${status === 'approved' ? 'checked' : ''}><span>採用</span></label></td>
      <td class="status-col"><label class="status-choice held"><input type="radio" name="status-${attr(id)}" data-status value="held" ${status === 'held' ? 'checked' : ''}><span>保留</span></label></td>
      <td class="status-col"><label class="status-choice disabled"><input type="radio" name="status-${attr(id)}" data-status value="disabled" ${status === 'disabled' ? 'checked' : ''}><span>無効</span></label></td>
      <td>
        <textarea class="sheet-input sheet-title" data-field="title" maxlength="180">${html(item.title)}</textarea>
        <div class="meta">
          <span class="pill ${item.sourceKind === 'custom' ? 'info' : item.sourceKind === 'candidate' ? 'warning' : ''}">${sourceKindLabel(item.sourceKind)}</span>
          <span class="pill">${html(id)}</span>
          ${item.status === 'quarantined' ? '<span class="pill critical">一時隔離中</span>' : ''}
          ${item.reportCount ? `<span class="pill critical">通報${item.reportCount}件</span>` : ''}
        </div>
        ${item.status === 'quarantined' ? `<div class="row-actions quarantine-actions"><button class="button compact good" data-quarantine-action="restore" data-question-id="${attr(id)}">隔離前の状態へ復元</button><button class="button compact danger" data-quarantine-action="disable" data-question-id="${attr(id)}">無効化を確定</button></div>` : ''}
        ${reportsForQuestion(id).map((report) => `<div class="meta">${html(report.reason)}：${html(report.detail || '詳細なし')} <button class="button compact secondary" data-question-reporter-action="${report.reporterRestricted ? 'restore' : 'restrict'}" data-reporter-hash="${attr(report.reporterHash)}">${report.reporterRestricted ? '通報制限を解除' : '通報者を制限'}</button></div>`).join('')}
      </td>
      ${choiceCells(item)}
      <td class="skip-col">${skipRateCell(item)}</td>
      <td class="quality-col" data-quality-cell>${qualityCell(item, matches)}</td>
      <td>${similarityCell(id, matches)}</td>
      <td>
        <div class="row-actions">
          <button class="button compact" data-save="${attr(id)}">この行を保存</button>
          <span class="dirty-mark">未保存</span>
        </div>
      </td>
    </tr>
    ${comparisonRow(id, item, matches, 13)}
  `;
}

function choiceHeaders() {
  return [1, 2, 3, 4, 5].map((number) => `<th class="choice-col">選択肢${number}</th>`).join('');
}

function choiceCells(item) {
  return (item.choices || []).slice(0, 5).map((choice, index) => `
    <td><input class="sheet-input" data-choice="${index}" maxlength="60" value="${attr(choice)}"></td>
  `).join('');
}

function qualityCell(item, matches = []) {
  const assessment = assessQuestionQuality(item, { similarMatches: matches });
  const issueClass = assessment.status === 'needs-fix' ? 'critical' : assessment.status === 'review' ? 'warning' : 'good';
  const issueSummary = assessment.issues.length
    ? assessment.issues.map((issue) => `<span class="pill ${issue.severity === 'critical' ? 'critical' : 'warning'}">${html(issue.label)}</span>`).join('')
    : '<span class="pill info">品質基準を満たす</span>';
  const detail = assessment.issues.length
    ? `
      <details class="quality-detail">
        <summary>修正点を見る</summary>
        <ul>${assessment.issues.map((issue) => `
          <li>
            <strong>${html(issue.label)}</strong>
            <span>${html(issue.detail)}</span>
            <em>${html(issue.suggestion)}</em>
          </li>
        `).join('')}</ul>
      </details>
    `
    : `<span class="meta">${html(assessment.strengths.join(' '))}</span>`;
  return `
    <strong class="quality-score ${issueClass}">${assessment.score}点・${html(assessment.statusLabel)}</strong>
    <div>${issueSummary}</div>
    ${detail}
  `;
}

function updateQualityCell(row) {
  if (!row) return;
  const target = row.querySelector('[data-quality-cell]');
  if (!target) return;
  const id = String(row.dataset.catalog || row.dataset.submission || '');
  const original = allQuestions.find((item) => String(item.id) === id)
    || (overview.submissions || []).find((item) => String(item.id) === id)
    || {};
  const item = {
    ...readQuestionRow(row),
    id,
    language: original.language,
  };
  target.innerHTML = qualityCell(item, topMatches(id));
}

function bindQualityEditors(container) {
  container.querySelectorAll('[data-submission]').forEach((row) => {
    row.querySelectorAll('[data-field="title"],[data-choice]').forEach((control) => {
      control.addEventListener('input', () => updateQualityCell(row));
    });
  });
}

function bindModerationActions(container) {
  container.querySelectorAll('[data-quarantine-action]').forEach((button) => button.addEventListener('click', async () => {
    const id = String(button.dataset.questionId || '');
    const current = allQuestions.find((item) => String(item.id) === id);
    const row = button.closest('[data-catalog]');
    if (!current || !row) return;
    const targetStatus = button.dataset.quarantineAction === 'disable'
      ? 'disabled'
      : ['approved', 'held', 'disabled'].includes(current.previousStatus) ? current.previousStatus : 'approved';
    const radio = row.querySelector(`[data-status][value="${targetStatus}"]`);
    const before = { status: row.dataset.statusRow, checked: row.querySelector('[data-status]:checked') };
    if (radio) radio.checked = true;
    row.dataset.statusRow = targetStatus;
    if (await saveQuestion(id)) return;
    // 保存できなかったら、行の見た目を元に戻す
    if (radio) radio.checked = false;
    if (before.checked) before.checked.checked = true;
    row.dataset.statusRow = before.status;
  }));
  container.querySelectorAll('[data-question-reporter-action]').forEach((button) => button.addEventListener('click', async () => {
    const action = button.dataset.questionReporterAction === 'restore' ? 'restore' : 'restrict';
    if (action === 'restrict' && !confirm('この通報者からの通報を30日間制限しますか？')) return;
    if (loading) return;
    try {
      await adminApi(`/api/questions/admin/reporters/${button.dataset.reporterHash}/${action}`, {
        method: 'POST', body: JSON.stringify({ reason: '運営判断による通報制限' }),
      });
    } catch (error) {
      showFailure(error);
      return;
    }
    await loadOverview();
  }));
}

function similarityCell(id, matches) {
  if (!matches.length) return '<span class="meta">なし</span>';
  const first = matches[0];
  return `
    <span class="pill similar">類似候補 ${Math.round(first.score * 100)}%</span>
    <div class="meta">${html(first.title)}</div>
    <button class="button compact secondary" data-compare="${attr(id)}">並べて比較</button>
  `;
}

function comparisonRow(id, item, matches, columnCount) {
  if (!matches.length) return '';
  return `
    <tr class="compare-row" data-comparison="${attr(id)}" hidden>
      <td colspan="${Number(columnCount) || 1}">
        <div class="comparison-grid"></div>
      </td>
    </tr>
  `;
}

function comparisonCard(label, item, comparisonId) {
  const catalogItem = allQuestions.find((question) => String(question.id) === String(item.id));
  if (!catalogItem) return readOnlyComparisonCard(label, item);
  const status = normalizeCatalogStatus(catalogItem.status);
  const radioName = `compare-status-${comparisonId}-${catalogItem.id}`;
  return `
    <div class="comparison-card" data-compare-catalog="${attr(catalogItem.id)}" data-status-row="${status}" data-updated-at="${Number(catalogItem.updatedAt) || 0}">
      <div class="comparison-card-head">
        <span class="pill similar">${label}</span>
        <span class="pill">${html(catalogItem.id)}</span>
      </div>
      <div class="comparison-status" role="group" aria-label="${attr(catalogItem.title)}の掲載状態">
        <label class="status-choice"><input type="radio" name="${attr(radioName)}" data-compare-status value="approved" ${status === 'approved' ? 'checked' : ''}><span>採用</span></label>
        <label class="status-choice held"><input type="radio" name="${attr(radioName)}" data-compare-status value="held" ${status === 'held' ? 'checked' : ''}><span>保留</span></label>
        <label class="status-choice disabled"><input type="radio" name="${attr(radioName)}" data-compare-status value="disabled" ${status === 'disabled' ? 'checked' : ''}><span>無効</span></label>
      </div>
      <label class="comparison-field">
        <span>問題文</span>
        <textarea class="sheet-input sheet-title" data-field="title" maxlength="180">${html(catalogItem.title)}</textarea>
      </label>
      <div class="comparison-choices">
        ${(catalogItem.choices || []).slice(0, 5).map((choice, index) => `
          <label class="comparison-field">
            <span>選択肢${index + 1}</span>
            <input class="sheet-input" data-choice="${index}" maxlength="60" value="${attr(choice)}">
          </label>
        `).join('')}
      </div>
      <div class="comparison-actions">
        <button class="button compact" data-compare-save="${attr(catalogItem.id)}">この問題を保存</button>
        <span class="dirty-mark">未保存</span>
      </div>
    </div>
  `;
}

function readOnlyComparisonCard(label, item) {
  return `
    <div class="comparison-card comparison-card-readonly">
      <span class="pill similar">${label}</span>
      <strong>${html(item.title)}</strong>
      <ol>${(item.choices || []).map((choice) => `<li>${html(choice)}</li>`).join('')}</ol>
      <span class="meta">審査待ちのお題は上の審査欄で編集してください。</span>
    </div>
  `;
}

function bindComparisonButtons(container) {
  container.querySelectorAll('[data-compare]').forEach((button) => button.addEventListener('click', () => {
    const comparison = button.closest('tbody')?.querySelector(`[data-comparison="${CSS.escape(button.dataset.compare)}"]`);
    if (!comparison) return;
    if (!comparison.dataset.rendered) {
      const id = String(button.dataset.compare);
      const item = allQuestions.find((question) => String(question.id) === id)
        || (overview.submissions || []).find((question) => String(question.id) === id);
      if (!item) return;
      comparison.querySelector('.comparison-grid').innerHTML = comparisonCard('この問題', item, id)
        + topMatches(id).map((match, index) => comparisonCard(`類似候補${index + 1}（${Math.round(match.score * 100)}%）`, match, id)).join('');
      comparison.dataset.rendered = 'true';
      bindComparisonEditors(comparison);
    }
    comparison.hidden = !comparison.hidden;
    button.textContent = comparison.hidden ? '並べて比較' : '比較を閉じる';
  }));
}

function bindComparisonEditors(container) {
  container.querySelectorAll('[data-compare-catalog]').forEach((card) => {
    card.querySelectorAll('input,textarea').forEach((control) => control.addEventListener('input', () => {
      card.classList.add('dirty');
    }));
    card.querySelectorAll('[data-compare-status]').forEach((control) => control.addEventListener('change', () => {
      card.dataset.statusRow = control.value;
      card.classList.add('dirty');
    }));
  });
  container.querySelectorAll('[data-compare-save]').forEach((button) => button.addEventListener('click', () => {
    saveComparisonQuestion(button.closest('[data-compare-catalog]'));
  }));
}

function topMatches(id) {
  return (similarityMatches.get(String(id)) || []).slice(0, 3);
}

async function review(id, decision) {
  if (loading) return;
  const row = document.querySelector(`[data-submission="${CSS.escape(id)}"]`);
  if (!row) return;
  if (decision === 'rejected' && !confirm('この掲載候補を却下しますか？')) return;
  try {
    // 2026-12-05（F1 Gemini 6・Codex 10）：採用するお題の分類は投稿した画面の言語で決める（日本語は「みんなのお題」）
    const submission = (overview.submissions || []).find((item) => String(item.id) === String(id));
    const body = decision === 'approved' ? { ...readQuestionRow(row), category: (submission?.language || 'ja') === 'ja' ? 'みんなのお題' : 'Community questions' } : {
      decision,
      reviewNote: row.querySelector('[data-field="reviewNote"]').value.trim(),
    };
    if (decision === 'approved') {
      const assessment = assessQuestionQuality(body, { similarMatches: topMatches(id) });
      const issueNames = assessment.issues.map((issue) => issue.label).join('、');
      const message = assessment.status === 'ready'
        ? '品質基準を満たしています。クイズの出題候補として公開・採用しますか？'
        : `自動審査は「${assessment.statusLabel}（${assessment.score}点）」です。\n${issueNames}\n編集内容を確認したうえで採用しますか？`;
      if (!confirm(message)) return;
    }
    body.decision = decision;
    setLoading(true);
    const result = await adminApi(`/api/questions/admin/submissions/${id}/review`, { method: 'POST', body: JSON.stringify(body) });
    if (!getAdminSessionToken()) return;
    const snapshot = withReviewedSubmission(overview, result, pendingTotal, pendingOffset);
    pendingRowCache.delete(String(id));
    if (!snapshot) pendingOffset = 0; // Older server response: safely resync, never resend the review.
    setLoading(false);
    await loadOverview({ snapshot });
    if (snapshot && !overview.submissions.length && pendingTotal > 0) {
      await loadPendingPage(Math.max(0, Math.min(pendingOffset, pendingTotal - OPERATIONS_PAGE_SIZE)));
    }
  } catch (error) {
    alert(humanError(error));
    if (error.status === 401) showFailure(error);
  } finally {
    setLoading(false);
  }
}

// 保存できたら true。1行だけの保存（reload）の失敗はここで画面に出し、まとめて保存の失敗は呼ぶ側へ渡す。
async function saveQuestion(id, { reload = true } = {}) {
  if (loading) return false;
  const row = document.querySelector(`[data-catalog="${CSS.escape(id)}"]`) || catalogRowCache.get(String(id))?.[0];
  const current = allQuestions.find((item) => String(item.id) === String(id));
  if (!row || !current) return false;
  const body = {
    ...readQuestionRow(row),
    updatedAt: Number(row.dataset.updatedAt) || 0,
    // 2026-12-05（F1 Gemini 6）：分類は元のお題のまま送る（前は保存のたびに全部「みんなのお題」に書き換わった）
    category: current.category || 'みんなのお題',
    sourceKind: current.sourceKind,
    sourceRef: current.sourceRef || current.id,
    status: normalizeCatalogStatus(row.querySelector('[data-status]:checked')?.value || current.status),
  };
  setLoading(true);
  let result;
  try {
    result = await adminApi(`/api/questions/admin/catalog/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) });
  } catch (error) {
    if (!reload) throw error;
    setLoading(false);
    await handleSaveFailure(error, id);
    return false;
  } finally { setLoading(false); }
  if (!getAdminSessionToken()) return false;
  const snapshot = withSavedCatalog(overview, result.question);
  if (snapshot) overview = snapshot;
  else needsFullOverviewRefresh = true;
  dirtyQuestionIds.delete(String(id));
  catalogRowCache.delete(String(id));
  if (reload) {
    showStatus(`「${body.title}」を${statusLabel(body.status)}として保存しました。`);
    await loadOverview({ snapshot: needsFullOverviewRefresh ? null : overview });
  }
  return true;
}

async function saveComparisonQuestion(card) {
  if (loading) return;
  if (!card) return;
  const id = String(card.dataset.compareCatalog || '');
  const current = allQuestions.find((item) => String(item.id) === id);
  if (!current) return;
  const button = card.querySelector('[data-compare-save]');
  const body = {
    ...readQuestionRow(card),
    updatedAt: Number(card.dataset.updatedAt) || 0,
    category: current.category || 'みんなのお題',
    sourceKind: current.sourceKind,
    sourceRef: current.sourceRef || current.id,
    status: normalizeCatalogStatus(card.querySelector('[data-compare-status]:checked')?.value || current.status),
  };
  button.disabled = true;
  button.textContent = '保存中';
  try {
    setLoading(true);
    const result = await adminApi(`/api/questions/admin/catalog/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
    if (!getAdminSessionToken()) return;
    const snapshot = withSavedCatalog(overview, result.question);
    if (snapshot) overview = snapshot;
    card.classList.remove('dirty');
    card.dataset.updatedAt = Number(result.question?.updatedAt) || 0;
    showStatus(`比較欄の「${body.title}」を${statusLabel(body.status)}として保存しました。`);
    setLoading(false);
    await loadOverview({ snapshot: snapshot && !needsFullOverviewRefresh ? overview : null });
  } catch (error) {
    setLoading(false);
    if (error.message === 'question-catalog-conflict') {
      card.classList.remove('dirty');
      await reloadAfterConflict(body.title);
      redrawComparisonCard(card);
    } else showFailure(error);
  } finally {
    setLoading(false);
    button.disabled = false;
    button.textContent = 'この問題を保存';
  }
}

async function saveAllQuestions() {
  if (loading) return;
  const ids = [...dirtyQuestionIds];
  if (!ids.length) return;
  const button = document.getElementById('saveAllQuestions');
  button.disabled = true;
  button.textContent = `保存中 0/${ids.length}`;
  let savingId = '';
  try {
    for (let index = 0; index < ids.length; index += 1) {
      savingId = ids[index];
      await saveQuestion(savingId, { reload: false });
      button.textContent = `保存中 ${index + 1}/${ids.length}`;
    }
    showStatus(`${ids.length}問の変更を保存しました。`);
    await loadOverview({ snapshot: needsFullOverviewRefresh ? null : overview });
  } catch (error) {
    await handleSaveFailure(error, savingId);
    updateBulkButton();
  }
}

function exportQuestionsCsv() {
  if (!allQuestions.length) return;
  if (dirtyQuestionIds.size && !confirm('未保存の変更はバックアップに含まれません。保存済みの内容で続けますか？')) return;
  try {
    const result = downloadQuestionBackup(allQuestions);
    showStatus(`採用・保留・無効化を含む全${result.count}問をスプレッドシート用CSVに保存しました。`);
  } catch (error) {
    showStatus('CSVを保存できませんでした。ブラウザのダウンロード設定を確認してください。', true);
  }
}

function readQuestionRow(row) {
  return {
    title: row.querySelector('[data-field="title"]').value.trim(),
    choices: Array.from(row.querySelectorAll('[data-choice]')).map((input) => input.value.trim()),
    reviewNote: row.querySelector('[data-field="reviewNote"]')?.value.trim() || '',
  };
}

function markDirty(row) {
  if (!row) return;
  dirtyQuestionIds.add(String(row.dataset.catalog));
  row.classList.add('dirty');
  updateBulkButton();
}

function updateBulkButton() {
  const button = document.getElementById('saveAllQuestions');
  button.disabled = dirtyQuestionIds.size === 0;
  button.textContent = dirtyQuestionIds.size ? `変更をまとめて保存（${dirtyQuestionIds.size}問）` : '変更をまとめて保存';
}

function buildStaticQuestions() {
  const common = [...(window.COMMON_QUESTION_CARDS || [])];
  const seen = new Set();
  return common.flatMap((item) => {
    const id = String(item.id);
    if (!id || seen.has(id)) return [];
    seen.add(id);
    return [{
      ...item,
      id,
      category: item.category || 'みんなのお題',
      sourceKind: 'static',
      sourceRef: id,
      sourceLabel: '標準のお題',
      status: 'approved',
    }];
  });
}

function mergeQuestionOverview(base, catalog) {
  const overrides = new Map((catalog || []).map((item) => [String(item.id), item]));
  const result = base.map((item) => {
    const override = overrides.get(String(item.id));
    return override ? { ...item, ...override, sourceLabel: '標準のお題' } : item;
  });
  const baseIds = new Set(base.map((item) => String(item.id)));
  for (const item of catalog || []) {
    if (!baseIds.has(String(item.id))) result.push({
      ...item,
      sourceLabel: item.sourceKind === 'candidate' ? '新規候補' : '採用した自作',
    });
  }
  return result;
}

function mergeQuestionSelectionStats(items, rows) {
  const statsByQuestion = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const id = String(row?.questionId || '');
    const mode = row?.mode === 'live' ? 'live' : row?.mode === 'challenge' ? 'challenge' : '';
    if (!id || !mode) continue;
    const summary = statsByQuestion.get(id) || {
      challengeShownCount: 0,
      challengeSkipCount: 0,
      liveShownCount: 0,
      liveSkipCount: 0,
    };
    summary[`${mode}ShownCount`] += Math.max(0, Number(row.shownCount) || 0);
    summary[`${mode}SkipCount`] += Math.max(0, Number(row.skipCount) || 0);
    statsByQuestion.set(id, summary);
  }
  return (items || []).map((item) => {
    const summary = statsByQuestion.get(String(item.id)) || {
      challengeShownCount: 0,
      challengeSkipCount: 0,
      liveShownCount: 0,
      liveSkipCount: 0,
    };
    return {
      ...item,
      ...summary,
      selectionShownCount: summary.challengeShownCount + summary.liveShownCount,
      selectionSkipCount: summary.challengeSkipCount + summary.liveSkipCount,
    };
  });
}

function skipRateCell(item) {
  const rate = questionSkipRate(item);
  if (rate == null) {
    return `
      <strong class="skip-rate no-data">データなし</strong>
      <span class="meta">表示後に集計</span>
    `;
  }
  const shownCount = Math.max(0, Number(item.selectionShownCount) || 0);
  const skipCount = Math.max(0, Number(item.selectionSkipCount) || 0);
  return `
    <strong class="skip-rate">${formatPercent(rate)}</strong>
    <span class="meta">スキップ ${skipCount}回 / 表示 ${shownCount}回</span>
    <span class="meta">通常 ${formatModeRate(item.challengeSkipCount, item.challengeShownCount)}<br>LIVE ${formatModeRate(item.liveSkipCount, item.liveShownCount)}</span>
  `;
}

function formatModeRate(skipCount, shownCount) {
  const shown = Math.max(0, Number(shownCount) || 0);
  if (!shown) return 'データなし';
  return `${formatPercent(Math.min(Math.max(0, Number(skipCount) || 0) / shown, 1))}（${Math.max(0, Number(skipCount) || 0)}/${shown}）`;
}

function formatPercent(rate) {
  return `${(Math.max(0, Number(rate) || 0) * 100).toFixed(1)}%`;
}

function normalizeCatalogStatus(value) {
  return value === 'held' ? 'held' : value === 'disabled' ? 'disabled' : value === 'quarantined' ? 'quarantined' : 'approved';
}

function reportsForQuestion(questionId) {
  return (overview?.reports || []).filter((report) => String(report.questionId) === String(questionId));
}

function statusLabel(value) {
  return value === 'held' ? '保留' : value === 'disabled' ? '無効化' : value === 'quarantined' ? '一時隔離' : '採用';
}

function sourceKindLabel(value) {
  return value === 'custom' ? '採用した自作' : value === 'candidate' ? '新規候補' : '標準のお題';
}

async function adminApi(path, options = {}) {
  const csrfToken = getAdminSessionToken();
  const headers = new Headers(options.headers || {});
  if (options.method && options.method !== 'GET') headers.set('x-admin-csrf', csrfToken);
  if (options.body) headers.set('content-type', 'application/json');
  const response = await fetch(path, { ...options, headers, credentials: 'same-origin', cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw apiError(data.error || 'request-failed', response.status);
  return data;
}

function showStatus(message, isError = false) {
  authStatus.hidden = false;
  authStatus.textContent = message;
  authStatus.classList.toggle('error', isError);
}

function humanError(error) {
  const messages = {
    'cost-guard-limit': '一覧の取得上限に達しました。時間をおいて再取得してください。表示中の問題と未保存の編集は保持されています。',
    'cost-guard-paused': '一覧の再取得を一時停止しています。表示中の編集と採用・却下の保存は続けられます。',
    'cost-guard-unavailable': '一覧の取得上限を確認できないため、再取得を一時停止しました。時間をおいてお試しください。',
    'admin-forbidden': '管理トークンが違います。',
    'admin-otp-invalid': '6桁の認証コードが違うか、有効時間を過ぎています。',
    'admin-session-required': '管理者認証を行ってください。',
    'admin-session-expired': '管理セッションの期限が切れました。もう一度認証してください。',
    'admin-2fa-not-configured': '本番の管理者二要素認証が未設定です。',
    'question-invalid': '問題文と5つの選択肢をすべて入力してください。',
    'question-personal-information-detected': '本名・学校名・SNS ID・電話番号・住所らしい内容が含まれています。',
    'question-catalog-conflict': 'ほかで変わりました。読み直してください。',
    'submission-already-reviewed': 'このお題はすでに審査済みです。',
  };
  return messages[error?.message] || '処理に失敗しました。入力と通信状態を確認してください。';
}

function apiError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function normalizeSearch(value) {
  return String(value || '').normalize('NFKC').toLocaleLowerCase('ja').trim();
}

function formatDate(value) {
  return value ? new Date(Number(value)).toLocaleString('ja-JP') : '未設定';
}

function html(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
  }[character]));
}

function attr(value) {
  return html(value);
}
