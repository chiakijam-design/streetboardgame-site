// 2026-12-04（作り直し W1）：_worker.js から移した、ページの SEO の印（題・説明・canonical・OGP・構造化データ・noscript）を
// 書きかえる関数。中身は移しただけで変えていない。
import { questionPacks } from '../challenge/packs.js';

export const CANONICAL_ORIGIN = 'https://www.streetboardgame.com';

export function applySeoMeta(html, page) {
  const ogImage = page.ogImage || 'https://www.streetboardgame.com/assets/ogp-challenge-v4.jpg?v=20261115-jpg';
  const imageWidth = Number(page.imageWidth || 1200);
  const imageHeight = Number(page.imageHeight || 630);
  const ogUrl = page.ogUrl || page.url;
  const preloadImage = page.preloadImage || '/assets/character/girl-default.webp';
  const preloadTag = preloadImage.includes('girl-full')
    ? '<link rel="preload" as="image" href="/assets/character/girl-full-960.webp" imagesrcset="/assets/character/girl-full-480.webp 326w, /assets/character/girl-full-960.webp 653w, /assets/character/girl-full.webp 2088w" imagesizes="156px" type="image/webp" fetchpriority="high" />'
    : `<link rel="preload" as="image" href="${preloadImage}" type="image/webp" fetchpriority="high" />`;
  return html
    .replace(/<title>.*?<\/title>/, `<title>${page.title}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${page.description}" />`)
    .replace(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${page.url}" />`)
    .replace(/<link rel="alternate" hreflang="ja" href="[^"]*" \/>/, `<link rel="alternate" hreflang="ja" href="${page.url}" />`)
    .replace(
      /\s*<link rel="alternate" hreflang="en" href="[^"]*" \/>/,
      page.enUrl ? `\n<link rel="alternate" hreflang="en" href="${page.enUrl}" />` : '',
    )
    .replace(/<link rel="alternate" hreflang="x-default" href="[^"]*" \/>/, `<link rel="alternate" hreflang="x-default" href="${page.url}" />`)
    .replace(/<link rel="preload" as="image"[^>]*\/>/, preloadTag)
    .replace(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${page.ogTitle}" />`)
    .replace(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${page.description}" />`)
    .replace(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${ogUrl}" />`)
    .replace(/<meta property="og:image" content="[^"]*" \/>/, `<meta property="og:image" content="${ogImage}" />`)
    .replace(/<meta property="og:image:alt" content="[^"]*" \/>/, `<meta property="og:image:alt" content="${page.imageAlt || page.ogTitle}" />`)
    .replace(/<meta property="og:image:width" content="[^"]*" \/>/, `<meta property="og:image:width" content="${imageWidth}" />`)
    .replace(/<meta property="og:image:height" content="[^"]*" \/>/, `<meta property="og:image:height" content="${imageHeight}" />`)
    .replace(/<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${page.ogTitle}" />`)
    .replace(/<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${page.description}" />`)
    .replace(/<meta name="twitter:image" content="[^"]*" \/>/, `<meta name="twitter:image" content="${ogImage}" />`)
    .replace(/<meta name="twitter:image:alt" content="[^"]*" \/>/, `<meta name="twitter:image:alt" content="${page.imageAlt || page.ogTitle}" />`)
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">${JSON.stringify(buildStructuredData(page))}</script>`)
    .replace(/<noscript>\s*<main[\s\S]*?<\/main>\s*<\/noscript>/, buildNoscript(page));
}

export function applyChallengeLibraryMeta(html) {
  const firstImage = questionPacks(false)[0]?.image;
  if (firstImage) html = html.replace('</head>', `<link rel="preload" as="image" href="${firstImage}" fetchpriority="high"></head>`);
  const title = '10問パック｜わたし理解度診断｜私のこと、ちゃんと分かってるよね？';
  const description = '気分や相手に合うパックを選んでください。選んだ10問ですぐにクイズを作れます。';
  const url = CANONICAL_ORIGIN + '/challenge/library';
  const breadcrumbId = url + '#breadcrumb';
  return html
    .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${description}">`)
    .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`)
    .replace(/<link rel="alternate" hreflang="ja" href="[^"]*">/, `<link rel="alternate" hreflang="ja" href="${url}">`)
    .replace(/\s*<link rel="alternate" hreflang="en" href="[^"]*">/, '')
    .replace(/<link rel="alternate" hreflang="x-default" href="[^"]*">/, `<link rel="alternate" hreflang="x-default" href="${url}">`)
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${title}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${description}">`)
    // 2026-11-22（Gemini 見直し11）：X が先に読む twitter:title・twitter:description も 10問パックの言葉に
    .replace(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${title}">`)
    .replace(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${description}">`)
    .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`)
    .replace(
      /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
      `<script type="application/ld+json">${JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'CollectionPage',
            '@id': url + '#webpage',
            name: '10問パック',
            url,
            description,
            inLanguage: 'ja',
            isPartOf: { '@type': 'WebSite', url: CANONICAL_ORIGIN + '/' },
            primaryImageOfPage: {
              '@type': 'ImageObject',
              url: CANONICAL_ORIGIN + '/assets/ogp-challenge-v4.jpg?v=20261115-jpg',
              width: 1200,
              height: 630,
            },
            breadcrumb: { '@id': breadcrumbId },
          },
          {
            '@type': 'BreadcrumbList',
            '@id': breadcrumbId,
            itemListElement: [
              {
                '@type': 'ListItem',
                position: 1,
                name: 'わたし理解度診断',
                item: CANONICAL_ORIGIN + '/',
              },
              {
                '@type': 'ListItem',
                position: 2,
                name: '10問パック',
                item: url,
              },
            ],
          },
        ],
      })}</script>`,
    );
}

export function selectQuestionDataScript(html, language) {
  const entryToRemove = language === 'en'
    ? 'prototype_common_data'
    : 'prototype_english_common_data';
  const scriptPattern = new RegExp(
    `\\s*<script\\b[^>]*data-build-entry=["']${entryToRemove}["'][^>]*>\\s*<\\/script>`,
    'i',
  );
  return html.replace(scriptPattern, '');
}

export function applyChallengeShareMeta(html, requestUrl) {
  const room = String(requestUrl.searchParams.get('room') || '').trim().toUpperCase();
  if (!/^[A-Z2-9]{8}$/.test(room)) return html;
  const shareUrl = new URL('/challenge', CANONICAL_ORIGIN);
  shareUrl.searchParams.set('room', room);
  const shareVersion = String(requestUrl.searchParams.get('share') || '').trim();
  if (/^[a-z0-9-]{1,40}$/i.test(shareVersion)) shareUrl.searchParams.set('share', shareVersion);
  // 2026-11-27 (Codex review 11/26 #2-3): a friend who opens an invitation sees what to do while the
  // game script is still loading (the empty panel is replaced by the script as before).
  return html.replace(
    /<meta property="og:url" content="[^"]*">/,
    `<meta property="og:url" content="${shareUrl.toString()}">`,
  ).replace(
    '<div class="challenge-app-placeholder__panel" aria-hidden="true"></div>',
    '<div class="challenge-app-placeholder__panel" data-testid="join-boot-guide" style="padding:18px 20px;font-size:15px;line-height:1.8;font-weight:700">'
      + '<p style="margin:0 0 8px">友だちが先に答えた問題に、5つの選択肢から予想して答えるクイズです。</p>'
      + '<p style="margin:0">ニックネームを入れて始めます。登録やアプリは不要です。</p></div>',
  );
}

function buildNoscript(page) {
  return `<noscript>
  <main style="max-width: 720px; margin: 32px auto; padding: 24px; font-family: 'Noto Sans JP', sans-serif; line-height: 1.8; color: #1A1A1A; background: #FFFFFF;">
    <h1>${page.noscriptTitle || page.title}</h1>
    <p>${page.noscriptBody || page.description}</p>
    <p>JavaScriptを有効にすると、ゲーム本編とSNSでシェアできる診断結果を表示できます。</p>
    <p><a href="/challenge">みんなに挑戦してもらうクイズを作る</a> / <a href="/challenge-guide">遊び方を見る</a></p>
  </main>
</noscript>`;
}

function buildStructuredData(page) {
  const organizationId = 'https://www.streetboardgame.com/#organization';
  const websiteId = 'https://www.streetboardgame.com/#website';
  const pageImage = page.ogImage || 'https://www.streetboardgame.com/assets/ogp-challenge-v4.jpg?v=20261115-jpg';

  const webPage = {
    '@type': 'WebPage',
    '@id': page.pageId,
    url: page.url,
    name: page.title,
    description: page.description,
    inLanguage: 'ja',
    isPartOf: {
      '@id': websiteId,
    },
    breadcrumb: {
      '@id': page.url + '#breadcrumb',
    },
    primaryImageOfPage: {
      '@type': 'ImageObject',
      url: pageImage,
      width: Number(page.imageWidth || 1200),
      height: Number(page.imageHeight || 630),
    },
  };

  const graph = [
    {
      '@type': 'Organization',
      '@id': organizationId,
      name: 'Streetboardgame',
      url: 'https://www.streetboardgame.com/',
      logo: 'https://www.streetboardgame.com/assets/favicon-girl.png',
    },
    {
      '@type': 'WebSite',
      '@id': websiteId,
      url: 'https://www.streetboardgame.com/',
      name: 'わたし理解度診断',
      alternateName: '私のこと、ちゃんと分かってるよね？',
      inLanguage: 'ja',
      description: '当てるより、話すための1〜10問。先に自分が回答し、できたURLを送ると最大500人が挑戦できます。',
      publisher: {
        '@id': organizationId,
      },
      hasPart: [
        {
          '@id': 'https://www.streetboardgame.com/challenge#challenge-game',
        },

      ],
    },
    {
      '@type': 'SiteNavigationElement',
      '@id': 'https://www.streetboardgame.com/#site-navigation',
      name: [
        'みんなに挑戦してもらう',
        'About',
      ],
      url: [
        'https://www.streetboardgame.com/challenge',
        'https://www.streetboardgame.com/about',
      ],
    },
    {
      '@type': 'BreadcrumbList',
      '@id': page.url + '#breadcrumb',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'わたし理解度診断',
          item: 'https://www.streetboardgame.com/',
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: page.ogTitle || page.title,
          item: page.url,
        },
      ],
    },
    webPage,
  ];

  if (page.gameId) {
    webPage.mainEntity = {
      '@id': page.gameId,
    };
    graph.push({
      '@type': ['WebApplication', 'Game'],
      '@id': page.gameId,
      url: page.url,
      name: page.gameName,
      alternateName: '私のこと、ちゃんと分かってるよね？',
      headline: page.headline,
      description: page.description,
      applicationCategory: 'GameApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires JavaScript',
      isAccessibleForFree: true,
      genre: page.genre,
      keywords: page.keywords,
      image: pageImage,
      inLanguage: 'ja',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'JPY',
      },
      mainEntityOfPage: {
        '@id': page.pageId,
      },
      publisher: {
        '@id': organizationId,
      },
    });
  }

  if (page.faq && page.faq.length) {
    graph.push({
      '@type': 'FAQPage',
      '@id': page.url + '#faq',
      mainEntity: page.faq.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
      mainEntityOfPage: {
        '@id': page.pageId,
      },
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}
