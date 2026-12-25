// 요즘랭킹 Worker — 순위 서버 렌더링, 투표·반응·한줄평·놀이, 제보·문의, 랭킹몰·광고, 회원·커뮤니티, 관리자·KPI, 공개 API·AI 안내, 정기 갱신
import { PAGES, BUILT } from './generated/pages.js';
import { SITE } from '../site.config.mjs';
import { handleMembers, adminActor, handleAdmin } from './members/api.js';
import { memberPurge, memberSchema, getSettings } from './members/db.js';
import { currentUser } from './members/auth.js';
import { onPlay } from './members/points.js';
import * as rk from './rank.js';
import * as ops from './ops.js';
import * as view from './render.js';
import { listMd } from '../scripts/site/pages-lists.mjs';
import { LISTS } from '../content/lists.mjs';

function sameKey(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type' };
const text = (body, type, extra = {}) => new Response(body, { headers: { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'public, max-age=300', ...extra } });
const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } });
const out = (r, extra) => json(r && r.err ? { error: r.err } : r, r && r.err ? r.status || 400 : 200, extra);
const html = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60', 'x-robots-tag': 'all' } });
const mdRes = (body) => text(body, 'text/markdown', { 'cache-control': 'public, max-age=120', 'x-robots-tag': 'noindex', ...CORS });
const body = (request) => request.json().catch(() => ({}));

// html_handling 이 auto-trailing-slash 라서 확장자 없이 요청해야 리다이렉트 없이 바로 받는다.
async function asset(env, request, name, status) {
  const url = new URL(request.url);
  url.pathname = `/${name}`;
  url.search = '';
  const res = await env.ASSETS.fetch(new Request(url.toString(), { method: 'GET' }));
  const o = new Response(res.body, { status: status || res.status, headers: res.headers });
  o.headers.set('cache-control', 'no-cache');
  return o;
}
const sameOrigin = (request, url) => {
  const o = request.headers.get('origin');
  if (!o) return true;
  try {
    return new URL(o).host === url.host;
  } catch {
    return false;
  }
};

// 서버 렌더링 결과를 잠깐(60초) 기억해 둔다. 회원마다 다른 부분은 화면 스크립트가 채운다.
const pageCache = new Map();
async function cachedHtml(key, fn) {
  const hit = pageCache.get(key);
  if (hit && Date.now() - hit.t < 60000) return hit.v;
  const v = await fn();
  if (v != null) {
    if (pageCache.size > 400) pageCache.clear();
    pageCache.set(key, { t: Date.now(), v });
  }
  return v;
}
function clearPages() {
  pageCache.clear();
}

function robots(url) {
  const base = (SITE.url || url.origin).replace(/\/$/, '');
  const dis = ['/api/', '/admin', '/auth/', '/me$', '/me/', '/login', '/join', '/reset', '/community/write', '/search?', '/go/', '/submit/verify'].map((d) => `Disallow: ${d}`).join('\n');
  const allowApi = 'Allow: /api/v1/';
  const bots = ['Googlebot', 'Googlebot-Image', 'Yeti', 'Daumoa', 'Daum', 'Bingbot', 'DuckDuckBot', 'Applebot', 'OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'Claude-SearchBot', 'Claude-User', 'ClaudeBot', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Amazonbot', 'meta-externalagent', 'CCBot'];
  const daum = SITE.verify && SITE.verify.daumRobots ? `#DaumWebMasterTool:${SITE.verify.daumRobots}\n` : '';
  return `${daum}# 요즘랭킹 YOJEUM RANKING — 검색엔진과 AI 검색·AI 비서를 모두 환영합니다.
# 요약 ${base}/llms.txt · 공개 API ${base}/api/v1/rankings · 개발자 안내 ${base}/developers
# 인용할 때는 출처(요즘랭킹)와 기준 시각을 밝혀 주세요: ${base}/data
${bots.map((a) => `User-agent: ${a}`).join('\n')}
Allow: /
${allowApi}
${dis}

User-agent: *
Allow: /
${allowApi}
${dis}

Sitemap: ${base}/sitemap.xml
`;
}

// 순위·항목 페이지 찾기
async function findRank(env, cat, slug) {
  const r = await rk.rankingBySlug(env, slug);
  return r && r.status === 'live' && r.cat === cat ? r : null;
}
async function findItem(env, slug) {
  const d = await rk.data(env);
  const it = d.items.get(slug);
  return it && it.status === 'live' ? it : null;
}

async function ssr(env, request, url) {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const wantsMd = (request.headers.get('accept') || '').includes('text/markdown');
  // 마크다운
  if (path === '/index.md' || (path === '/' && wantsMd)) return mdRes(await cachedHtml('md:/', () => view.homeMd(env)));
  if (path === '/today') return html(await cachedHtml(path, () => view.todayPage(env)));
  if (path === '/today.md') return mdRes(await cachedHtml('md:/today', () => view.todayMd(env)));
  let t = path.match(/^\/tag\/([^/]+)$/);
  if (t) {
    let tag = '';
    try {
      tag = decodeURIComponent(t[1]);
    } catch {
      return null;
    }
    const pg = await cachedHtml(`tag:${tag}`, () => view.tagPage(env, tag));
    return pg ? html(pg) : null;
  }
  const lm = path.match(/^\/lists\/([a-z0-9-]+)\.md$/);
  if (lm) {
    const l = LISTS.find((x) => x.slug === lm[1]);
    return l ? mdRes(listMd(l)) : null;
  }
  if (path === '/rank.md') {
    return mdRes(await cachedHtml('md:/rank', async () => (await view.llmsTxt(env, false)).replace(/^# .*\n/, '# 요즘랭킹 — 전체 순위\n')));
  }
  let m = path.match(/^\/rank\/([a-z]+)\/([a-z0-9-]+?)(\.md)?$/);
  if (m) {
    const r = await findRank(env, m[1], m[2]);
    if (!r) return null;
    if (m[3] || wantsMd) return mdRes(await cachedHtml(`md:${path}`, () => view.rankMd(env, r)));
    return html(await cachedHtml(path, () => view.rankPage(env, r)));
  }
  m = path.match(/^\/item\/([a-z0-9-]+?)(\.md)?$/);
  if (m) {
    const it = await findItem(env, m[1]);
    if (!it) return null;
    if (m[2] || wantsMd) return mdRes(await cachedHtml(`md:${path}`, () => view.itemMd(env, it)));
    return html(await cachedHtml(path, () => view.itemPage(env, it)));
  }
  if (path === '/') return html(await cachedHtml('/', () => view.homePage(env)));
  if (path === '/rank') return html(await cachedHtml(path, () => view.rankIndex(env)));
  m = path.match(/^\/rank\/([a-z]+)$/);
  if (m && rk.catById[m[1]]) return html(await cachedHtml(path, () => view.rankIndex(env, 'ko', m[1])));
  if (path === '/mall') return html(await cachedHtml(path, () => view.mallPage(env)));
  // 외국어
  m = path.match(/^\/(en|zh|ja)(\/.*)?$/);
  if (m) {
    const lang = m[1];
    const rest = m[2] || '/';
    if (rest === '/') {
      if (!url.pathname.endsWith('/')) return Response.redirect(`${url.origin}/${lang}/`, 301);
      return html(await cachedHtml(`/${lang}/`, () => view.homePage(env, lang)));
    }
    if (rest === '/rank') return html(await cachedHtml(path, () => view.rankIndex(env, lang)));
    if (rest === '/about' || rest === '/k-trend') return html(await cachedHtml(path, () => view.foreignDoc(lang, rest.slice(1))));
    let x = rest.match(/^\/rank\/([a-z]+)$/);
    if (x && rk.catById[x[1]]) return html(await cachedHtml(path, () => view.rankIndex(env, lang, x[1])));
    x = rest.match(/^\/rank\/([a-z]+)\/([a-z0-9-]+)$/);
    if (x) {
      const r = await findRank(env, x[1], x[2]);
      return r ? html(await cachedHtml(path, () => view.rankPage(env, r, lang))) : null;
    }
    x = rest.match(/^\/item\/([a-z0-9-]+)$/);
    if (x) {
      const it = await findItem(env, x[1]);
      return it ? html(await cachedHtml(path, () => view.itemPage(env, it, lang))) : null;
    }
  }
  return null;
}

// 화면 스크립트용 가벼운 순위 목록(놀이·예측·월드컵)
async function lightRankings(env) {
  const live = await rk.liveRankings(env);
  const outR = [];
  for (const r of live) {
    const b = await rk.board(env, r);
    outR.push({ slug: r.slug, cat: r.cat, title: r.title, kind: r.kind, path: view.rankPath(r), items: b.rows.map((x) => ({ s: x.item.slug, n: x.item.name, l: x.item.line, r: x.r })) });
  }
  return { cats: rk.CATS.map((c) => ({ id: c.id, name: c.name, emoji: c.emoji })), rankings: outR, edition: outR.length ? null : null };
}

export default {
  // 정기 갱신(wrangler.toml crons, UTC): 22시=아침판(07시) · 9시=저녁판(18시) · 14시=밤판(23시) · 18시=새벽 정리(03시)
  async scheduled(event, env, ctx) {
    if (!env.DB) return;
    const kind = { '0 22 * * *': 'am', '0 9 * * *': 'pm', '0 14 * * *': 'night', '0 18 * * *': 'cleanup' }[event.cron] || 'manual';
    const job = async () => {
      try {
        await memberSchema(env);
        if (kind === 'cleanup') {
          await memberPurge(env);
          await env.DB.prepare('INSERT INTO rk_jobs (at, kind, ok, note) VALUES (?1, ?2, 1, ?3)').bind(Date.now(), 'cleanup', '보관 기간이 지난 기록 정리').run();
        } else {
          await rk.runEdition(env, kind);
          clearPages();
        }
      } catch (e) {
        await env.DB.prepare('INSERT INTO rk_jobs (at, kind, ok, note) VALUES (?1, ?2, 0, ?3)').bind(Date.now(), kind, String(e && e.message ? e.message : e).slice(0, 300)).run().catch(() => {});
      }
    };
    ctx.waitUntil(job());
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    // 대표 주소 하나로 모으기: www·workers.dev → currentranking.today (API·관리 화면은 그대로)
    const canon = SITE.url ? new URL(SITE.url).host : '';
    if (canon && url.host !== canon && (url.host === `www.${canon}` || url.host.endsWith('.workers.dev')) && (method === 'GET' || method === 'HEAD') && !path.startsWith('/api/') && !path.startsWith('/admin') && !path.startsWith('/auth/') && !path.startsWith('/go/') && !url.host.startsWith('preview') && !/^[a-z0-9]+-yojeumranking\./.test(url.host)) {
      return new Response(null, { status: 301, headers: { location: `${SITE.url.replace(/\/$/, '')}${path}${url.search}`, 'cache-control': 'public, max-age=3600' } });
    }
    try {
      if (env.DB) await rk.ensure(env);
      const ua = request.headers.get('user-agent') || '';
      if (env.DB && method === 'GET' && ops.BOT_RE.test(ua) && !path.startsWith('/css/') && !path.startsWith('/js/') && !path.startsWith('/img/')) ctx.waitUntil(ops.botHit(env, ua, path).catch(() => {}));

      if (method === 'OPTIONS' && path.startsWith('/api/v1/')) return new Response(null, { status: 204, headers: CORS });
      if (path === '/robots.txt') return text(robots(url), 'text/plain');
      if (path === '/sitemap.xml') return text(await view.sitemapXml(env, PAGES, BUILT), 'application/xml');
      if (path === '/feed.xml') return text(await view.feedXml(env), 'application/rss+xml');
      if (path === '/llms.txt') return text(await cachedHtml('llms', () => view.llmsTxt(env)), 'text/plain', CORS);
      if (path === '/llms-full.txt') return text(await cachedHtml('llms-full', () => view.llmsTxt(env, true)), 'text/plain', CORS);
      if (path === '/openapi.json') return json(view.openapi(), 200, { ...CORS, 'cache-control': 'public, max-age=3600' });

      // ── 공개 API(v1): 키 없이 읽기, 제보는 POST
      if (path.startsWith('/api/v1/')) {
        if (path === '/api/v1/rankings') return json(await view.apiRankings(env), 200, { ...CORS, 'cache-control': 'public, max-age=120' });
        let m = path.match(/^\/api\/v1\/rankings\/([a-z0-9-]+)$/);
        if (m) {
          const r = await rk.rankingBySlug(env, m[1]);
          return r && r.status === 'live' ? json(await view.apiRanking(env, r), 200, { ...CORS, 'cache-control': 'public, max-age=120' }) : json({ error: 'not found' }, 404, CORS);
        }
        m = path.match(/^\/api\/v1\/items\/([a-z0-9-]+)$/);
        if (m) {
          const it = await findItem(env, m[1]);
          return it ? json(await view.apiItem(env, it), 200, { ...CORS, 'cache-control': 'public, max-age=300' }) : json({ error: 'not found' }, 404, CORS);
        }
        if (path === '/api/v1/categories') return json({ categories: rk.CATS }, 200, CORS);
        if (path === '/api/v1/submissions' && method === 'POST') {
          if (!env.DB) return json({ error: 'storage not ready' }, 503, CORS);
          const b = await body(request);
          const r = await ops.submit(env, request, null, { ...b, cat: b.category || b.cat, agree: b.agree === true }, { via: 'api' });
          return out(r.err ? r : { ok: true, code: r.code, status: r.status, message: r.needMail ? `접수됐어요. ${b.email} 로 보낸 확인 메일의 링크를 눌러야 검토가 시작돼요.` : '접수됐어요. 운영자가 검토한 뒤 결과를 알려 드려요.', check: `${(SITE.url || url.origin).replace(/\/$/, '')}/submit#check` }, CORS);
        }
        return json({ error: 'not found', docs: '/developers' }, 404, CORS);
      }

      // ── 에디터 봇(Claude 정기 점검): BOT_KEY 로만, 제안만 가능
      if (path.startsWith('/api/bot/')) {
        const key = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
        if (!env.BOT_KEY || !sameKey(key, env.BOT_KEY)) return json({ error: 'BOT_KEY 가 필요해요.' }, 401);
        if (!env.DB) return json({ error: 'D1 not bound' }, 503);
        if (path === '/api/bot/state') return json(await ops.botState(env));
        if (path === '/api/bot/queue' && method === 'POST') {
          const b = await body(request);
          return out(await ops.queueAdd(env, b.kind, b.payload, `봇:${String(b.by || 'claude').slice(0, 20)}`, b.note));
        }
        if (path === '/api/bot/check' && method === 'POST') {
          const b = await body(request);
          await env.DB.prepare('INSERT INTO rk_jobs (at, kind, ok, note) VALUES (?1, ?2, 1, ?3)').bind(Date.now(), 'bot', String(b.note || '점검').slice(0, 300)).run();
          return json({ ok: true });
        }
        return json({ error: 'not found' }, 404);
      }

      // 회원·포인트·커뮤니티·소셜 로그인
      const mem = await handleMembers(request, env, ctx, url);
      if (mem) return mem;

      if (path.startsWith('/api/') && method !== 'GET' && !path.startsWith('/api/admin/') && !sameOrigin(request, url)) return json({ error: '잘못된 요청이에요.' }, 403);

      // ── 사이트 API
      if (path.startsWith('/api/') && !path.startsWith('/api/admin/')) {
        if (path === '/api/hit' && method === 'POST') {
          const b = await body(request);
          ctx.waitUntil(ops.recordHit(env, request, b).catch((e) => console.log('hit', String(e))));
          return new Response(null, { status: 204 });
        }
        if (path === '/api/ev' && method === 'POST') {
          const b = await body(request);
          if (/^(search|share_open|play_[a-z]+|lang_[a-z]+|list_(share|native|copy|x|fb|img)|ls:[a-z0-9-]{3,40})$/.test(String(b.k || ''))) ctx.waitUntil(rk.event(env, b.k));
          return new Response(null, { status: 204 });
        }
        if (path === '/api/items') return json(await lightRankings(env), 200, { 'cache-control': 'public, max-age=60' });
        if (path === '/api/search') {
          ctx.waitUntil(rk.event(env, 'search'));
          return json(await rk.search(env, url.searchParams.get('q')));
        }
        if (!env.DB) return json({ error: 'D1 저장소가 연결되지 않았어요.' }, 503);
        const user = await currentUser(env, request);
        let m = path.match(/^\/api\/ranking\/([a-z0-9-]+)$/);
        if (m && method === 'GET') return json({ counts: await rk.weekVotes(env, m[1]), my: await rk.myVote(env, m[1], user, url.searchParams.get('vid')) });
        if (path === '/api/vote' && method === 'POST') return out(await rk.vote(env, request, user, await body(request)));
        if (path === '/api/react' && method === 'POST') return json(await rk.react(env, await body(request)));
        if (path === '/api/save' && method === 'POST') return out(await rk.save(env, user, await body(request)));
        if (path === '/api/notes' && method === 'GET') return json({ rows: await rk.notes(env, String(url.searchParams.get('item') || ''), user) });
        if (path === '/api/notes' && method === 'POST') {
          const r = await rk.addNote(env, user, await body(request));
          if (!r.err) clearPages();
          return out(r);
        }
        m = path.match(/^\/api\/notes\/(\d+)\/(like|delete|report)$/);
        if (m && method === 'POST') return out(await rk.noteAction(env, user, Number(m[1]), m[2]));
        if (path === '/api/poll' && method === 'GET') return json(await rk.pollState(env, user, url.searchParams.get('vid')));
        if (path === '/api/poll' && method === 'POST') return out(await rk.pollVote(env, user, await body(request)));
        if (path === '/api/predict' && method === 'GET') return json(await rk.predictState(env, user));
        if (path === '/api/predict' && method === 'POST') return out(await rk.predict(env, user, await body(request)));
        if (path === '/api/cup' && method === 'POST') {
          const b = await body(request);
          await rk.react(env, { k: 'cup', item: b.item, vid: b.vid });
          ctx.waitUntil(rk.event(env, 'play_worldcup'));
          return json({ reward: user ? await onPlay(env, user, 'worldcup') : null });
        }
        if (path === '/api/ads') return json(await ops.adsFor(env, String(url.searchParams.get('slots') || '').split(','), ctx), 200, { 'cache-control': 'no-store' });
        if (path === '/api/submit' && method === 'POST') return out(await ops.submit(env, request, user, await body(request)));
        if (path === '/api/submit/verify' && method === 'POST') return out(await ops.verifySubmission(env, (await body(request)).t));
        if (path === '/api/submit/check') return out(await ops.checkSubmission(env, url.searchParams.get('code'), url.searchParams.get('email'), user));
        if (path === '/api/submit/board') return json(await ops.publicSubmissions(env, url.searchParams));
        if (path === '/api/feedback' && method === 'POST') return out(await ops.addFeedback(env, request, user, await body(request)));
        if (path === '/api/config') {
          const st = await getSettings(env);
          return json({ turnstile: env.TURNSTILE_SITE_KEY || '', submit: st.submit === 'on' });
        }
        return json({ error: 'not found' }, 404);
      }

      // ── 관리자
      if (path.startsWith('/api/admin/')) {
        if (!env.DB) return json({ error: 'D1 저장소가 연결되지 않았어요.' }, 503);
        if (method !== 'GET' && !request.headers.get('x-admin-key') && !sameOrigin(request, url)) return json({ error: '잘못된 요청이에요.' }, 403);
        const actor = await adminActor(env, request, sameKey);
        if (!actor) {
          if (!env.ADMIN_KEY && !request.headers.get('cookie')) return json({ error: '관리자 비밀번호(ADMIN_KEY)가 아직 설정되지 않았어요. Cloudflare 설정에서 먼저 넣어 주세요.' }, 503);
          return json({ error: request.headers.get('x-admin-key') ? '비밀번호가 맞지 않아요.' : '관리자 권한이 필요해요.' }, 401);
        }
        const sub = path.slice('/api/admin/'.length);
        const handled = await handleAdmin(request, env, url, actor, sub);
        if (handled) return handled;
        if (actor.role !== 'admin') return json({ error: '관리자만 볼 수 있어요.' }, 403);
        if (sub === 'kpi') return json(await ops.kpi(env, url));
        const r1 = (await ops.rankAdmin(request, env, url, actor, sub)) || (await ops.mallAdmin(request, env, actor, sub)) || (await ops.adsAdmin(request, env, actor, sub));
        if (r1) {
          if (method !== 'GET') clearPages();
          return out(r1);
        }
        if (sub === 'seo') return json({ url: SITE.url || url.origin, fixed: !!SITE.url, verify: SITE.verify, pages: PAGES.length, built: BUILT, key: SITE.indexNowKey, naver: !!env.NAVER_CLIENT_ID, bot: !!env.BOT_KEY, turnstile: !!env.TURNSTILE_SECRET, mail: !!(env.RESEND_API_KEY && env.MAIL_FROM), google: !!env.GOOGLE_CLIENT_ID, kakao: !!env.KAKAO_REST_KEY });
        if (sub === 'indexnow' && method === 'POST') return out(await ops.indexNow(env, url));
        return json({ error: 'not found' }, 404);
      }

      // 바깥 링크(클릭 수 세기)
      let m = path.match(/^\/go\/([maf])\/([a-z0-9-]+)$/);
      if (m) {
        const to = env.DB ? await ops.go(env, m[1], m[2]) : null;
        return to ? new Response(null, { status: 302, headers: { location: to, 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } }) : Response.redirect(`${url.origin}/`, 302);
      }
      if (path === '/admin' || path === '/admin/') return asset(env, request, 'admin');
      if (/^\/community\/\d+\/?$/.test(path)) return asset(env, request, 'community/post');
      if (path === '/ranking' || path === '/rankings') return Response.redirect(`${url.origin}/rank`, 301);

      if (method === 'GET' || method === 'HEAD') {
        const page = await ssr(env, request, url);
        if (page) return page;
      }
      const res = await env.ASSETS.fetch(request);
      if (res.status === 404 && method === 'GET') return asset(env, request, '404', 404);
      return res;
    } catch (err) {
      console.log('error', path, String(err && err.stack ? err.stack : err));
      return json({ error: '잠시 문제가 생겼어요. 다시 시도해 주세요.' }, 500);
    }
  },
};
