// 古い iPhone・Android のブラウザにない命令の代わり（2026-12-31）。
// 組み立て（esbuild の es2018）は書き方だけを古い形に直し、新しい命令は補わない。structuredClone（iOS 15.4 から）や
// randomUUID（iOS 15.4 から）を画面のコードで直に呼ぶと、古い端末では押しても何も起きなくなる。画面のコードではここの2つを使う。
// 組み立てたファイルに新しい命令が残っていないかは tests/unit/old-browsers.test.mjs が見る。

// お題や下書きのような、文字・数字・並びだけのデータの写し
export function copyPlainData(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

// randomUUID と同じ形（版4）のランダムな番号
export function randomId(cryptoRef = globalThis.crypto) {
  const bytes = cryptoRef.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}
