// 요즘랭킹 순위 엔진 — 항목·순위 불러오기, 요즘지수 계산, 판(아침·저녁·밤) 저장, 투표·반응·한줄평·저장·예측·양자택일
// 요즘지수 = 검색 관심 40 + 투표 40 + 사이트 반응 20 (순위마다 비중이 다를 수 있음). 광고·랭킹몰·제보·회원 등급은 계산에 넣지 않는다.
import { CATS, RANKINGS, ITEMS } from '../content/rankings.mjs';
import { FAMILY } from '../content/family.mjs';
import { POLLS } from '../content/play.mjs';
import { SITE } from '../site.config.mjs';
import { one, all, run, kstDay, kstHour, getSettings, setSetting, rateOk, memberSchema, DAY } from './members/db.js';
import { isBad, looksPersonal, normalize } from './lib/filter.js';
import { onVote, onPoll, onNote, onLike, onPredict, onPredictHit, onTop10 } from './members/points.js';
import { levelOf } from '../content/levels.mjs';

export { CATS };
export const catById = Object.fromEntries(CATS.map((c) => [c.id, c]));
const J = (s, d) => {
  try {
    return s ? JSON.parse(s) : d;
  } catch {
    return d;
  }
};
export const EDITIONS = { am: '아침판', pm: '저녁판', night: '밤판', first: '첫판' };
export const EDITION_EN = { am: 'Morning', pm: 'Evening', night: 'Night', first: 'First' };

// ── 시드(content/rankings.mjs) → D1. 관리 화면에서 고친 행(edited=1)은 덮어쓰지 않는다.
function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}
const SEED_HASH = hash(JSON.stringify([RANKINGS, ITEMS]));
let seeded = false;
export async function ensure(env) {
  if (!env.DB) return false;
  await memberSchema(env);
  if (seeded) return true;
  const st = await getSettings(env, true);
  if (st.seed !== SEED_HASH) {
    const now = Date.now();
    const stmts = [];
    for (const it of ITEMS) {
      stmts.push(env.DB.prepare(`INSERT INTO rk_items (slug, cat, name, line, body, tags, since, base, kw, mall, i18n, created, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12)
        ON CONFLICT(slug) DO UPDATE SET cat = excluded.cat, name = excluded.name, line = excluded.line, body = excluded.body, tags = excluded.tags, since = excluded.since, base = excluded.base, kw = excluded.kw, mall = excluded.mall, i18n = excluded.i18n, updated = excluded.updated WHERE rk_items.edited = 0`)
        .bind(it.s, it.c, it.n, it.l, JSON.stringify(it.d || []), JSON.stringify(it.t || []), it.since || '', it.b || 0, it.k || it.n, it.mall ? 1 : 0, JSON.stringify(it.i || {}), now));
    }
    RANKINGS.forEach((r, idx) => {
      const i18n = { en: r.en, zh: r.zh, ja: r.ja };
      stmts.push(env.DB.prepare(`INSERT INTO rk_rankings (slug, cat, title, intro, kind, w, items, faq, fam, mall, i18n, sort, created, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?13)
        ON CONFLICT(slug) DO UPDATE SET cat = excluded.cat, title = excluded.title, intro = excluded.intro, kind = excluded.kind, w = excluded.w, items = excluded.items, faq = excluded.faq, fam = excluded.fam, mall = excluded.mall, i18n = excluded.i18n, sort = excluded.sort, updated = excluded.updated WHERE rk_rankings.edited = 0`)
        .bind(r.slug, r.cat, r.title, r.intro || '', r.kind || 'mix', JSON.stringify(r.w || [40, 40, 20]), JSON.stringify(r.items), JSON.stringify(r.faq || []), JSON.stringify(r.fam || []), r.mall ? 1 : 0, JSON.stringify(i18n), idx + 1, now));
    });
    for (let i = 0; i < stmts.length; i += 40) await env.DB.batch(stmts.slice(i, i + 40));
    await setSetting(env, 'seed', SEED_HASH);
    clearCache();
  }
  seeded = true;
  return true;
}

// ── 불러오기(60초 캐시)
let cache = null;
let cacheAt = 0;
export function clearCache() {
  cache = null;
  roundCache.clear();
}
const itemRow = (r) => ({ slug: r.slug, cat: r.cat, name: r.name, line: r.line, body: J(r.body, []), tags: J(r.tags, []), since: r.since, base: r.base, kw: r.kw, mall: !!r.mall, i18n: J(r.i18n, {}), src: r.src, firstBy: r.first_by, status: r.status, updated: r.updated });
const rankRow = (r) => ({ slug: r.slug, cat: r.cat, title: r.title, intro: r.intro, kind: r.kind, w: J(r.w, [40, 40, 20]), items: J(r.items, []), faq: J(r.faq, []), fam: J(r.fam, []), mall: !!r.mall, i18n: J(r.i18n, {}), sort: r.sort, status: r.status, updated: r.updated });

// DB가 없을 때(로컬 미리보기)도 시드로 화면이 나오게
function fromSeed() {
  const items = new Map(ITEMS.map((it) => [it.s, { slug: it.s, cat: it.c, name: it.n, line: it.l, body: it.d || [], tags: it.t || [], since: it.since || '', base: it.b || 0, kw: it.k || it.n, mall: !!it.mall, i18n: it.i || {}, src: '', firstBy: 0, status: 'live', updated: 0 }]));
  const rankings = RANKINGS.map((r, i) => ({ slug: r.slug, cat: r.cat, title: r.title, intro: r.intro || '', kind: r.kind || 'mix', w: r.w || [40, 40, 20], items: r.items, faq: r.faq || [], fam: r.fam || [], mall: !!r.mall, i18n: { en: r.en, zh: r.zh, ja: r.ja }, sort: i + 1, status: 'live', updated: 0 }));
  return { items, rankings };
}
export async function data(env) {
  if (cache && Date.now() - cacheAt < 60000) return cache;
  if (!env.DB) {
    cache = fromSeed();
    cacheAt = Date.now();
    return cache;
  }
  await ensure(env);
  const [it, rk] = await Promise.all([all(env, 'SELECT * FROM rk_items'), all(env, 'SELECT * FROM rk_rankings ORDER BY sort, created')]);
  cache = { items: new Map(it.map((r) => [r.slug, itemRow(r)])), rankings: rk.map(rankRow) };
  cacheAt = Date.now();
  return cache;
}
export async function liveRankings(env) {
  const d = await data(env);
  return d.rankings.filter((r) => r.status === 'live');
}
export async function rankingBySlug(env, slug) {
  const d = await data(env);
  return d.rankings.find((r) => r.slug === slug) || null;
}
export async function rankingsOfItem(env, slug) {
  const d = await data(env);
  return d.rankings.filter((r) => r.status === 'live' && r.items.includes(slug));
}

// ── 판(edition)
export function editionNow(t = Date.now()) {
  const h = kstHour(t);
  if (h >= 23) return { edition: 'night', day: kstDay(t) };
  if (h < 7) return { edition: 'night', day: kstDay(t - DAY) };
  if (h >= 18) return { edition: 'pm', day: kstDay(t) };
  return { edition: 'am', day: kstDay(t) };
}
const roundCache = new Map();
export async function latestRound(env, slug) {
  const hit = roundCache.get(slug);
  if (hit && Date.now() - hit.t < 60000) return hit.v;
  let v = null;
  if (env.DB) {
    const r = await one(env, 'SELECT edition, day, at, data FROM rk_rounds WHERE rank = ?1 ORDER BY at DESC LIMIT 1', slug);
    if (r) v = { edition: r.edition, day: r.day, at: r.at, ...J(r.data, {}) };
  }
  roundCache.set(slug, { t: Date.now(), v });
  return v;
}
export async function roundHistory(env, slug, limit = 21) {
  if (!env.DB) return [];
  const rows = await all(env, 'SELECT edition, day, at, data FROM rk_rounds WHERE rank = ?1 ORDER BY at DESC LIMIT ?2', slug, limit);
  return rows.map((r) => ({ edition: r.edition, day: r.day, at: r.at, ...J(r.data, {}) }));
}

// 표시용 순위: 저장된 판이 있으면 그 판, 없으면 시드 순서(편집부 기준값)로 바로 계산
export async function board(env, r) {
  const d = await data(env);
  let round = await latestRound(env, r.slug);
  if (!round) round = await compute(env, r, d, null, { save: false });
  const rows = round.rows
    .map((x) => ({ ...x, item: d.items.get(x.s) }))
    .filter((x) => x.item && x.item.status === 'live');
  return { ...round, rows };
}

function weeksSince(since, now) {
  if (!/^\d{4}-\d{2}$/.test(since || '')) return 0;
  const t = Date.parse(`${since}-01T00:00:00+09:00`);
  return Math.max(1, Math.floor((now - t) / (7 * DAY)) + 1);
}

// 한 순위의 요즘지수 계산
export async function compute(env, r, d, prev, { save = true, edition, day, now = Date.now() } = {}) {
  const st = env.DB ? await getSettings(env) : { vote_min: '20', react_min: '30' };
  const voteMin = Number(st.vote_min) || 0;
  const reactMin = Number(st.react_min) || 0;
  const from = kstDay(now - 6 * DAY);
  const list = r.items.filter((s) => d.items.get(s) && d.items.get(s).status === 'live');
  let votes = {};
  let react = {};
  let search = {};
  if (env.DB && list.length) {
    const vr = await all(env, 'SELECT item, SUM(w) AS v, COUNT(*) AS n FROM rk_votes WHERE rank = ?1 AND day >= ?2 AND held = 0 GROUP BY item', r.slug, from);
    votes = Object.fromEntries(vr.map((x) => [x.item, { v: x.v, n: x.n }]));
    const ph = list.map((_, i) => `?${i + 2}`).join(',');
    const rr = await all(env, `SELECT item, SUM(views) + SUM(saves) * 3 + SUM(notes) * 5 + SUM(shares) * 4 + SUM(cup) * 2 AS v FROM rk_react WHERE day >= ?1 AND item IN (${ph}) GROUP BY item`, from, ...list);
    react = Object.fromEntries(rr.map((x) => [x.item, x.v]));
    const sr = await all(env, `SELECT kw, v FROM rk_search WHERE day >= ?1 AND kw LIKE ?2 ORDER BY day DESC`, kstDay(now - 3 * DAY), `${r.slug}|%`);
    for (const x of sr) {
      const s = x.kw.split('|')[1];
      if (!(s in search)) search[s] = x.v;
    }
  }
  const totalV = Object.values(votes).reduce((a, x) => a + x.v, 0);
  const totalN = Object.values(votes).reduce((a, x) => a + x.n, 0);
  const totalR = Object.values(react).reduce((a, x) => a + x, 0);
  const hasSearch = Object.keys(search).length > 0;
  const [ws, wv, wr] = r.w;
  const useS = ws > 0;
  const useV = wv > 0 && totalN >= voteMin && totalN > 0;
  const useR = wr > 0 && totalR >= reactMin && totalR > 0;
  const maxV = Math.max(1, ...Object.values(votes).map((x) => x.v));
  const maxR = Math.max(1, ...Object.values(react));
  const sVals = list.map((s) => (hasSearch && s in search ? search[s] : d.items.get(s).base || 0));
  const maxS = Math.max(1, ...sVals);
  const wSum = (useS ? ws : 0) + (useV ? wv : 0) + (useR ? wr : 0);
  const prevMap = prev ? Object.fromEntries((prev.rows || []).map((x) => [x.s, x])) : null;
  let rows = list.map((s, i) => {
    const it = d.items.get(s);
    const sn = hasSearch && s in search ? (search[s] / maxS) * 100 : sVals[i];
    const vn = votes[s] ? (votes[s].v / maxV) * 100 : 0;
    const rn = react[s] ? (react[s] / maxR) * 100 : 0;
    const score = wSum ? ((useS ? ws * sn : 0) + (useV ? wv * vn : 0) + (useR ? wr * rn : 0)) / wSum : null;
    return { s, sc: score == null ? null : Math.round(score * 10) / 10, v: votes[s] ? votes[s].n : 0, sn: Math.round(sn), vn: Math.round(vn), rn: Math.round(rn), est: !(hasSearch && s in search), base: it.base, i };
  });
  if (wSum) rows.sort((a, b) => b.sc - a.sc || b.base - a.base || a.i - b.i);
  rows = rows.map((x, idx) => {
    const p = prevMap && prevMap[x.s];
    const rk = idx + 1;
    let stt = '';
    let diff = 0;
    if (prevMap) {
      if (!p) stt = 'new';
      else {
        diff = p.r - rk;
        stt = diff >= 3 ? 'hot' : diff > 0 ? 'up' : diff < 0 ? 'down' : 'same';
      }
    }
    const it = d.items.get(x.s);
    return { s: x.s, r: rk, sc: x.sc, v: x.v, sn: x.sn, vn: x.vn, rn: x.rn, est: x.est, st: stt, d: diff, wk: weeksSince(it.since, now) };
  });
  const out = {
    edition: edition || 'first',
    day: day || kstDay(now),
    at: now,
    rows,
    meta: { votes: totalN, react: totalR, used: { s: useS, v: useV, r: useR }, search: hasSearch ? 'datalab' : 'editor', voteMin, reactMin, kind: r.kind, w: r.w },
  };
  if (save && env.DB) {
    await run(env, 'INSERT INTO rk_rounds (rank, edition, day, at, data) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(rank, day, edition) DO UPDATE SET at = excluded.at, data = excluded.data', r.slug, out.edition, out.day, now, JSON.stringify({ rows, meta: out.meta }));
    roundCache.delete(r.slug);
    // 내가 처음 제보한 항목이 10위 안에 들면 선구안 점수
    for (const x of rows.slice(0, 10)) {
      const it = d.items.get(x.s);
      if (it && it.firstBy) await onTop10(env, it.firstBy, x.s).catch(() => {});
    }
  }
  return out;
}

// ── 네이버 데이터랩 검색어 트렌드(키가 있을 때만). 순위마다 첫 항목을 기준으로 묶음 사이 값을 맞춘다.
async function datalab(env, body) {
  const res = await fetch('https://openapi.naver.com/v1/datalab/search', {
    method: 'POST',
    headers: { 'X-Naver-Client-Id': env.NAVER_CLIENT_ID, 'X-Naver-Client-Secret': env.NAVER_CLIENT_SECRET, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`datalab ${res.status}`);
  return res.json();
}
export async function fetchSearch(env, r, d, now = Date.now()) {
  if (!env.NAVER_CLIENT_ID || !env.NAVER_CLIENT_SECRET) return 0;
  const list = r.items.map((s) => d.items.get(s)).filter((x) => x && x.status === 'live' && x.kw);
  if (list.length < 2) return 0;
  const anchor = list[0];
  const others = list.slice(1);
  const startDate = kstDay(now - 29 * DAY);
  const endDate = kstDay(now - DAY);
  const recent = kstDay(now - 7 * DAY);
  const avg = (res, slug) => {
    const g = (res.results || []).find((x) => x.title === slug);
    const pts = g ? g.data.filter((p) => p.period >= recent) : [];
    return pts.length ? pts.reduce((a, p) => a + p.ratio, 0) / pts.length : 0;
  };
  const vals = {};
  let base = null;
  for (let i = 0; i < others.length; i += 4) {
    const batch = [anchor, ...others.slice(i, i + 4)];
    const res = await datalab(env, { startDate, endDate, timeUnit: 'date', keywordGroups: batch.map((x) => ({ groupName: x.slug, keywords: [x.kw] })) });
    const a = avg(res, anchor.slug);
    if (base == null) base = a;
    const scale = a > 0 && base > 0 ? base / a : 1;
    vals[anchor.slug] = base;
    for (const x of batch.slice(1)) vals[x.slug] = avg(res, x.slug) * scale;
  }
  const max = Math.max(...Object.values(vals), 0);
  if (!max) return 0;
  const day = kstDay(now);
  const stmts = Object.entries(vals).map(([s, v]) => env.DB.prepare('INSERT INTO rk_search (kw, day, v) VALUES (?1, ?2, ?3) ON CONFLICT(kw, day) DO UPDATE SET v = excluded.v').bind(`${r.slug}|${s}`, day, Math.round((v / max) * 1000) / 10));
  await env.DB.batch(stmts);
  return stmts.length;
}

// ── 정기 갱신(cron). kind: am | pm | night | cleanup | manual
export async function runEdition(env, kind, now = Date.now()) {
  await ensure(env);
  clearCache();
  const d = await data(env);
  const live = d.rankings.filter((r) => r.status === 'live');
  const ed = kind === 'manual' ? editionNow(now) : { edition: kind, day: kind === 'night' && kstHour(now) < 7 ? kstDay(now - DAY) : kstDay(now) };
  let searched = 0;
  const notes = [];
  if (kind === 'am' || (kind === 'manual' && env.NAVER_CLIENT_ID)) {
    for (const r of live) {
      if (r.w[0] <= 0) continue;
      try {
        searched += await fetchSearch(env, r, d, now);
      } catch (e) {
        notes.push(`${r.slug} 검색 관심 실패: ${String(e.message || e).slice(0, 60)}`);
      }
    }
  }
  let done = 0;
  for (const r of live) {
    const prev = await latestRound(env, r.slug);
    await compute(env, r, d, prev && !(prev.day === ed.day && prev.edition === ed.edition) ? prev : prev, { edition: ed.edition, day: ed.day, now });
    done++;
  }
  // 월요일 아침판: 지난주 1위 맞히기 채점
  if ((kind === 'am' || kind === 'manual') && new Date(now + 9 * 3600 * 1000).getUTCDay() === 1) {
    const judged = await judgePredictions(env, kstDay(now));
    if (judged) notes.push(`예측 채점 ${judged}건`);
  }
  // 판이 바뀌면 검색엔진(IndexNow: 빙·네이버·얀덱스 등)에 바뀐 주소를 알린다 — 하루 한 번(아침판)
  if (kind === 'am' && SITE.indexNowKey && SITE.url) {
    try {
      const base = SITE.url.replace(/\/$/, '');
      const urls = [`${base}/`, `${base}/today`, `${base}/rank`, ...live.map((r) => `${base}/rank/${r.cat}/${r.slug}`)];
      const res = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify({ host: new URL(base).host, key: SITE.indexNowKey, keyLocation: `${base}/${SITE.indexNowKey}.txt`, urlList: urls }) });
      notes.push(`IndexNow ${res.status}`);
    } catch (e) {
      notes.push('IndexNow 실패');
    }
  }
  await run(env, 'INSERT INTO rk_jobs (at, kind, ok, note) VALUES (?1, ?2, 1, ?3)', now, kind, `${EDITIONS[ed.edition] || ed.edition} ${done}개 순위 갱신${searched ? ` · 검색 관심 ${searched}건` : env.NAVER_CLIENT_ID ? '' : ' · 검색 관심은 편집부 기준값'}${notes.length ? ` · ${notes.join(' / ')}` : ''}`);
  return { edition: ed.edition, day: ed.day, rankings: done, searched, notes };
}

// ── 투표
const vidOk = (v) => /^[a-z0-9]{12,40}$/.test(String(v || ''));
export function clientIp(request) {
  return request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || '0.0.0.0';
}
async function ipHash(request, day) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${clientIp(request)}|${day}|yozm`));
  return Array.from(new Uint8Array(buf).slice(0, 8)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function weekVotes(env, slug, now = Date.now()) {
  if (!env.DB) return {};
  const rows = await all(env, 'SELECT item, COUNT(*) AS n FROM rk_votes WHERE rank = ?1 AND day >= ?2 AND held = 0 GROUP BY item', slug, kstDay(now - 6 * DAY));
  return Object.fromEntries(rows.map((r) => [r.item, r.n]));
}
export async function myVote(env, slug, user, vid) {
  const voter = user ? `u${user.id}` : vidOk(vid) ? `g${vid}` : '';
  if (!voter || !env.DB) return null;
  const r = await one(env, 'SELECT item FROM rk_votes WHERE rank = ?1 AND day = ?2 AND voter = ?3', slug, kstDay(), voter);
  return r ? r.item : null;
}
export async function vote(env, request, user, b) {
  const r = await rankingBySlug(env, String(b.rank || ''));
  if (!r || r.status !== 'live') return { err: '순위를 찾지 못했어요.' };
  const item = String(b.item || '');
  if (!r.items.includes(item)) return { err: '이 순위에 없는 항목이에요.' };
  if (!user && !vidOk(b.vid)) return { err: '브라우저 확인 값이 없어요. 새로고침 후 다시 눌러 주세요.' };
  const day = kstDay();
  const voter = user ? `u${user.id}` : `g${b.vid}`;
  const ip = await ipHash(request, day);
  if (!(await rateOk(env, `vote:${ip}`, 120, 3600000))) return { err: '잠시 뒤에 다시 투표해 주세요.', status: 429 };
  let held = 0;
  if (!user) {
    const same = await one(env, 'SELECT COUNT(*) AS c FROM rk_votes WHERE rank = ?1 AND day = ?2 AND ip = ?3 AND uid = 0', r.slug, day, ip);
    if (same && same.c >= 5) held = 1; // 같은 곳에서 여러 번 → 검토 전까지 집계 보류
  }
  const res = await run(env, 'INSERT OR IGNORE INTO rk_votes (rank, item, day, voter, uid, w, ip, held, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)', r.slug, item, day, voter, user ? user.id : 0, user ? 2 : 1, ip, held, Date.now());
  if (!res.meta.changes) {
    const mine = await one(env, 'SELECT item FROM rk_votes WHERE rank = ?1 AND day = ?2 AND voter = ?3', r.slug, day, voter);
    return { already: true, my: mine ? mine.item : item, counts: await weekVotes(env, r.slug) };
  }
  await event(env, 'vote');
  const reward = user ? await onVote(env, user, r.slug, r.cat) : null;
  return { ok: true, my: item, counts: await weekVotes(env, r.slug), reward, held: !!held };
}

// ── 반응(조회·공유·월드컵 우승) — 같은 브라우저는 항목마다 하루 한 번
export async function react(env, b) {
  const k = { view: 'views', share: 'shares', cup: 'cup' }[b.k];
  const item = String(b.item || '');
  if (!k || !vidOk(b.vid) || !/^[a-z0-9-]{2,60}$/.test(item)) return { ok: false };
  const d = await data(env);
  if (!d.items.has(item)) return { ok: false };
  if (!(await rateOk(env, `rx:${b.k}:${b.vid}:${item}`, 1, 20 * 3600000))) return { ok: true, dup: true };
  await run(env, `INSERT INTO rk_react (item, day, ${k}) VALUES (?1, ?2, 1) ON CONFLICT(item, day) DO UPDATE SET ${k} = ${k} + 1`, item, kstDay());
  if (b.k === 'share') await event(env, 'share');
  return { ok: true };
}
export async function save(env, user, b) {
  if (!user) return { err: '로그인하면 저장한 항목을 어느 기기에서나 볼 수 있어요.', status: 401 };
  const item = String(b.item || '');
  const d = await data(env);
  if (!d.items.has(item)) return { err: '항목을 찾지 못했어요.' };
  if (b.on === false) {
    await run(env, 'DELETE FROM rk_saves WHERE uid = ?1 AND item = ?2', user.id, item);
    return { on: false };
  }
  const r = await run(env, 'INSERT OR IGNORE INTO rk_saves (uid, item, created) VALUES (?1, ?2, ?3)', user.id, item, Date.now());
  if (r.meta.changes) await run(env, 'INSERT INTO rk_react (item, day, saves) VALUES (?1, ?2, 1) ON CONFLICT(item, day) DO UPDATE SET saves = saves + 1', item, kstDay());
  return { on: true };
}

// ── 한줄평
const tidy = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
async function badText(env, t) {
  const st = await getSettings(env);
  const extra = st.words.split(',').map((w) => normalize(w)).filter(Boolean);
  if (isBad(t) || extra.some((w) => normalize(t).includes(w))) return '쓸 수 없는 표현이 들어 있어요. 표현을 조금 바꿔 주세요.';
  if (looksPersonal(t)) return '전화번호나 이메일 같은 연락처는 올릴 수 없어요.';
  return '';
}
export async function notes(env, item, user) {
  const rows = await all(env, `SELECT n.id, n.body, n.created, n.likes, n.uid, u.nick, u.av, u.points FROM rk_notes n LEFT JOIN users u ON u.id = n.uid WHERE n.item = ?1 AND n.status = 'ok' ORDER BY n.likes DESC, n.created DESC LIMIT 30`, item);
  let liked = new Set();
  if (user && rows.length) {
    const l = await all(env, `SELECT note_id FROM rk_note_likes WHERE uid = ?1 AND note_id IN (${rows.map((r) => r.id).join(',')})`, user.id);
    liked = new Set(l.map((x) => x.note_id));
  }
  return rows.map((r) => ({ id: r.id, body: r.body, t: r.created, likes: r.likes, mine: !!user && r.uid === user.id, liked: liked.has(r.id), nick: r.nick || '탈퇴한 회원', av: r.av || 0, lv: levelOf(r.points || 0).lv }));
}
export async function addNote(env, user, b) {
  if (!user) return { err: '로그인하고 한줄평을 남겨 주세요.', status: 401 };
  if (user.status === 'banned') return { err: '글쓰기가 제한된 계정이에요.', status: 403 };
  const item = String(b.item || '');
  const d = await data(env);
  if (!d.items.has(item)) return { err: '항목을 찾지 못했어요.' };
  const body = tidy(b.body, 80);
  if (Array.from(body).length < 2) return { err: '두 글자 이상 적어 주세요.' };
  const bad = await badText(env, body);
  if (bad) return { err: bad };
  const last = await one(env, 'SELECT created FROM rk_notes WHERE uid = ?1 ORDER BY id DESC LIMIT 1', user.id);
  if (last && Date.now() - last.created < 15000) return { err: '한줄평은 15초에 하나씩 남길 수 있어요.', status: 429 };
  const same = await one(env, `SELECT COUNT(*) AS c FROM rk_notes WHERE uid = ?1 AND item = ?2 AND status = 'ok' AND created > ?3`, user.id, item, Date.now() - DAY);
  if (same && same.c >= 2) return { err: '같은 항목에는 하루 두 번까지 남길 수 있어요.', status: 429 };
  const r = await run(env, 'INSERT INTO rk_notes (item, uid, body, created) VALUES (?1, ?2, ?3, ?4)', item, user.id, body, Date.now());
  await run(env, 'INSERT INTO rk_react (item, day, notes) VALUES (?1, ?2, 1) ON CONFLICT(item, day) DO UPDATE SET notes = notes + 1', item, kstDay());
  await event(env, 'note');
  const reward = await onNote(env, user, r.meta.last_row_id);
  return { ok: true, id: r.meta.last_row_id, reward };
}
export async function noteAction(env, user, id, act) {
  if (!user) return { err: '로그인하고 이용해 주세요.', status: 401 };
  const n = await one(env, 'SELECT id, uid, status FROM rk_notes WHERE id = ?1', id);
  if (!n || n.status !== 'ok') return { err: '한줄평을 찾지 못했어요.', status: 404 };
  if (act === 'like') {
    if (n.uid === user.id) return { err: '내 한줄평에는 공감할 수 없어요.' };
    const r = await run(env, 'INSERT OR IGNORE INTO rk_note_likes (note_id, uid) VALUES (?1, ?2)', id, user.id);
    if (!r.meta.changes) {
      await run(env, 'DELETE FROM rk_note_likes WHERE note_id = ?1 AND uid = ?2', id, user.id);
      await run(env, 'UPDATE rk_notes SET likes = MAX(0, likes - 1) WHERE id = ?1', id);
      return { liked: false };
    }
    await run(env, 'UPDATE rk_notes SET likes = likes + 1 WHERE id = ?1', id);
    const reward = await onLike(env, user, `n${id}`, n.uid);
    return { liked: true, reward };
  }
  if (act === 'delete') {
    if (n.uid !== user.id && user.role !== 'admin' && user.role !== 'mod') return { err: '내 한줄평만 지울 수 있어요.', status: 403 };
    await run(env, `UPDATE rk_notes SET status = 'deleted' WHERE id = ?1`, id);
    return { ok: true };
  }
  if (act === 'report') {
    if (!(await rateOk(env, `nrep:${id}:${user.id}`, 1, 365 * DAY))) return { ok: true, dup: true };
    await run(env, `UPDATE rk_notes SET reports = reports + 1, status = CASE WHEN reports + 1 >= 5 THEN 'hidden' ELSE status END WHERE id = ?1`, id);
    return { ok: true };
  }
  return { err: '알 수 없는 요청이에요.' };
}

// ── 다음 주 1위 맞히기(종합 순위만). 이번 주 일요일 밤까지 바꿀 수 있고, 월요일 아침판 1위와 비교한다.
export function nextMonday(t = Date.now()) {
  const k = new Date(t + 9 * 3600 * 1000);
  const dow = (k.getUTCDay() + 6) % 7; // 월=0
  return kstDay(t + (7 - dow) * DAY);
}
export async function predictState(env, user) {
  const week = nextMonday();
  const live = (await liveRankings(env)).filter((r) => r.kind === 'mix');
  const mine = user && env.DB ? await all(env, 'SELECT rank, item FROM rk_preds WHERE week = ?1 AND uid = ?2', week, user.id) : [];
  const counts = env.DB ? await all(env, 'SELECT rank, item, COUNT(*) AS n FROM rk_preds WHERE week = ?1 GROUP BY rank, item', week) : [];
  const last = env.DB ? await all(env, `SELECT rank, item, hit FROM rk_preds WHERE uid = ?1 AND hit >= 0 ORDER BY created DESC LIMIT 12`, user ? user.id : -1) : [];
  return { week, rankings: live.map((r) => r.slug), mine: Object.fromEntries(mine.map((m) => [m.rank, m.item])), counts, last };
}
export async function predict(env, user, b) {
  if (!user) return { err: '로그인하고 참여해 주세요.', status: 401 };
  const r = await rankingBySlug(env, String(b.rank || ''));
  if (!r || r.kind !== 'mix' || r.status !== 'live') return { err: '예측할 수 있는 순위가 아니에요.' };
  const item = String(b.item || '');
  if (!r.items.includes(item)) return { err: '이 순위에 없는 항목이에요.' };
  const week = nextMonday();
  const had = await one(env, 'SELECT item FROM rk_preds WHERE week = ?1 AND rank = ?2 AND uid = ?3', week, r.slug, user.id);
  await run(env, 'INSERT INTO rk_preds (week, rank, uid, item, created) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(week, rank, uid) DO UPDATE SET item = excluded.item, created = excluded.created', week, r.slug, user.id, item, Date.now());
  const reward = had ? null : await onPredict(env, user, `${week}:${r.slug}`);
  return { ok: true, week, item, reward };
}
async function judgePredictions(env, week) {
  const rows = await all(env, 'SELECT DISTINCT rank FROM rk_preds WHERE week = ?1 AND hit = -1', week);
  let n = 0;
  for (const { rank } of rows) {
    const round = await latestRound(env, rank);
    const top = round && round.rows && round.rows[0] ? round.rows[0].s : null;
    if (!top) continue;
    const hits = await all(env, 'SELECT uid FROM rk_preds WHERE week = ?1 AND rank = ?2 AND item = ?3 AND hit = -1', week, rank, top);
    await run(env, 'UPDATE rk_preds SET hit = CASE WHEN item = ?3 THEN 1 ELSE 0 END WHERE week = ?1 AND rank = ?2 AND hit = -1', week, rank, top);
    for (const h of hits) await onPredictHit(env, h.uid, `${week}:${rank}`);
    n += hits.length;
  }
  return n;
}

// ── 오늘의 양자택일(가입 없이도 참여, 회원은 점수)
export function pollOf(day = kstDay()) {
  const n = Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY);
  const [a, b] = POLLS[(n * 5 + 1) % POLLS.length];
  return { day, a, b };
}
export async function pollState(env, user, vid) {
  const q = pollOf();
  if (!env.DB) return { ...q, counts: [0, 0], my: null };
  const rows = await all(env, 'SELECT pick, COUNT(*) AS c FROM poll_votes WHERE day = ?1 GROUP BY pick', q.day);
  const counts = [0, 0];
  rows.forEach((r) => (counts[r.pick ? 1 : 0] = r.c));
  const voter = user ? `u${user.id}` : vidOk(vid) ? `g${vid}` : '';
  const m = voter ? await one(env, 'SELECT pick FROM poll_votes WHERE day = ?1 AND voter = ?2', q.day, voter) : null;
  return { ...q, counts, my: m ? m.pick : null };
}
export async function pollVote(env, user, b) {
  const q = pollOf();
  if (!user && !vidOk(b.vid)) return { err: '새로고침 후 다시 골라 주세요.' };
  const voter = user ? `u${user.id}` : `g${b.vid}`;
  const r = await run(env, 'INSERT OR IGNORE INTO poll_votes (day, voter, uid, pick) VALUES (?1, ?2, ?3, ?4)', q.day, voter, user ? user.id : 0, b.pick === 1 || b.pick === '1' ? 1 : 0);
  let reward = null;
  if (r.meta.changes) {
    await event(env, 'poll');
    if (user) reward = await onPoll(env, user);
  }
  return { ...(await pollState(env, user, b.vid)), reward };
}

// ── 이벤트 횟수(KPI): 투표·한줄평·공유·제보·클릭 등 날짜별 합계
export async function event(env, k, n = 1) {
  if (!env.DB || !/^[a-z0-9:_\-]{2,48}$/.test(k)) return;
  await run(env, 'INSERT INTO events (day, k, n) VALUES (?1, ?2, ?3) ON CONFLICT(day, k) DO UPDATE SET n = n + ?3', kstDay(), k, n);
}

// ── 패밀리 서비스(설정에서 덮어쓰기 가능)
export async function family(env) {
  let over = {};
  if (env.DB) {
    const st = await getSettings(env);
    over = J(st.family, {}) || {};
  }
  return FAMILY.map((f) => ({ ...f, ...(over[f.id] || {}) })).filter((f) => f.url && !f.off);
}

// 사이트 안 검색(항목·순위 이름, 태그)
export async function search(env, q) {
  const s = normalize(String(q || '')).slice(0, 30);
  if (!s) return { items: [], rankings: [] };
  const d = await data(env);
  const items = [...d.items.values()].filter((it) => it.status === 'live' && normalize(`${it.name} ${it.line} ${it.tags.join(' ')}`).includes(s)).slice(0, 30).map((it) => ({ slug: it.slug, name: it.name, line: it.line, cat: it.cat }));
  const rankings = d.rankings.filter((r) => r.status === 'live' && normalize(`${r.title} ${r.intro}`).includes(s)).map((r) => ({ slug: r.slug, title: r.title, cat: r.cat }));
  return { items, rankings };
}
export const SITE_URL = SITE.url;
