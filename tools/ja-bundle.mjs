// 2026-12-22（見直し ③26）：日本語の画面（/challenge）だけが使う、軽いクイズの部品を作るための絞り込み。
// 34言語の表（1行に1言語の「xx|…」か、1行に1言語の「xx: …,」）から、日本語と英語（ないときの代わり）だけを残す。
// ほかの言語の画面は、今までどおり全部入りの部品を使う（src/i18n/public-html.js が差しかえる）。
import { readFile } from 'node:fs/promises';
import { TARGET_LOCALES } from '../src/i18n/locales.js';

const DROPPED = TARGET_LOCALES.filter((locale) => !['ja', 'en'].includes(locale));
const ROWS = new RegExp(`\\n(?:${DROPPED.join('|')})\\|[^\\n\`]*`, 'g');
const KEYS = new RegExp(`^ {2}(?:'(?:${DROPPED.join('|')})'|"(?:${DROPPED.join('|')})"|(?:${DROPPED.filter((locale) => !locale.includes('-')).join('|')})):(?= ).*,?\\r?$`);

// 「xx: …,」の表があるファイル（ふつうのプログラムの id: や no: を消さないよう、名前で決める）
export const KEYED_TABLE_FILES = Object.freeze([
  'src/i18n/challenge-copy.js', 'src/platform/shareCardCopy.js', 'src/platform/inviteShare.js', 'src/platform/storyImage.js', 'src/challenge/perfect.js',
]);
// 英語などの画面だけで引く表。日本語の画面では空でよい（引き方は変えない）
export const EMPTY_FOR_JA = Object.freeze({
  'src/i18n/legacy-ui-text.js': 'export const UI_TEXT = new Map();\n',
  // 英・西・葡のときだけ動く関数。日本語では何もしない
  'src/i18n/linked-paragraphs.js': 'export const localizeLinkedHtml = (html) => html;\nexport const localizeLinkedDom = () => {};\n',
});

const balanced = (line) => {
  const code = line.replace(/\\./g, '').replace(/'[^']*'|"[^"]*"|`[^`]*`/g, '');
  return !/['"`]/.test(code) && ['()', '[]', '{}'].every(([open, close]) => code.split(open).length === code.split(close).length);
};

export function pruneForJa(source, file) {
  if (EMPTY_FOR_JA[file]) return EMPTY_FOR_JA[file];
  const rows = source.replace(ROWS, '');
  if (!KEYED_TABLE_FILES.includes(file)) return rows;
  return rows.split('\n').filter((line) => !(KEYS.test(line) && balanced(line))).join('\n');
}

export const jaBundlePlugin = {
  name: 'ja-bundle',
  setup(build) {
    build.onLoad({ filter: /[\\/]src[\\/](?:i18n|platform|challenge)[\\/][^\\/]+\.js$/ }, async ({ path }) => {
      const file = path.replaceAll('\\', '/').replace(/^.*\/(?=src\/(?:i18n|platform|challenge)\/)/, '');
      return { contents: pruneForJa(await readFile(path, 'utf8'), file), loader: 'js' };
    });
  },
};
