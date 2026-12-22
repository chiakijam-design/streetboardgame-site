import { localizedPath, translateText } from '../i18n/runtime.js';
import { cleanPlayerName } from '../challenge/name.js';

export function startCreatorGame(mode, rawName) {
  const name = cleanPlayerName(rawName);
  if (!name) return translateText('名前を入力してください。');
  try {
    sessionStorage.setItem('watachan:creator-quick-start:v1', JSON.stringify({ mode, name, createdAt: Date.now() }));
  } catch {
    // 2026-12-04（Astra 見直し26）：一時保存が使えなくても作成の画面へ進む（名前はそこでもう一度入れてもらう。名前は住所に載せない）。
  }
  location.assign(localizedPath('/challenge'));
  return '';
}
