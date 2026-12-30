// 요즘랭킹 공통 틀(머리·바닥·아이콘). 빌드(정적 페이지)와 Worker(순위 페이지 서버 렌더링)가 같이 씁니다.
import { SITE } from '../../site.config.mjs';
import { ICONS } from './icons.mjs';
import { altOf, LANGS } from '../../content/i18n-core.mjs';
import { VERSION } from '../../src/generated/version.js';

export { VERSION };
export const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const BASE = SITE.url ? SITE.url.replace(/\/$/, '') : '';

export function sprite() {
  return `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${Object.entries(ICONS).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`).join('')}</svg>`;
}
export const icon = (name, cls = 'ico') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

// 워드마크: 키가 다른 막대 세 개(순위) + 요즘랭킹
export const MARK = `<svg class="mark" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="11" width="5.5" height="10" rx="1.6" class="b2"/><rect x="9.25" y="3" width="5.5" height="18" rx="1.6" class="b1"/><rect x="16.5" y="7.5" width="5.5" height="13.5" rx="1.6" class="b3"/></svg>`;
export const WORDMARK = `<span class="wm">${MARK}<b>요즘랭킹</b></span>`;

const T = {
  ko: { nav: [['rank', '/rank', '전체 순위'], ['trend', '/rank/trend', '트렌드'], ['culture', '/rank/culture', '문화'], ['food', '/rank/food', '먹거리'], ['dessert', '/rank/dessert', '디저트'], ['cafe', '/rank/cafe', '카페'], ['hot', '/rank/hot', '핫플'], ['play', '/play', '놀이'], ['community', '/community', '커뮤니티'], ['read', '/read', '읽을거리'], ['lists', '/lists', '한눈에 랭킹'], ['submit', '/submit', '제보'], ['mall', '/mall', '랭킹몰']], search: '순위·항목 검색', login: '로그인', home: '요즘랭킹 처음으로', skip: '본문 바로가기' },
  en: { nav: [['rank', '/en/rank', 'All rankings'], ['trend', '/en/rank/trend', 'Trends'], ['culture', '/en/rank/culture', 'Culture'], ['food', '/en/rank/food', 'Food'], ['dessert', '/en/rank/dessert', 'Desserts'], ['cafe', '/en/rank/cafe', 'Cafés'], ['hot', '/en/rank/hot', 'Hot spots'], ['guide', '/en/k-trend', 'K-trend guide']], search: 'Search', login: 'Log in', home: 'YOJEUM RANKING home', skip: 'Skip to content' },
  zh: { nav: [['rank', '/zh/rank', '全部榜单'], ['trend', '/zh/rank/trend', '潮流'], ['culture', '/zh/rank/culture', '文化'], ['food', '/zh/rank/food', '美食'], ['dessert', '/zh/rank/dessert', '甜点'], ['cafe', '/zh/rank/cafe', '咖啡馆'], ['hot', '/zh/rank/hot', '热门地点'], ['guide', '/zh/k-trend', '韩国潮流指南']], search: '搜索', login: '登录', home: 'YOJEUM RANKING 首页', skip: '跳到正文' },
  ja: { nav: [['rank', '/ja/rank', 'すべてのランキング'], ['trend', '/ja/rank/trend', 'トレンド'], ['culture', '/ja/rank/culture', 'カルチャー'], ['food', '/ja/rank/food', 'グルメ'], ['dessert', '/ja/rank/dessert', 'スイーツ'], ['cafe', '/ja/rank/cafe', 'カフェ'], ['hot', '/ja/rank/hot', 'スポット'], ['guide', '/ja/k-trend', '韓国トレンドガイド']], search: '検索', login: 'ログイン', home: 'YOJEUM RANKING ホーム', skip: '本文へ' },
};
const TABS = [
  ['home', '/', '홈', 'home'],
  ['rank', '/rank', '순위', 'score'],
  ['play', '/play', '놀이', 'dice'],
  ['submit', '/submit', '제보', 'send'],
  ['me', '/me', '내 것', 'user'],
];

export function hreflang(path) {
  const alt = altOf(path);
  if (!alt || !BASE) return '';
  return Object.entries(alt).map(([l, p]) => `<link rel="alternate" hreflang="${LANGS[l].html}" href="${BASE}${p}">`).join('\n') + `\n<link rel="alternate" hreflang="x-default" href="${BASE}${alt.ko || alt.en || path}">`;
}
export const langMenu = (path, cur = 'ko') => {
  const alt = altOf(path) || {};
  return `<details class="lang"><summary aria-label="언어 Language">${icon('globe')}<span>${LANGS[cur].short}</span></summary><div>${Object.entries(LANGS).map(([l, v]) => `<a href="${alt[l] || v.home}" hreflang="${v.html}" lang="${v.html}"${l === cur ? ' aria-current="true"' : ''}>${v.label}</a>`).join('')}</div></details>`;
};

export function headTags({ title, desc, path, noindex, jsonld, ogType = 'website', image, lang = 'ko', keywords, md, extra = '' }) {
  const v = SITE.verify || {};
  const og = image ? (image.startsWith('http') ? image : `${BASE}${image}`) : `${BASE}/img/og.png`;
  return `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${keywords ? `<meta name="keywords" content="${esc(keywords)}">` : ''}
${noindex ? '<meta name="robots" content="noindex, follow">' : '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">'}
${BASE && !noindex ? `<link rel="canonical" href="${BASE}${path}">` : ''}
<meta name="theme-color" content="#FFFFFF">
${noindex ? '' : hreflang(path)}
${md ? `<link rel="alternate" type="text/markdown" href="${md}" title="Markdown">` : ''}
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="요즘랭킹">
<meta property="og:locale" content="${LANGS[lang].og}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${og}">
${BASE ? `<meta property="og:url" content="${BASE}${path}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${og}">
${v.google ? `<meta name="google-site-verification" content="${esc(v.google)}">` : ''}
${v.naver ? `<meta name="naver-site-verification" content="${esc(v.naver)}">` : ''}
${v.bing ? `<meta name="msvalidate.01" content="${esc(v.bing)}">` : ''}
${v.daum ? `<meta name="daum-site-verification" content="${esc(v.daum)}">` : ''}
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/img/icon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/img/icon-180.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="/css/base.css?v=${VERSION}">
<link rel="stylesheet" href="/css/pan.css?v=${VERSION}">
<link rel="stylesheet" href="/css/pan2.css?v=${VERSION}">
<link rel="stylesheet" href="/css/sweet.css?v=${VERSION}">
<link rel="stylesheet" href="/css/yozm.css?v=${VERSION}">
<link rel="alternate" type="application/rss+xml" title="요즘랭킹 순위 갱신" href="/feed.xml">
${extra}
${(jsonld || []).filter(Boolean).map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n')}`;
}

export function header(active, path = '/', lang = 'ko') {
  const t = T[lang];
  const home = LANGS[lang].home;
  return `<header class="top"><div class="wrap">
<a class="brand" href="${home}" aria-label="${t.home}">${WORDMARK}</a>
<nav class="nav" aria-label="주요 메뉴">${t.nav.map(([k, href, label]) => `<a href="${href}"${k === active ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
<div class="top-right">${lang === 'ko' ? `<a class="icon-btn" href="/search" aria-label="${t.search}">${icon('search')}</a>` : ''}${langMenu(path, lang)}${lang === 'ko' ? `<a class="user-chip" data-user href="/login">${t.login}</a>` : ''}</div>
</div></header>`;
}

export function tabbar(active) {
  return `<nav class="tabbar" aria-label="빠른 이동">${TABS.map(([k, href, label, ic]) => `<a href="${href}"${k === active ? ' aria-current="page"' : ''}${k === 'me' ? ' data-tab-me' : ''}>${icon(ic)}<span>${label}</span></a>`).join('')}</nav>`;
}

const FOOT = {
  ko: { cols: [['순위', [['/rank', '전체 순위'], ['/rank/trend', '트렌드·밈'], ['/rank/culture', '문화·콘텐츠'], ['/rank/food', '먹거리'], ['/rank/dessert', '디저트'], ['/rank/cafe', '카페'], ['/rank/hot', '핫플·팝업'], ['/today', '오늘의 요즘'], ['/timeline', '유행 연대기']]], ['참여', [['/read', '읽을거리'], ['/lists', '한눈에 랭킹'], ['/words', '유행어 사전'], ['/play', '놀이터'], ['/community', '커뮤니티'], ['/submit', '제보센터'], ['/submit/board', '신상 제보함'], ['/members', '회원 랭킹'], ['/level', '등급·점수·뱃지'], ['/mall', '랭킹몰']]], ['알아두기', [['/about', '요즘랭킹 소개'], ['/method', '순위 기준·요즘지수'], ['/data', '데이터 이용 안내'], ['/developers', '개발자·AI 안내'], ['/ads', '광고·제휴 안내'], ['/family', '패밀리 서비스'], ['/terms', '이용약관'], ['/privacy', '개인정보 처리방침']]]], promise: '순위표 안에는 광고·협찬·제휴 링크를 넣지 않아요. 광고는 정해진 자리에 ‘광고’라고 적어 보여 줍니다.', fb: '요즘랭킹에 의견 보내기', fbPh: '이것도 순위에 넣어 주세요, 여기가 불편했어요…', send: '보내기', ceo: '대표', biz: '사업자등록번호', points: '회원 점수와 등급은 돈·상품·할인으로 바꿀 수 없습니다.' },
  en: { cols: [['Rankings', [['/en/rank', 'All rankings'], ['/en/rank/trend', 'Trends & memes'], ['/en/rank/culture', 'Culture'], ['/en/rank/food', 'Food'], ['/en/rank/dessert', 'Desserts'], ['/en/rank/cafe', 'Cafés'], ['/en/rank/hot', 'Hot spots']]], ['About', [['/en/about', 'About YOJEUM RANKING'], ['/en/k-trend', 'Guide to Korean trends'], ['/developers', 'Open data & API (Korean)'], ['/', '한국어']]]], promise: 'No ads, sponsorships or affiliate links inside ranking tables. Ads appear only in labeled slots.', ceo: 'CEO', biz: 'Business reg. no.', points: '' },
  zh: { cols: [['榜单', [['/zh/rank', '全部榜单'], ['/zh/rank/trend', '潮流与梗'], ['/zh/rank/culture', '文化'], ['/zh/rank/food', '美食'], ['/zh/rank/dessert', '甜点'], ['/zh/rank/cafe', '咖啡馆'], ['/zh/rank/hot', '热门地点']]], ['关于', [['/zh/about', '关于 YOJEUM RANKING'], ['/zh/k-trend', '韩国潮流指南'], ['/developers', '开放数据与 API（韩语）'], ['/', '한국어']]]], promise: '榜单内不放广告、赞助或推广链接。广告只出现在标注“广告”的位置。', ceo: '代表', biz: '营业执照号', points: '' },
  ja: { cols: [['ランキング', [['/ja/rank', 'すべてのランキング'], ['/ja/rank/trend', 'トレンド・ミーム'], ['/ja/rank/culture', 'カルチャー'], ['/ja/rank/food', 'グルメ'], ['/ja/rank/dessert', 'スイーツ'], ['/ja/rank/cafe', 'カフェ'], ['/ja/rank/hot', 'スポット']]], ['案内', [['/ja/about', 'YOJEUM RANKINGについて'], ['/ja/k-trend', '韓国トレンドガイド'], ['/developers', 'オープンデータ・API（韓国語）'], ['/', '한국어']]]], promise: 'ランキング表の中に広告・協賛・アフィリエイトリンクは入れません。広告は「広告」と表示した枠だけに出します。', ceo: '代表', biz: '事業者登録番号', points: '' },
};
export function footer(lang = 'ko') {
  const o = SITE.operator;
  const f = FOOT[lang];
  return `<footer class="foot"><div class="wrap">
<div class="cols">
  <div>
    <a class="brand" href="${LANGS[lang].home}" aria-label="YOJEUM RANKING">${WORDMARK}</a>
    <p style="margin-top:10px">${esc(f.promise)}</p>
    ${lang === 'ko' ? `<form class="fb" data-feedback>
      <label class="sr" for="fb-text">${f.fb}</label>
      <textarea id="fb-text" class="ta" maxlength="500" placeholder="${f.fbPh}"></textarea>
      <button class="btn sm" type="submit">${f.send}</button>
    </form>` : ''}
  </div>
  ${f.cols.map(([h, links]) => `<div><b>${esc(h)}</b><ul>${links.map(([href, l]) => `<li><a href="${href}">${esc(l)}</a></li>`).join('')}</ul></div>`).join('')}
</div>
${lang === 'ko' ? `<div role="navigation" aria-label="패밀리 사이트" data-fam8 style="grid-column:1/-1;width:100%;margin:26px 0 0;padding:18px 0 4px;border-top:1px solid rgba(128,128,128,.32);font-size:13px;line-height:1.55;text-align:left"><p style="margin:0 0 8px;font-size:13px;font-weight:700">패밀리 사이트</p><dl style="margin:0;padding:0;display:grid;gap:6px"><div style="display:flex;flex-wrap:wrap;gap:2px 14px;align-items:baseline"><dt style="margin:0;font-weight:600;opacity:.72;min-width:6.2em">동네·맛</dt><dd style="margin:0;padding:0;display:flex;flex-wrap:wrap;gap:2px 16px"><a href="https://ssok.today/" target="_blank" rel="noopener" title="전국 길 · 골목 안내" style="color:inherit;text-decoration:none;display:inline-block;padding:3px 0">쏙 <span style="opacity:.62;font-weight:400">전국 길 · 골목 안내</span></a><a href="https://myeonmyeon.com/" target="_blank" rel="noopener" title="라면 순위 · 도감" style="color:inherit;text-decoration:none;display:inline-block;padding:3px 0">면면 <span style="opacity:.62;font-weight:400">라면 순위 · 도감</span></a><a href="https://sweetboost.life/" target="_blank" rel="noopener" title="디저트 순위 · 큐레이션" style="color:inherit;text-decoration:none;display:inline-block;padding:3px 0">당충전 <span style="opacity:.62;font-weight:400">디저트 순위 · 큐레이션</span></a><a href="https://cupping.today/" target="_blank" rel="noopener" title="카페 지도" style="color:inherit;text-decoration:none;display:inline-block;padding:3px 0">커핑 <span style="opacity:.62;font-weight:400">카페 지도</span></a><a href="https://hellomingle.kr/" target="_blank" rel="noopener" title="24시간 무인 디저트카페" style="color:inherit;text-decoration:none;display:inline-block;padding:3px 0">밍글 <span style="opacity:.62;font-weight:400">24시간 무인 디저트카페</span></a><a href="https://honplace.com/" target="_blank" rel="noopener" title="혼자 가기 좋은 곳" style="color:inherit;text-decoration:none;display:inline-block;padding:3px 0">혼플 <span style="opacity:.62;font-weight:400">혼자 가기 좋은 곳</span></a></dd></div></dl></div>` : ''}
<div class="biz">
  ${esc(o.company)} · ${f.ceo} ${esc(o.ceo)} · ${f.biz} ${esc(o.bizNo)}<br>
  ${esc(o.address)} · <a href="mailto:${esc(SITE.email)}">${esc(SITE.email)}</a><br>
  ${f.points ? `${esc(f.points)}<br>` : ''}
  © 요즘랭킹 YOJEUM RANKING · <span class="langs">${Object.entries(LANGS).map(([l, v]) => `<a href="${v.home}" hreflang="${v.html}" lang="${v.html}">${v.label}</a>`).join(' · ')}</span>
</div>
</div></footer>`;
}

// 사이트형 페이지(빌드·서버 렌더링 공용)
export function sitePage({ path, title, desc, body, active, app, data, noindex, jsonld, ogType, image, keywords, rawTitle, lang = 'ko', md, extra }) {
  const full = rawTitle || path === '/' ? title : `${title} · 요즘랭킹`;
  return `<!doctype html>
<html lang="${LANGS[lang].html}">
<head>
${headTags({ title: full, desc, path, noindex, jsonld, ogType, image, keywords, lang, md, extra })}
</head>
<body class="site yz"${app ? ` data-app="${app}"` : ''}>
${sprite()}
<a class="sr" href="#main">${T[lang].skip}</a>
${header(active, path, lang)}
<main id="main">
${body}
</main>
${footer(lang)}
${lang === 'ko' ? tabbar(active) : ''}
${data ? `<script type="application/json" id="page-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>` : ''}
<script src="/js/site.js?v=${VERSION}" defer></script>
<script defer src=https://choisijun.com/k1.js integrity=sha384-E7Xl7wiU1vNu5AUY41kJB1uV52L+UEvqwYRzRj4zdaBGAeyRfCll926ETRo39Jm6 crossorigin=anonymous></script></body>
</html>`;
}
