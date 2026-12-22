// Build-time helpers for the per-page browser translation catalogs
// (tools/build-public-locale-pages.mjs, 2026-11-15).

// esbuild writes non-ASCII text as \uXXXX / \u{...} escapes in bundles.
export function unescapeScriptText(text) {
  return String(text)
    .replace(/\\u\{([0-9a-fA-F]+)\}/g, (match, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/\\x([0-9a-fA-F]{2})/g, (match, hex) => String.fromCharCode(parseInt(hex, 16))) // é などは \xE9 の形で入る
    .replace(/\\u([0-9a-fA-F]{4})/g, (match, hex) => String.fromCharCode(parseInt(hex, 16)));
}

// Keep an entry when every literal part of its source (split at {0}-style
// placeholders, ignoring parts shorter than 2 characters) occurs in the text
// the page can render in the browser. Entries without such parts are kept.
// 2026-12-22（見直し B2）：画面の日本語が「日本語→英語」の対応（aliases）で訳を引く文は、英語の文が画面の部品に
// なくても訳を残す（前はここで落ち、訳はあるのに33言語で日本語のまま出ていた）。
export function runtimeCatalogEntries(entries, text, aliases = {}) {
  const pivots = new Set(Object.entries(aliases).filter(([source]) => text.includes(source.trim())).map(([, pivot]) => String(pivot).trim()));
  return entries.filter(({ source }) => {
    if (pivots.has(String(source).trim())) return true;
    const parts = String(source).split(/\{\d+\}/).filter((part) => part.trim().length >= 2);
    return !parts.length || parts.every((part) => text.includes(part));
  });
}
