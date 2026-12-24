import {JP_BASIC_DESCRIPTION} from './jp-ga4-policy.js';
import {pvCopy} from './pv-copy.js';
import {PV_NOTICE_COPY,PV_STOP_COPY,PV_NOTICE_DETAILS,PV_NOTICE_REUSE} from './pv-notice-copy.js';
import {PASSIVE_SCOPE,GOOGLE_OFF} from './passive-policy.js';
import {questionPacks} from '../challenge/packs.js';
import {jaOnlyPacks} from '../challenge/seasonal-packs.js';
import {INTL_GUIDES} from '../content/intl-guides.js';
// 2026-11-26 (Codex review 11/26 #2-4): the Japanese reading pages (/guide/) were outside the measured
// scope, so their views and the moves from an article to a quiz were not counted. Keep this list in step
// with GUIDE_LINKS_JA in src/content/search-copy.js (a unit test checks it).
export const GUIDE_PATHS=Object.freeze(['/guide','/guide/self-quiz-questions','/guide/first-meeting-questions','/guide/couple-quiz-questions','/guide/team-icebreaker-quiz','/guide/kind-questions-and-answer-check',
 // 2026-12-18 (AdSense fix): ten more articles
 '/guide/friend-quiz-how-to','/guide/how-well-do-you-know-me-quiz','/guide/quiz-score-meaning','/guide/choices-writing','/guide/question-order','/guide/family-quiz-questions','/guide/online-long-distance','/guide/streaming-video-quiz','/guide/birthday-farewell-party','/guide/conversation-starter-questions','/guide/no-answers-troubleshooting',
 // 2026-12-24：「みんなの答え」の集計と、数字の読みもの
 '/guide/daily-quiz','/guide/answers','/guide/answers-food','/guide/answers-daily-life','/guide/answers-school','/guide/answers-friends','/guide/answers-love','/guide/answers-personality','/guide/answers-what-if','/guide/answers-hobby-travel','/guide/data-how-many-friends-answer','/guide/data-hard-to-guess-questions','/guide/data-average-score','/guide/editorial-policy']);
// Pack pages (/challenge/library/<pack>) were added on 2026-11-16.
const PUBLIC_PATHS=new Set(['/','/challenge','/challenge/library','/challenge/ranking','/challenge-guide','/about','/product','/terms','/privacy','/legal','/content-guidelines','/minor-policy',...GUIDE_PATHS,...[...questionPacks(false),...jaOnlyPacks()].map(pack=>'/challenge/library/'+pack.slug),
 // 2026-11-27 (Codex review 11/26 #2-1): the en/es/pt reading pages (/<locale>/guide/<slug>)
 // (every article of each language, including the English-only one added on 2026-12-05)
 ...Object.values(INTL_GUIDES).flatMap(guide=>Object.values(guide.articles).map(article=>'/guide/'+article.slug))]);
export function pvPublicPath(path,locales){const parts=path.split('/').filter(Boolean);if(locales.includes(parts[0]))parts.shift();const route=parts.length?'/'+parts.join('/'):'/';return PUBLIC_PATHS.has(route)?route:null;}
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const json=value=>JSON.stringify(value).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
export const CF_PV_TOKEN='d0480a717f184d468c77bfe7126340d0'; // public installation ID
export function injectPVChoice(html,url,locale,locales,mode='consent',googlePolicy='off'){
 const route=pvPublicPath(url.pathname,locales);if(!route||html.includes('id="wata-pv-config"'))return html;
 mode=mode==='notice'||mode==='pending-notice'?mode:'consent';
 const privacy=(locale==='ja'?'':'/'+locale)+'/privacy';
 const config={v:1,policy:'passive',mode,locale,privacy,token:CF_PV_TOKEN,publicPaths:[...PUBLIC_PATHS],locales};
 const script='<script type="application/json" id="wata-pv-config">'+json(config)+'</script><script defer src="/global-pv.js?v=20261125-preference-2"></script>';
 let out=html.replace(/<\/body>/i,script+'</body>');
 const parts=url.pathname.split('/').filter(Boolean);if(locales.includes(parts[0]))parts.shift();
 if(parts.join('/')==='privacy'){
  const notice=PV_NOTICE_COPY[locale]||PV_NOTICE_COPY.ja,copy=pvCopy(locale);
  const googleDetails=googlePolicy==='jp-basic'&&JP_BASIC_DESCRIPTION[locale]?'<p><a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">'+(locale==='ja'?'Googleによるデータの利用':'How Google uses data')+'</a></p><p><a href="https://privacy.microsoft.com/privacystatement" target="_blank" rel="noopener noreferrer">'+(locale==='ja'?'Microsoftのプライバシーに関する声明（Clarity）':'Microsoft Privacy Statement (Clarity)')+'</a></p>':'';
  const scope=(PASSIVE_SCOPE[locale]||PASSIVE_SCOPE.en).replace('{date}','2026-11-07 00:00 JST / 2026-11-06 15:00 UTC').replace('{date2}','2026-11-22 00:00 JST / 2026-11-21 15:00 UTC');
  const description=notice[1]+' '+(PV_NOTICE_DETAILS[locale]||PV_NOTICE_DETAILS.ja)+' '+(PV_NOTICE_REUSE[locale]||PV_NOTICE_REUSE.ja);
  const policy='<section id="cloudflare-pv-policy" data-testid="cloudflare-pv-policy"><h2>'+escape(copy[0])+'</h2><p>'+escape(scope)+'</p><p>'+escape(description)+'</p><p>'+escape(notice[2])+'</p><p>'+escape(googlePolicy==='jp-basic'&&JP_BASIC_DESCRIPTION[locale]?JP_BASIC_DESCRIPTION[locale]:GOOGLE_OFF[locale]||GOOGLE_OFF.en)+'</p>'+googleDetails+'<p><a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer">Cloudflare — '+escape(copy[5])+'</a></p><p><a href="?analytics=exclude">'+escape(locale==='ja'?'すべてのアクセス解析を停止':locale==='en'?'Stop all access analytics':PV_STOP_COPY[locale]||PV_STOP_COPY.en)+'</a></p></section>';
  out=out.replace(/<article\b[^>]*class="legal-card"[^>]*>/i,'$&'+policy);
 }
 return out;
}
