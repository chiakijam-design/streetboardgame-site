// 2026-12-05（本人 OK・F1 Gemini 12）：共通のフッター（トップ・遊び方・About・製品版）の「読みもの」リンクは、
// 記事がある4言語（日本語・英語・スペイン語・ポルトガル語）だけに出す。ほかの30言語は行き先が 404 になるので出さない（隠す）。
// 画面（prototype_app.jsx の SiteFooter）は日本語の印つきのリンク（data-footer-guide）を1つ描き、
// 言語のページでは前もって作る HTML（localizePublicHtml）とブラウザの訳（localizeDom）の両方でここを通す。
// React が持つ要素を消すと描き直しでこわれるので、消さずに hidden にして文字を空にする（日本語を残さない）。
export const FOOTER_GUIDE_LINKS = Object.freeze({
  ja: Object.freeze({ label: '読みもの', href: '/guide/' }),
  en: Object.freeze({ label: 'Guides', href: '/en/guide/' }),
  es: Object.freeze({ label: 'Guías', href: '/es/guide/' }),
  pt: Object.freeze({ label: 'Guias', href: '/pt/guide/' }),
});

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

export function localizeFooterGuideHtml(html, locale) {
  if (!html || !html.includes('data-footer-guide')) return html;
  const link = FOOTER_GUIDE_LINKS[locale];
  return html.replace(/<a\b([^>]*\bdata-footer-guide\b[^>]*)>[\s\S]*?<\/a>/g, (whole, attributes) => {
    const rest = attributes.replace(/\s+href=(["'])[^"']*\1/i, '').replace(/\s+hidden(?:=(["'])[^"']*\1)?/i, '');
    return link
      ? `<a href="${link.href}"${rest}>${escapeHtml(link.label)}</a>`
      : `<a href="/guide/"${rest} hidden aria-hidden="true"></a>`;
  });
}

export function localizeFooterGuideDom(root, locale) {
  const link = FOOTER_GUIDE_LINKS[locale];
  root?.querySelectorAll?.('a[data-footer-guide]').forEach((element) => {
    if (!link) {
      element.hidden = true;
      element.setAttribute('aria-hidden', 'true');
      if (element.textContent) element.textContent = '';
      return;
    }
    if (element.getAttribute('href') !== link.href) element.setAttribute('href', link.href);
    if (element.textContent !== link.label) element.textContent = link.label;
  });
}
