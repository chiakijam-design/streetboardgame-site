import { build, transform } from 'esbuild';
import { jaBundlePlugin } from './ja-bundle.mjs';
import { createHash } from 'node:crypto';
import { basename, extname } from 'node:path';
import { copyFile, mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import vm from 'node:vm';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { execFileSync } from 'node:child_process';

// 2026-12-22（見直し B2・③3）：訳のデータ（data/・src/i18n/catalogs/）から配るファイルを毎回作り直す。
// 別の手順にしていたので、訳を足したのに配るほうが古いまま出たことがあった（#134 の「メニュー」）。
execFileSync(process.execPath, ['tools/build-translation-assets.mjs'], { stdio: 'inherit' });
execFileSync(process.execPath, ['tools/build-answer-pages.mjs'], { stdio: 'inherit' });
execFileSync(process.execPath, ['tools/build-guide-facts.mjs'], { stdio: 'inherit' });

const DIST_ENTRIES = {
  locale_shell: 'src/i18n/shell.js',
  viewport_recovery: 'viewport_recovery.js',
  prototype_common_data: 'prototype_common_data.js',
  prototype_english_common_data: 'prototype_english_common_data.js',
  challenge_game: 'challenge_game.js',
  question_ops: 'question_ops.js',
  prototype_character: 'prototype_character.jsx',
  prototype_app: 'prototype_app.jsx',
  home_entry: 'home_entry.js',
  daily_quiz: 'src/daily-quiz/daily_quiz.js', // 1人で遊べる「みんなの答え当て」（guide/daily-quiz.html）
};

const STYLE_ENTRIES = {
  accessibility: 'accessibility.css',
  question_card: 'question-card.css',
  legal: 'legal.css',
  result_share: 'result-share.css',
};

const HTML_ENTRY_MAP = {
  'index.html': [
    'react',
    'react_dom',
    'viewport_recovery',
    'prototype_character',
    'prototype_app',
    'home_entry',
  ],
  'challenge.html': [
    'prototype_common_data',
    'prototype_english_common_data',
    'challenge_game',
  ],
  'question_ops.html': [
    'prototype_common_data',
    'question_ops',
  ],
  'guide/daily-quiz.html': [
    'daily_quiz',
  ],
};

const HTML_STYLE_MAP = {
  'index.html': [
    'accessibility',
    'question_card',
  ],
  'challenge.html': [
    'question_card',
    'accessibility',
    'result_share',
  ],
  '404.html': [
    'accessibility',
  ],
  'content-guidelines.html': [
    'legal',
  ],
  'legal.html': [
    'legal',
  ],
  'minor-policy.html': [
    'legal',
  ],
  'privacy.html': [
    'legal',
  ],
 'terms.html': [
    'legal',
  ],
  // 2026-11-25（AdSense の見直し・本人の了承）：読みもの（日本語の静的なページ）
  'guide/index.html': [
    'legal',
  ],
  'guide/self-quiz-questions.html': [
    'legal',
  ],
  'guide/first-meeting-questions.html': [
    'legal',
  ],
  'guide/couple-quiz-questions.html': [
    'legal',
  ],
  'guide/team-icebreaker-quiz.html': [
    'legal',
  ],
  'guide/kind-questions-and-answer-check.html': [
    'legal',
  ],
  // 2026-12-18（AdSense 3回目の直し）：読みもの10本を追加
  'guide/friend-quiz-how-to.html': [
    'legal',
  ],
  'guide/how-well-do-you-know-me-quiz.html': [
    'legal',
  ],
  'guide/quiz-score-meaning.html': [
    'legal',
  ],
  'guide/choices-writing.html': [
    'legal',
  ],
  'guide/question-order.html': [
    'legal',
  ],
  'guide/family-quiz-questions.html': [
    'legal',
  ],
  'guide/streaming-video-quiz.html': [
    'legal',
  ],
  'guide/online-long-distance.html': [
    'legal',
  ],
  'guide/birthday-farewell-party.html': [
    'legal',
  ],
  'guide/conversation-starter-questions.html': [
    'legal',
  ],
  'guide/no-answers-troubleshooting.html': [
    'legal',
  ],
  // 2026-12-24：「みんなの答え」の集計と、数字の読みもの（tools/build-answer-pages.mjs が作る）
  'guide/daily-quiz.html': [
    'legal',
  ],
  'guide/answers.html': [
    'legal',
  ],
  'guide/answers-food.html': [
    'legal',
  ],
  'guide/answers-daily-life.html': [
    'legal',
  ],
  'guide/answers-school.html': [
    'legal',
  ],
  'guide/answers-friends.html': [
    'legal',
  ],
  'guide/answers-love.html': [
    'legal',
  ],
  'guide/answers-personality.html': [
    'legal',
  ],
  'guide/answers-what-if.html': [
    'legal',
  ],
  'guide/answers-hobby-travel.html': [
    'legal',
  ],
  'guide/data-how-many-friends-answer.html': [
    'legal',
  ],
  'guide/data-hard-to-guess-questions.html': [
    'legal',
  ],
  'guide/data-average-score.html': [
    'legal',
  ],
  'guide/editorial-policy.html': [
    'legal',
  ],
};

const HTML_LAZY_ENTRY_MAP = {};

await mkdir('dist', { recursive: true });
await mkdir('assets/vendor', { recursive: true });

await removeGeneratedFiles('dist', /^(locale_shell|viewport_recovery|prototype_common_data|prototype_english_common_data|challenge_game(?:-ja)?|live_challenge|qr-code|live_ops|question_ops|prototype_character|prototype_app|home_entry|daily_quiz)(?:-[A-Z0-9]+)?\.js(?:\.map)?$/i);
await removeGeneratedFiles('dist', /^(accessibility|question-card|legal|result-share)-[a-f0-9]+\.css$/i);
await removeGeneratedFiles('assets/vendor', /^react(?:-dom)?\.production\.min(?:-[a-f0-9]+)?\.js$/i);
await removeGeneratedFiles('assets/vendor', /^qrcode-[a-f0-9]{12}\.js$/i);

// 2026-12-03 (Astra prev #2-3): the QR code library is built on its own and loaded only when an image with a QR is made
// (src/platform/qr-loader.js). Its path is written before the main bundle so the bundle can point at it.
const qrBundle = await build({
  entryPoints: ['src/platform/qr-lib-entry.js'],
  bundle: true,
  format: 'iife',
  target: ['es2018'],
  minify: true,
  write: false,
  legalComments: 'none',
  logLevel: 'warning',
});
const qrSource = qrBundle.outputFiles[0].contents;
const qrPath = `assets/vendor/qrcode-${createHash('sha256').update(qrSource).digest('hex').slice(0, 12)}.js`;
await writeFile(qrPath, qrSource);
await mkdir('src/generated', { recursive: true });
await writeFile('src/generated/lazy-assets.js', `// Generated by tools/build-js.mjs. Do not edit.
export const QR_CODE_ASSET = ${JSON.stringify('/' + qrPath)};
`);

const runtimeSources = {
  react: await readFile('node_modules/react/umd/react.production.min.js'),
  react_dom: await readFile('node_modules/react-dom/umd/react-dom.production.min.js'),
};
const scriptPaths = {};
const stylePaths = {};

for (const [entryName, sourcePath] of Object.entries(STYLE_ENTRIES)) {
  const source = await readFile(sourcePath);
  const hash = createHash('sha256').update(source).digest('hex').slice(0, 12);
  const baseName = basename(sourcePath, extname(sourcePath));
  const outputPath = `dist/${baseName}-${hash}.css`;
  await writeFile(outputPath, source);
  stylePaths[entryName] = `/${outputPath.replace(/\\/g, '/')}`;
}
// 2026-12-05（F1 Codex 16・Gemini 3）：改定前の規約（legal-history/）は原本を変えずに残すので、配信のときに
// 今の法務の CSS へ差し替える。その住所を Worker が読めるように書き出す。
await mkdir('src/generated', { recursive: true });
await writeFile('src/generated/build-styles.js', `// Generated by tools/build-js.mjs. Do not edit.
export const LEGAL_STYLE_PATH = ${JSON.stringify(stylePaths.legal)};
`);

for (const [entryName, source] of Object.entries(runtimeSources)) {
  const baseName = entryName === 'react_dom' ? 'react-dom.production.min' : 'react.production.min';
  const hash = createHash('sha256').update(source).digest('hex').slice(0, 12);
  const outputPath = `assets/vendor/${baseName}-${hash}.js`;
  await writeFile(outputPath, source);
  scriptPaths[entryName] = `/${outputPath.replace(/\\/g, '/')}`;
}

await Promise.all([
  copyFile('node_modules/react/LICENSE', 'assets/vendor/react.LICENSE.txt'),
  copyFile('node_modules/react-dom/LICENSE', 'assets/vendor/react-dom.LICENSE.txt'),
  copyFile('node_modules/qrcode/license', 'assets/vendor/qrcode.LICENSE.txt'),
]);

const result = await build({
  entryPoints: DIST_ENTRIES,
  outdir: 'dist',
  entryNames: '[name]-[hash]',
  bundle: true,
  format: 'iife',
  target: ['es2018'],
  minify: true,
  sourcemap: false,
  metafile: true,
  legalComments: 'none',
  logLevel: 'info',
});

for (const [outputPath, outputMeta] of Object.entries(result.metafile.outputs)) {
  if (!outputMeta.entryPoint || extname(outputPath) !== '.js') continue;
  const entryName = basename(outputMeta.entryPoint, extname(outputMeta.entryPoint));
  scriptPaths[entryName] = `/${outputPath.replace(/\\/g, '/')}`;
}

// 2026-12-22（見直し ③26）：challenge.html（日本語の画面）は、34言語の表を日本語と英語だけにした軽い部品を読む。
// ほかの言語の画面は、訳すときに全部入りの部品へ差しかえる（src/i18n/public-html.js の useFullChallengeGame）。
const jaResult = await build({
  entryPoints: { 'challenge_game-ja': 'challenge_game.js' },
  outdir: 'dist',
  entryNames: '[name]-[hash]',
  bundle: true,
  format: 'iife',
  target: ['es2018'],
  minify: true,
  metafile: true,
  legalComments: 'none',
  logLevel: 'info',
  plugins: [jaBundlePlugin],
});
const fullChallengeGame = scriptPaths.challenge_game;
scriptPaths.challenge_game = `/${Object.keys(jaResult.metafile.outputs)[0].replace(/\\/g, '/')}`;
await writeFile('src/generated/build-scripts.js', `// Generated by tools/build-js.mjs. Do not edit.
export const CHALLENGE_GAME_FULL = ${JSON.stringify(fullChallengeGame)};
export const CHALLENGE_GAME_JA = ${JSON.stringify(scriptPaths.challenge_game)};
`);

for (const [htmlPath, entryNames] of Object.entries(HTML_ENTRY_MAP)) {
  let html = await readFile(htmlPath, 'utf8');
  for (const entryName of entryNames) {
    const scriptPath = scriptPaths[entryName];
    if (!scriptPath) throw new Error(`Missing generated script for ${entryName}`);
    html = replaceTaggedAsset(html, 'script', 'data-build-entry', entryName, 'src', scriptPath);
    html = replaceTaggedAsset(html, 'link', 'data-build-preload', entryName, 'href', scriptPath, false);
  }
  await writeFile(htmlPath, html);
}

for (const [htmlPath, entryNames] of Object.entries(HTML_LAZY_ENTRY_MAP)) {
  let html = await readFile(htmlPath, 'utf8');
  for (const entryName of entryNames) {
    const scriptPath = scriptPaths[entryName];
    if (!scriptPath) throw new Error(`Missing lazy script for ${entryName}`);
    html = replaceTaggedAsset(html, 'script', 'data-build-lazy', entryName, 'src', scriptPath);
  }
  await writeFile(htmlPath, html);
}

for (const [htmlPath, entryNames] of Object.entries(HTML_STYLE_MAP)) {
  let html = await readFile(htmlPath, 'utf8');
  for (const entryName of entryNames) {
    const stylePath = stylePaths[entryName];
    if (!stylePath) throw new Error(`Missing generated stylesheet for ${entryName}`);
    if (['index.html', 'challenge.html'].includes(htmlPath)) {
      const { code } = await transform(await readFile(STYLE_ENTRIES[entryName], 'utf8'), { loader: 'css', minify: true });
      const styleMarker = new RegExp(`<link[^>]*data-build-style="${entryName}"[^>]*>|<style data-build-style="${entryName}">[\\s\\S]*?<\\/style>`);
      if (!styleMarker.test(html)) throw new Error(`Missing inline style marker for ${entryName}`);
      html = html.replace(styleMarker, `<style data-build-style="${entryName}">${code}</style>`);
    } else {
      html = replaceTaggedAsset(html, 'link', 'data-build-style', entryName, 'href', stylePath);
    }
  }
  await writeFile(htmlPath, html);
}

// Render the existing homepage component at build time, so its LCP image and
// text can paint before React and analytics finish loading on a slow phone.
const prerenderBundle = await build({
  stdin: {
    contents: "import './prototype_character.jsx'; export { TopPage, ChallengeGuide, AboutPage, ProductPage } from './prototype_app.jsx';",
    resolveDir: process.cwd(),
    loader: 'jsx',
  },
  bundle: true,
  format: 'iife',
  globalName: 'HomePrerender',
  write: false,
  platform: 'node',
});
const renderContext = vm.createContext({ React, URLSearchParams, location: { search: '' } });
renderContext.window = renderContext;
vm.runInContext(prerenderBundle.outputFiles[0].text, renderContext);
const homeMarkup = renderToString(React.createElement(renderContext.HomePrerender.TopPage));
// Reuse the real components, not a second SEO-only version of their content.
const infoMarkup = Object.fromEntries(Object.entries({
  '/challenge-guide': 'ChallengeGuide',
  '/about': 'AboutPage',
  '/product': 'ProductPage',
}).map(([path, component]) => [path, renderToString(React.createElement(renderContext.HomePrerender[component]))]));
await mkdir('src/generated', { recursive: true });
await writeFile('src/generated/locale-assets.js', `// Generated by tools/build-js.mjs.\nexport const LOCALE_SHELL_ASSET = ${JSON.stringify(scriptPaths.shell)};\n`);
const infoPageFontStyles = { '/product': await buildPageFont(infoMarkup['/product'], 'product') };
await writeFile('src/generated/info-pages.js', `// Generated by tools/build-js.mjs. Do not edit.\nexport const infoPageMarkup = ${JSON.stringify(infoMarkup, null, 2)};\nexport const infoPageFontStyles = ${JSON.stringify(infoPageFontStyles)};\n`);
let homeHtml = await readFile('index.html', 'utf8');
homeHtml = homeHtml.replace(
  /<div id="root"[^>]*>[\s\S]*?<\/div>(?:<!-- \/home-prerender -->)?\s*(?=<script data-build-entry="viewport_recovery")/,
  `<div id="root" aria-live="polite" data-prerendered="top">${homeMarkup}</div><!-- /home-prerender -->\n\n`,
);
const homeFontCssPath = (await buildPageFont(homeMarkup, 'home')).slice(1);
homeHtml = homeHtml.replace(/(<link id="brand-font-styles" data-href=")[^"]+/, `$1/${homeFontCssPath}`);
homeHtml = homeHtml.replace(/(<noscript id="brand-font-fallback"><link href=")[^"]+/, `$1/${homeFontCssPath}`);
await writeFile('index.html', homeHtml);
// Compile fixed translated HTML outside Workers' per-request CPU budget.
execFileSync(process.execPath, ['tools/build-public-locale-pages.mjs'], { stdio: 'inherit' });

// Repeat a removal until the text stops changing (no nested leftovers).
function removeRepeatedly(text, pattern) {
  let previous;
  do {
    previous = text;
    text = text.replace(pattern, '');
  } while (text !== previous);
  return text;
}

async function buildPageFont(markup, name) {
  const homeText = removeRepeatedly(removeRepeatedly(markup, /<[^>]*>/g), /&[^;]+;/g);
  const fontText = [...new Set([...homeText, ...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'])].sort().join('');
  const homeFontUrl = 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400..900&display=swap&text=' + encodeURIComponent(fontText);
  const fontKey = createHash('sha256').update(homeFontUrl).digest('hex').slice(0, 12);
  const fontPath = `assets/fonts/NotoSansJP-${name}-${fontKey}.woff2`;
  try {
    await readFile(fontPath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const cssResponse = await fetch(homeFontUrl, {
      headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36' },
    });
    if (!cssResponse.ok) throw new Error(`Page font CSS: ${cssResponse.status}`);
    const fontCss = await cssResponse.text();
    const fontUrl = fontCss.match(/src:\s*url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/)?.[1];
    if (!fontUrl) throw new Error('Page font source missing');
    const fontResponse = await fetch(fontUrl);
    if (!fontResponse.ok) throw new Error(`Page font: ${fontResponse.status}`);
    const fontBytes = Buffer.from(await fontResponse.arrayBuffer());
    if (fontBytes.subarray(0, 4).toString() !== 'wOF2') throw new Error('Page font must be WOFF2');
    await writeFile(fontPath, fontBytes);
  }
  const homeFontCss = `@font-face{font-family:"Noto Sans JP";font-style:normal;font-weight:400 900;font-display:swap;src:url("/${fontPath}") format("woff2")}\n`;
  const homeFontCssHash = createHash('sha256').update(homeFontCss).digest('hex').slice(0, 12);
  const homeFontCssPath = `dist/${name}-font-${homeFontCssHash}.css`;
  await writeFile(homeFontCssPath, homeFontCss);
  return '/' + homeFontCssPath;
}

async function removeGeneratedFiles(directory, pattern) {
  const files = await readdir(directory);
  await Promise.all(files.filter((file) => pattern.test(file)).map((file) => unlink(`${directory}/${file}`)));
}

function replaceTaggedAsset(html, tagName, markerName, markerValue, attributeName, value, required = true) {
  const pattern = new RegExp(`(<${tagName}[^>]*${markerName}=["']${markerValue}["'][^>]*${attributeName}=["'])[^"']+(["'])`, 'i');
  if (!pattern.test(html)) {
    if (required) throw new Error(`Missing ${tagName} marker for ${markerValue}`);
    return html;
  }
  return html.replace(pattern, `$1${value}$2`);
}
