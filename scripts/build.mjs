// 요즘랭킹 빌드: 화면 스크립트 묶기 + 정적 페이지 + 사이트맵용 목록 + 앱 설치·오프라인 파일
// 실행: npm run build  (Cloudflare 빌드 명령에 넣어 두면 GitHub에서 고친 내용이 자동 반영됩니다)
// 홈·순위·항목·랭킹몰·llms.txt·사이트맵·RSS는 Worker가 요청 때마다 최신 판으로 그립니다.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { SITE } from '../site.config.mjs';
import { RANKINGS, ITEMS } from '../content/rankings.mjs';

const PUB = 'public';
const VERSION = Date.now().toString(36);
fs.mkdirSync('src/generated', { recursive: true });
fs.writeFileSync('src/generated/version.js', `// 빌드 때 자동으로 만들어지는 파일입니다. 고치지 마세요.\nexport const VERSION = '${VERSION}';\n`);

// 한눈에 랭킹: Worker가 쓰는 가벼운 최신 목록(전체 본문은 정적 파일에만 둠)
const { LISTS, fullTitle, isoAt } = await import('../content/lists-all.mjs');
fs.writeFileSync('src/generated/lists.js', `// 빌드 때 자동으로 만들어지는 파일입니다. 고치지 마세요.\nexport const LIST_COUNT = ${LISTS.length};\nexport const RECENT_LISTS = ${JSON.stringify(LISTS.slice(0, 60).map((l) => ({ slug: l.slug, name: fullTitle(l), hook: l.hook, sub: l.sub, top: l.items.slice(0, 5).map((x) => x[0]), at: isoAt(l) })))};\nexport const LIST_DATES = ${JSON.stringify(Object.fromEntries(LISTS.map((l) => [`/lists/${l.slug}`, l.date])))};\n`);

const { allPages, indexable } = await import('./site/pages.mjs');
const { listMd } = await import('./site/pages-lists.mjs');

// 1) 화면 스크립트
await build({
  entryPoints: { site: 'client/site/main.js', admin: 'client/admin-main.js' },
  outdir: `${PUB}/js`, bundle: true, format: 'iife', target: ['es2019'], minify: true, legalComments: 'none', charset: 'utf8', logLevel: 'warning',
});

// 2) 정적 페이지
const fileOf = (p) => (p.endsWith('/') ? `${p.slice(1)}index.html` : `${p.slice(1)}.html`);
let count = 0;
for (const pg of allPages()) {
  const f = path.join(PUB, fileOf(pg.path));
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, pg.html.replace(/__V__/g, VERSION));
  count++;
}

for (const l of LISTS) fs.writeFileSync(path.join(PUB, 'lists', `${l.slug}.md`), listMd(l));

// 3) 서버용 정적 페이지 목록(사이트맵)
const built = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
fs.writeFileSync('src/generated/pages.js', `// 빌드 때 자동으로 만들어지는 파일입니다. 고치지 마세요.\nexport const PAGES = ${JSON.stringify(indexable())};\nexport const BUILT = '${built}';\n`);

// 4) 앱 설치·오프라인
fs.writeFileSync(`${PUB}/manifest.webmanifest`, JSON.stringify({
  name: '요즘랭킹 — 요즘 뜨는 것 순위', short_name: '요즘랭킹', description: SITE.description, start_url: '/?src=app', scope: '/', display: 'standalone', background_color: '#ffffff', theme_color: '#5b3df5', lang: 'ko',
  icons: [{ src: '/img/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/img/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/img/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
  shortcuts: [{ name: '전체 순위', url: '/rank' }, { name: '제보하기', url: '/submit' }, { name: '1위 맞히기', url: '/play/predict' }],
}, null, 2));
const pre = ['/offline', `/css/base.css?v=${VERSION}`, `/css/pan.css?v=${VERSION}`, `/css/pan2.css?v=${VERSION}`, `/css/sweet.css?v=${VERSION}`, `/css/yozm.css?v=${VERSION}`, `/js/site.js?v=${VERSION}`];
fs.writeFileSync(`${PUB}/sw.js`, `// 요즘랭킹 오프라인 지원 — 빌드 때 자동으로 만들어집니다. 순위 페이지는 늘 네트워크를 먼저 봅니다.
const CACHE = 'yozm-${VERSION}';
const PRE = ${JSON.stringify(pre)};
const SKIP = /^\\/(api|admin|auth|me|login|join|go|submit)(\\/|$)/;
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => Promise.all(PRE.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || SKIP.test(url.pathname)) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => { const copy = res.clone(); if (res.ok) caches.open(CACHE).then((c) => c.put(url.pathname, copy)); return res; }).catch(() => caches.match(url.pathname).then((r) => r || caches.match('/offline'))));
    return;
  }
  if (/^\\/(css|js|img)\\//.test(url.pathname)) {
    e.respondWith(caches.match(req).then((hit) => { const net = fetch(req).then((res) => { if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone())); return res; }).catch(() => hit); return hit || net; }));
  }
});
`);

// 5) IndexNow 키 파일
if (SITE.indexNowKey) fs.writeFileSync(`${PUB}/${SITE.indexNowKey}.txt`, SITE.indexNowKey);

console.log(`요즘랭킹 빌드 완료: 정적 페이지 ${count}개, 순위 ${RANKINGS.length}개, 항목 ${ITEMS.length}개, 버전 ${VERSION}`);
