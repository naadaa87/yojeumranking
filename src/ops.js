// 요즘랭킹 운영 기능 — 제보·문의, 검토 대기함, 에디터 봇, 랭킹몰, 광고, 패밀리 클릭, 방문 기록(KPI), 봇 방문, IndexNow
import { SITE } from '../site.config.mjs';
import { one, all, run, kstDay, kstHour, getSettings, rateOk, adminLog, DAY } from './members/db.js';
import { mailReady } from './members/auth.js';
import { isBad, looksPersonal } from './lib/filter.js';
import { data, clearCache, event, clientIp, liveRankings, latestRound, runEdition, family, catById, EDITIONS } from './rank.js';
import { onSubmit, onAdopt, onReportOk } from './members/points.js';

const J = (s, d) => {
  try {
    return s ? JSON.parse(s) : d;
  } catch {
    return d;
  }
};
const tidy = (s, max) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u2028-\u202e\ufeff]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const one1 = (s, max) => tidy(s, max).replace(/\n/g, ' ');
const emailOk = (e) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(String(e || '').trim());
const urlOk = (u) => {
  if (!u) return '';
  try {
    const x = new URL(String(u).trim());
    return /^https?:$/.test(x.protocol) ? x.toString().slice(0, 400) : '';
  } catch {
    return '';
  }
};
const rnd = (n) => {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(b, (x) => a[x % a.length]).join('');
};
const token = () => Array.from(crypto.getRandomValues(new Uint8Array(20)), (x) => x.toString(16).padStart(2, '0')).join('');

// ── 제보·문의
export const SUB_KINDS = {
  trend: { name: '유행 제보', pub: true },
  new: { name: '신상 제보', pub: true },
  fix: { name: '정정·이의 제기', pub: false },
  ad: { name: '광고·협찬 문의', pub: false },
};
export const SUB_STATUS = { wait_mail: '이메일 확인 전', open: '접수', review: '검토 중', adopted: '후보 채택', rejected: '반려', done: '답변 완료' };

async function sendMail(env, to, subject, html) {
  if (!mailReady(env)) return false;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, html }),
  }).catch(() => null);
  return !!(res && res.ok);
}
async function turnstileOk(env, request, tk) {
  if (!env.TURNSTILE_SECRET) return true;
  const fd = new FormData();
  fd.append('secret', env.TURNSTILE_SECRET);
  fd.append('response', String(tk || ''));
  fd.append('remoteip', clientIp(request));
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: fd }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : {};
  return !!j.success;
}

export async function submit(env, request, user, b, { via = 'web' } = {}) {
  const st = await getSettings(env);
  if (st.submit !== 'on') return { err: '지금은 제보 접수를 잠시 닫아 두었어요.', status: 503 };
  const kind = SUB_KINDS[b.kind] ? b.kind : '';
  if (!kind) return { err: '제보 종류를 골라 주세요. (trend · new · fix · ad)' };
  const ip = clientIp(request);
  if (!(await rateOk(env, `sub:${ip}`, via === 'api' ? 20 : 10, DAY))) return { err: '오늘 보낼 수 있는 제보 수를 넘었어요. 내일 다시 보내 주세요.', status: 429 };
  if (via === 'web' && !(await turnstileOk(env, request, b.ts))) return { err: '자동 입력 방지 확인을 다시 해 주세요.' };
  const title = one1(b.title, 80);
  const body = tidy(b.body, 1500);
  const email = String(b.email || '').trim().toLowerCase().slice(0, 200);
  const url = urlOk(b.url);
  const cat = catById[b.cat || b.category] ? b.cat || b.category : '';
  const name = one1(b.name, 40);
  const company = one1(b.company, 60);
  const agent = via === 'api' ? one1(b.agent || request.headers.get('user-agent'), 80) : '';
  if (Array.from(title).length < 2) return { err: '제목(이름)을 2자 이상 적어 주세요.' };
  if (Array.from(body).length < 10) return { err: '설명을 10자 이상 적어 주세요. 무엇인지, 왜 뜨는지, 어디서 볼 수 있는지 적어 주시면 검토가 빨라요.' };
  if ((kind === 'trend' || kind === 'new') && !cat) return { err: '분야를 골라 주세요.' };
  if (kind === 'ad' && (!name || !company)) return { err: '담당자 이름과 회사(브랜드) 이름을 적어 주세요.' };
  if (!user && !emailOk(email)) return { err: '결과를 알려 드릴 이메일 주소를 적어 주세요.' };
  if (email && !emailOk(email)) return { err: '이메일 주소를 다시 확인해 주세요.' };
  if (isBad(`${title} ${body}`)) return { err: '쓸 수 없는 표현이 들어 있어요.' };
  if (kind !== 'ad' && looksPersonal(`${title} ${body}`)) return { err: '설명에는 전화번호·이메일 같은 연락처를 넣지 말아 주세요. 연락은 이메일 칸으로 드려요.' };
  if (b.agree !== true && b.agree !== 'on' && b.agree !== 1) return { err: '개인정보 수집·이용(이메일, 결과 안내 목적, 1년 보관)에 동의해 주세요.' };
  const now = Date.now();
  const code = `YZ${kstDay(now).slice(5).replace('-', '')}-${rnd(4)}`;
  const tk = token();
  const needMail = !user && mailReady(env);
  const status = needMail ? 'wait_mail' : 'open';
  // 이메일 확인이 된(또는 회원이 낸) 유행·신상 제보만 공개 제보함에 올린다. 메일 설정 전에는 운영자가 공개를 정한다.
  const pub = SUB_KINDS[kind].pub && !!user ? 1 : 0;
  const r = await run(env, `INSERT INTO submissions (code, kind, title, body, url, cat, owner, name, email, company, via, agent, uid, ip, token, public, status, created, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?18)`,
    code, kind, title, body, url, cat, b.owner === true || b.owner === 'on' || b.is_owner === true ? 1 : 0, name, email, company, via, agent, user ? user.id : 0, ip.slice(0, 60), tk, pub, status, now);
  await event(env, kind === 'ad' ? 'inquiry' : 'submit');
  if (via === 'api') await event(env, 'submit_api');
  const origin = SITE.url ? SITE.url.replace(/\/$/, '') : new URL(request.url).origin;
  let mailed = false;
  if (needMail) {
    const link = `${origin}/submit/verify?t=${tk}`;
    mailed = await sendMail(env, email, `[요즘랭킹] ${SUB_KINDS[kind].name} 접수 확인 (${code})`, `<p>요즘랭킹에 보내 주신 ${SUB_KINDS[kind].name} “${title.replace(/</g, '&lt;')}”을(를) 받았어요.</p><p>아래 링크를 눌러 이메일을 확인해 주셔야 검토가 시작돼요. 링크는 7일 동안 쓸 수 있어요.</p><p><a href="${link}">${link}</a></p><p>접수번호 ${code}로 진행 상황을 확인할 수 있어요: ${origin}/submit#check</p><p>요청한 적이 없다면 이 메일은 무시해 주세요.</p>`);
  }
  let reward = null;
  if (user && kind !== 'ad') reward = await onSubmit(env, user.id, code);
  return { ok: true, id: r.meta.last_row_id, code, status, mailed, needMail, reward };
}
export async function verifySubmission(env, t) {
  if (!/^[a-f0-9]{40}$/.test(String(t || ''))) return { err: '링크가 올바르지 않아요.' };
  const s = await one(env, `SELECT id, code, kind, uid, status FROM submissions WHERE token = ?1`, t);
  if (!s) return { err: '링크가 만료됐거나 이미 확인됐어요.' };
  if (s.status === 'wait_mail') {
    await run(env, `UPDATE submissions SET status = 'open', public = ?2, token = '', updated = ?3 WHERE id = ?1`, s.id, SUB_KINDS[s.kind].pub ? 1 : 0, Date.now());
    await event(env, 'submit_ok');
  }
  return { ok: true, code: s.code, kind: SUB_KINDS[s.kind].name };
}
export async function checkSubmission(env, code, email, user) {
  const s = await one(env, 'SELECT code, kind, title, status, memo, created, updated, email, uid FROM submissions WHERE code = ?1', String(code || '').toUpperCase().slice(0, 20));
  if (!s) return { err: '접수번호를 찾지 못했어요.' };
  const okOwner = (user && s.uid === user.id) || (email && s.email && String(email).trim().toLowerCase() === s.email);
  if (!okOwner) return { err: '접수할 때 적은 이메일 주소를 함께 넣어 주세요.' };
  return { code: s.code, kind: SUB_KINDS[s.kind].name, title: s.title, status: SUB_STATUS[s.status] || s.status, memo: s.memo, created: s.created, updated: s.updated };
}
// 공개 신상 제보함: 광고(상단 고정)는 '광고'로 따로 표시
export async function publicSubmissions(env, q) {
  const cat = catById[q.get('cat')] ? q.get('cat') : '';
  const page = Math.max(1, Math.min(50, Number(q.get('page')) || 1));
  const now = Date.now();
  const where = [`public = 1`, `status IN ('open','review','adopted','done')`];
  const args = [];
  if (cat) where.push(`cat = ?${args.push(cat)}`);
  const rows = await all(env, `SELECT id, code, kind, title, body, url, cat, owner, via, status, pinned_until, created FROM submissions WHERE ${where.join(' AND ')} ORDER BY CASE WHEN pinned_until > ${now} THEN 0 ELSE 1 END, created DESC LIMIT 21 OFFSET ${(page - 1) * 20}`, ...args);
  return {
    rows: rows.slice(0, 20).map((r) => ({ id: r.id, kind: SUB_KINDS[r.kind].name, title: r.title, body: r.body.slice(0, 300), url: r.url, cat: r.cat, owner: !!r.owner, ai: r.via === 'api', adopted: r.status === 'adopted', ad: r.pinned_until > now, t: r.created })),
    more: rows.length > 20,
    page,
  };
}

// ── 검토 대기함 (에디터 봇·제보 채택 → 운영자 승인 → 반영)
const Q_KINDS = { item_new: '새 후보 항목', item_edit: '항목 설명 고치기', rank_add: '순위에 항목 넣기', rank_remove: '순위에서 항목 빼기', note: '편집부 한 줄', check: '점검 메모' };
export async function queueAdd(env, kind, payload, by, note = '') {
  if (!Q_KINDS[kind]) return { err: `kind 는 ${Object.keys(Q_KINDS).join(', ')} 중 하나여야 해요.` };
  const p = JSON.stringify(payload || {});
  if (p.length > 12000) return { err: '내용이 너무 길어요.' };
  const ref = String((payload && (payload.slug || payload.item || payload.rank)) || '').slice(0, 80);
  const r = await run(env, 'INSERT INTO review_queue (kind, ref, payload, by, note, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6)', kind, ref, p, String(by).slice(0, 60), tidy(note, 500), Date.now());
  return { ok: true, id: r.meta.last_row_id };
}
const slugOk = (s) => /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(String(s || ''));
function cleanItem(p) {
  const body = Array.isArray(p.body) ? p.body.map((x) => tidy(x, 600)).filter(Boolean).slice(0, 8) : tidy(p.body, 2000).split(/\n{2,}/).filter(Boolean).slice(0, 8);
  const i18n = {};
  for (const l of ['en', 'zh', 'ja']) if (p.i18n && Array.isArray(p.i18n[l]) && p.i18n[l][0]) i18n[l] = [one1(p.i18n[l][0], 80), one1(p.i18n[l][1], 160)];
  return {
    name: one1(p.name, 60),
    cat: catById[p.cat] ? p.cat : '',
    line: one1(p.line, 120),
    body,
    tags: (Array.isArray(p.tags) ? p.tags : String(p.tags || '').split(',')).map((t) => one1(t, 16)).filter(Boolean).slice(0, 8),
    since: /^\d{4}-\d{2}$/.test(p.since || '') ? p.since : '',
    base: Math.max(0, Math.min(100, Math.round(Number(p.base) || 0))),
    kw: one1(p.kw || p.name, 40),
    mall: p.mall ? 1 : 0,
    src: tidy(p.src, 600),
    i18n,
  };
}
export async function upsertItem(env, slug, p, firstBy = 0) {
  if (!slugOk(slug)) return { err: '주소 이름(slug)은 영문 소문자·숫자·하이픈 3~60자로 적어 주세요.' };
  const it = cleanItem(p);
  if (!it.name || !it.cat || !it.line) return { err: '이름, 분야, 한 줄 설명은 꼭 필요해요.' };
  const now = Date.now();
  await run(env, `INSERT INTO rk_items (slug, cat, name, line, body, tags, since, base, kw, mall, i18n, src, first_by, edited, created, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, 1, ?14, ?14)
    ON CONFLICT(slug) DO UPDATE SET cat = excluded.cat, name = excluded.name, line = excluded.line, body = excluded.body, tags = excluded.tags, since = excluded.since, base = excluded.base, kw = excluded.kw, mall = excluded.mall, i18n = excluded.i18n, src = excluded.src, first_by = CASE WHEN rk_items.first_by > 0 THEN rk_items.first_by ELSE excluded.first_by END, edited = 1, updated = excluded.updated`,
    slug, it.cat, it.name, it.line, JSON.stringify(it.body), JSON.stringify(it.tags), it.since, it.base, it.kw, it.mall, JSON.stringify(it.i18n), it.src, firstBy || 0, now);
  clearCache();
  return { ok: true, slug };
}
async function rankItems(env, rank, fn) {
  const r = await one(env, 'SELECT items FROM rk_rankings WHERE slug = ?1', rank);
  if (!r) return { err: '순위를 찾지 못했어요.' };
  const items = fn(J(r.items, []));
  if (items.length > 30) return { err: '한 순위에는 30개까지 넣을 수 있어요.' };
  await run(env, 'UPDATE rk_rankings SET items = ?2, edited = 1, updated = ?3 WHERE slug = ?1', rank, JSON.stringify(items), Date.now());
  clearCache();
  return { ok: true };
}
async function applyQueue(env, q, p, actor) {
  if (q.kind === 'item_new') {
    let firstBy = 0;
    let sub = null;
    if (p.from) {
      sub = await one(env, 'SELECT id, uid FROM submissions WHERE code = ?1', p.from);
      if (sub) firstBy = sub.uid || 0;
    }
    const r = await upsertItem(env, p.slug, p, firstBy);
    if (r.err) return r;
    for (const rk of Array.isArray(p.rankings) ? p.rankings : []) {
      const x = await rankItems(env, rk, (items) => (items.includes(p.slug) ? items : [...items, p.slug]));
      if (x.err) return x;
    }
    if (sub) {
      await run(env, `UPDATE submissions SET status = 'adopted', memo = ?2, updated = ?3 WHERE id = ?1`, sub.id, `후보로 채택됐어요: ${p.name}`, Date.now());
      await event(env, 'adopt');
      if (sub.uid) await onAdopt(env, sub.uid, p.from);
    }
    return { ok: true };
  }
  if (q.kind === 'item_edit') {
    const cur = await one(env, 'SELECT * FROM rk_items WHERE slug = ?1', p.slug);
    if (!cur) return { err: '항목을 찾지 못했어요.' };
    const merged = { name: cur.name, cat: cur.cat, line: cur.line, body: J(cur.body, []), tags: J(cur.tags, []), since: cur.since, base: cur.base, kw: cur.kw, mall: cur.mall, src: cur.src, i18n: J(cur.i18n, {}), ...p };
    return upsertItem(env, p.slug, merged);
  }
  if (q.kind === 'rank_add') return rankItems(env, p.rank, (items) => (items.includes(p.item) ? items : [...items, p.item]));
  if (q.kind === 'rank_remove') return rankItems(env, p.rank, (items) => items.filter((x) => x !== p.item));
  if (q.kind === 'note') {
    await run(env, `INSERT INTO settings (key, value) VALUES ('note', ?1) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, one1(p.text, 160));
    await getSettings(env, true);
    return { ok: true };
  }
  return { ok: true };
}
export async function queueList(env, q) {
  const status = ['open', 'ok', 'no'].includes(q.get('status')) ? q.get('status') : 'open';
  const rows = await all(env, 'SELECT * FROM review_queue WHERE status = ?1 ORDER BY id DESC LIMIT 100', status);
  return { kinds: Q_KINDS, rows: rows.map((r) => ({ ...r, payload: J(r.payload, {}) })) };
}
export async function queueDecide(env, actor, id, b) {
  const q = await one(env, 'SELECT * FROM review_queue WHERE id = ?1', id);
  if (!q || q.status !== 'open') return { err: '이미 처리된 항목이에요.' };
  if (b.action === 'no') {
    await run(env, `UPDATE review_queue SET status = 'no', decided = ?2, note = ?3 WHERE id = ?1`, id, Date.now(), tidy(b.note || q.note, 500));
    await adminLog(env, actor.name, '검토 반려', `#${id}`, Q_KINDS[q.kind]);
    return { ok: true };
  }
  const p = b.payload && typeof b.payload === 'object' ? b.payload : J(q.payload, {});
  const r = await applyQueue(env, q, p, actor);
  if (r.err) return r;
  await run(env, `UPDATE review_queue SET status = 'ok', payload = ?2, decided = ?3 WHERE id = ?1`, id, JSON.stringify(p), Date.now());
  await adminLog(env, actor.name, '검토 승인', `#${id}`, `${Q_KINDS[q.kind]} ${q.ref}`);
  return { ok: true };
}

// 에디터 봇(Claude 정기 점검)용 — BOT_KEY 로만. 제안 등록과 현황 읽기만 할 수 있고, 게시는 운영자 승인 뒤.
export async function botState(env) {
  const d = await data(env);
  const live = d.rankings.filter((r) => r.status === 'live');
  const rankings = [];
  for (const r of live) {
    const round = await latestRound(env, r.slug);
    rankings.push({ slug: r.slug, title: r.title, cat: r.cat, kind: r.kind, edition: round ? `${round.day} ${EDITIONS[round.edition] || round.edition}` : null, items: r.items.map((s) => {
      const it = d.items.get(s);
      const row = round && round.rows ? round.rows.find((x) => x.s === s) : null;
      return { slug: s, name: it ? it.name : s, since: it ? it.since : '', rank: row ? row.r : null, score: row ? row.sc : null, status: row ? row.st : '' };
    }) });
  }
  const subs = await all(env, `SELECT code, kind, title, body, url, cat, owner, created FROM submissions WHERE status IN ('open','review') AND kind IN ('trend','new') ORDER BY id DESC LIMIT 30`);
  const queue = await all(env, `SELECT id, kind, ref, created FROM review_queue WHERE status = 'open' ORDER BY id DESC LIMIT 50`);
  const jobs = await all(env, 'SELECT at, kind, ok, note FROM rk_jobs ORDER BY id DESC LIMIT 6');
  return { now: new Date().toISOString(), rankings, submissions: subs, queue, jobs, kinds: Q_KINDS, cats: Object.keys(catById) };
}

// ── 랭킹몰
export async function mallList(env) {
  return all(env, `SELECT id, item, title, url, img, note, sort, clicks FROM mall WHERE status = 'on' ORDER BY sort, id`);
}
export async function mallAdmin(request, env, actor, sub) {
  if (sub === 'mall' && request.method === 'GET') return { rows: await all(env, 'SELECT * FROM mall ORDER BY item, sort, id') };
  if (sub === 'mall' && request.method === 'POST') {
    const b = await request.json().catch(() => ({}));
    const d = await data(env);
    if (!d.items.has(b.item)) return { err: '순위 항목을 골라 주세요.' };
    const url = urlOk(b.url);
    if (!url) return { err: '상품 링크(https://)를 넣어 주세요.' };
    const title = one1(b.title, 100);
    if (!title) return { err: '상품 이름을 적어 주세요.' };
    const img = urlOk(b.img);
    if (b.id) await run(env, 'UPDATE mall SET item = ?2, title = ?3, url = ?4, img = ?5, note = ?6, sort = ?7, status = ?8 WHERE id = ?1', Number(b.id), b.item, title, url, img, one1(b.note, 120), Number(b.sort) || 0, b.status === 'off' ? 'off' : 'on');
    else await run(env, 'INSERT INTO mall (item, title, url, img, note, sort, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)', b.item, title, url, img, one1(b.note, 120), Number(b.sort) || 0, Date.now());
    await adminLog(env, actor.name, b.id ? '랭킹몰 수정' : '랭킹몰 등록', b.item, title);
    return { ok: true };
  }
  const m = sub.match(/^mall\/(\d+)$/);
  if (m && request.method === 'DELETE') {
    await run(env, 'DELETE FROM mall WHERE id = ?1', Number(m[1]));
    await adminLog(env, actor.name, '랭킹몰 삭제', `#${m[1]}`);
    return { ok: true };
  }
  return null;
}

// ── 광고 자리
export const SLOTS = {
  'A-01': '홈 상단 배너',
  'A-02': '분야 스폰서',
  'A-03': '순위 페이지 하단',
  'A-04': '랭킹몰 상단',
  'A-05': '제보함 상단 고정',
  'A-06': '커뮤니티 배너',
  'A-07': '주간 레터',
  'A-08': '브랜드 투표',
  'A-09': '자동 광고',
};
export async function adsFor(env, slots, ctx) {
  const day = kstDay();
  const list = slots.filter((s) => SLOTS[s]).slice(0, 5);
  if (!list.length) return {};
  const rows = await all(env, `SELECT id, slot, title, sub, img, url, advertiser FROM ads WHERE status = 'on' AND start_day <= ?1 AND end_day >= ?1 AND slot IN (${list.map((_, i) => `?${i + 2}`).join(',')}) ORDER BY id DESC`, day, ...list);
  const out = {};
  for (const s of list) {
    const c = rows.filter((r) => r.slot === s);
    if (!c.length) continue;
    const ad = c[Math.floor(Math.random() * c.length)];
    out[s] = { id: ad.id, title: ad.title, sub: ad.sub, img: ad.img, advertiser: ad.advertiser, href: `/go/a/${ad.id}` };
  }
  const ids = Object.values(out).map((a) => a.id);
  if (ids.length) {
    ctx.waitUntil(env.DB.batch(ids.map((id) => env.DB.prepare('INSERT INTO ad_daily (ad_id, day, views) VALUES (?1, ?2, 1) ON CONFLICT(ad_id, day) DO UPDATE SET views = views + 1').bind(id, day))).then(() => event(env, 'ad_view', ids.length)).catch(() => {}));
  }
  return out;
}
export async function adsAdmin(request, env, actor, sub) {
  if (sub === 'ads' && request.method === 'GET') {
    const rows = await all(env, 'SELECT * FROM ads ORDER BY id DESC LIMIT 200');
    const stats = await all(env, 'SELECT ad_id, SUM(views) AS views, SUM(clicks) AS clicks FROM ad_daily GROUP BY ad_id');
    const s = Object.fromEntries(stats.map((x) => [x.ad_id, x]));
    return { slots: SLOTS, rows: rows.map((r) => ({ ...r, views: s[r.id] ? s[r.id].views : 0, clicks: s[r.id] ? s[r.id].clicks : 0 })) };
  }
  if (sub === 'ads' && request.method === 'POST') {
    const b = await request.json().catch(() => ({}));
    if (!SLOTS[b.slot]) return { err: '광고 자리를 골라 주세요.' };
    const url = urlOk(b.url);
    if (!url) return { err: '연결할 주소(https://)를 넣어 주세요.' };
    const title = one1(b.title, 60);
    if (!title) return { err: '광고 문구를 적어 주세요.' };
    const sd = /^\d{4}-\d{2}-\d{2}$/.test(b.start_day || '') ? b.start_day : kstDay();
    const ed = /^\d{4}-\d{2}-\d{2}$/.test(b.end_day || '') ? b.end_day : kstDay(Date.now() + 30 * DAY);
    const args = [b.slot, title, one1(b.sub, 100), urlOk(b.img), url, one1(b.advertiser, 60), sd, ed, b.status === 'off' ? 'off' : 'on'];
    if (b.id) await run(env, 'UPDATE ads SET slot = ?2, title = ?3, sub = ?4, img = ?5, url = ?6, advertiser = ?7, start_day = ?8, end_day = ?9, status = ?10 WHERE id = ?1', Number(b.id), ...args);
    else await run(env, 'INSERT INTO ads (slot, title, sub, img, url, advertiser, start_day, end_day, status, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)', ...args, Date.now());
    await adminLog(env, actor.name, b.id ? '광고 수정' : '광고 등록', b.slot, title);
    return { ok: true };
  }
  const m = sub.match(/^ads\/(\d+)$/);
  if (m && request.method === 'DELETE') {
    await run(env, 'DELETE FROM ads WHERE id = ?1', Number(m[1]));
    await adminLog(env, actor.name, '광고 삭제', `#${m[1]}`);
    return { ok: true };
  }
  return null;
}

// /go/… 바깥 링크: 클릭 수를 센 뒤 이동
export async function go(env, kind, id) {
  if (kind === 'm') {
    const r = await one(env, `SELECT url FROM mall WHERE id = ?1 AND status = 'on'`, Number(id));
    if (!r) return null;
    await run(env, 'UPDATE mall SET clicks = clicks + 1 WHERE id = ?1', Number(id));
    await event(env, 'mall_click');
    return r.url;
  }
  if (kind === 'a') {
    const r = await one(env, 'SELECT url FROM ads WHERE id = ?1', Number(id));
    if (!r) return null;
    await run(env, 'INSERT INTO ad_daily (ad_id, day, clicks) VALUES (?1, ?2, 1) ON CONFLICT(ad_id, day) DO UPDATE SET clicks = clicks + 1', Number(id), kstDay());
    await event(env, 'ad_click');
    return r.url;
  }
  if (kind === 'f') {
    const f = (await family(env)).find((x) => x.id === id);
    if (!f) return null;
    await event(env, `fam:${f.id}`);
    await event(env, 'fam_click');
    return f.url;
  }
  return null;
}

// ── 방문 기록(KPI). 개인을 알아볼 수 있는 값은 저장하지 않고, 브라우저마다 무작위 번호로만 구분한다.
export const BOT_RE = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|embedly|quora|pinterest|vkshare|whatsapp|telegram|headless|lighthouse|pagespeed|yeti|daum|gptbot|claude|perplexity|bytespider|amazonbot|applebot|ccbot|semrush|ahrefs|mj12|dotbot|petalbot/i;
// 이름을 알려 주는 검색·AI 봇(로그용)
export const BOTS = [
  ['GPTBot', /GPTBot/i], ['OAI-SearchBot', /OAI-SearchBot/i], ['ChatGPT-User', /ChatGPT-User/i], ['ClaudeBot', /ClaudeBot/i], ['Claude-SearchBot', /Claude-SearchBot/i], ['Claude-User', /Claude-User/i],
  ['PerplexityBot', /PerplexityBot/i], ['Perplexity-User', /Perplexity-User/i], ['Google-Extended', /Google-Extended/i], ['Googlebot', /Googlebot/i], ['Bingbot', /bingbot/i], ['Yeti(네이버)', /Yeti/i],
  ['Daum', /Daum/i], ['Applebot', /Applebot/i], ['Amazonbot', /Amazonbot/i], ['Bytespider', /Bytespider/i], ['CCBot', /CCBot/i], ['DuckDuckBot', /DuckDuckBot/i], ['Meta', /meta-externalagent|facebookexternalhit/i],
];
export async function botHit(env, ua, path) {
  const b = BOTS.find(([, re]) => re.test(ua));
  if (!b) return;
  const kind = path.startsWith('/api/v1') ? 'api' : /\.md$|llms/.test(path) ? 'md' : /sitemap|robots|feed/.test(path) ? 'meta' : 'page';
  await run(env, 'INSERT INTO bot_hits (day, bot, kind, n) VALUES (?1, ?2, ?3, 1) ON CONFLICT(day, bot, kind) DO UPDATE SET n = n + 1', kstDay(), b[0], kind);
}
const SRC = [
  ['naver', /naver\./], ['google', /google\./], ['bing', /bing\.com/], ['daum·kakao', /daum\.net|kakao/], ['chatgpt', /chatgpt\.com|openai\.com/], ['perplexity', /perplexity\.ai/], ['claude', /claude\.ai/], ['gemini', /gemini\.google|bard\.google/], ['copilot', /copilot\.microsoft/],
  ['instagram', /instagram\./], ['youtube', /youtube\.|youtu\.be/], ['x', /(^|\.)x\.com|twitter\.|t\.co/], ['threads', /threads\.net/], ['facebook', /facebook\.|fb\.com/], ['tiktok', /tiktok\./],
];
function srcOf(ref, host, utm) {
  if (utm) return `utm:${String(utm).slice(0, 20)}`;
  if (!ref) return 'direct';
  let h = '';
  try {
    h = new URL(ref).hostname;
  } catch {
    return 'direct';
  }
  if (h === host) return 'internal';
  if (SITE_FAMILY_HOSTS.some((x) => h.endsWith(x))) return 'family';
  const s = SRC.find(([, re]) => re.test(h));
  return s ? s[0] : 'other';
}
const SITE_FAMILY_HOSTS = ['sweetboost.life', 'nolda.life', 'sweetboost.naadaa87.workers.dev', 'noldalife.naadaa87.workers.dev', 'honplace.com', 'ssok.today', 'myeonmyeon.com', 'cupping.today', 'hellomingle.kr', 'partyroom.life'];
export async function recordHit(env, request, b) {
  if (!b || !env.DB) return;
  const ua = request.headers.get('user-agent') || '';
  if (BOT_RE.test(ua) || request.headers.get('dnt') === '1' || request.headers.get('sec-gpc') === '1') return;
  const vid = /^[a-z0-9]{12,40}$/.test(b.vid || '') ? b.vid : '';
  const sid = /^[a-z0-9]{8,40}$/.test(b.sid || '') ? b.sid : '';
  if (!vid || !sid) return;
  const p = String(b.p || '/').split('?')[0].slice(0, 120);
  if (/^\/(admin|api)/.test(p)) return;
  const url = new URL(request.url);
  let src = srcOf(b.r, url.host, b.utm);
  if (src === 'internal') src = '';
  const dev = /ipad|tablet/i.test(ua) ? 'tablet' : /mobi|android|iphone/i.test(ua) ? 'mobile' : 'desktop';
  const lang = (/^\/(en|zh|ja)(\/|$)/.exec(p) || [])[1] || 'ko';
  const country = (request.cf && request.cf.country) || '';
  const now = Date.now();
  await run(env, 'INSERT INTO hits (t, day, hour, vid, sid, path, src, dev, lang, country, fresh, uid) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)', now, kstDay(now), kstHour(now), vid, sid, p, src, dev, lang, country, b.fresh ? 1 : 0, Number(b.uid) || 0);
}
export async function kpi(env, url) {
  const days = Math.max(1, Math.min(90, Number(url.searchParams.get('days')) || 7));
  const now = Date.now();
  const from = kstDay(now - (days - 1) * DAY);
  const pFrom = kstDay(now - (2 * days - 1) * DAY);
  const pTo = kstDay(now - days * DAY);
  const tot = async (a, b) =>
    one(env, `SELECT COUNT(*) AS pv, COUNT(DISTINCT vid) AS visitors, COUNT(DISTINCT sid) AS sessions, COUNT(DISTINCT CASE WHEN fresh = 1 THEN vid END) AS fresh FROM hits WHERE day >= ?1 AND day <= ?2`, a, b);
  const bounceQ = (a, b) => one(env, `SELECT COUNT(*) AS n FROM (SELECT sid FROM hits WHERE day >= ?1 AND day <= ?2 GROUP BY sid HAVING COUNT(*) = 1)`, a, b);
  const today = kstDay(now);
  const [cur, prev, b1, b0, daily, pages, srcs, devs, langs, countries, hours, ev, evPrev, joins, joinsPrev, active, posts, comments, subs, bots, botDaily, mallTop, adStats] = await Promise.all([
    tot(from, today), tot(pFrom, pTo), bounceQ(from, today), bounceQ(pFrom, pTo),
    all(env, `SELECT day, COUNT(*) AS pv, COUNT(DISTINCT vid) AS visitors, COUNT(DISTINCT sid) AS sessions FROM hits WHERE day >= ?1 GROUP BY day ORDER BY day`, from),
    all(env, `SELECT path, COUNT(*) AS pv, COUNT(DISTINCT vid) AS visitors FROM hits WHERE day >= ?1 GROUP BY path ORDER BY pv DESC LIMIT 30`, from),
    all(env, `SELECT src, COUNT(DISTINCT sid) AS sessions FROM hits WHERE day >= ?1 AND src != '' GROUP BY src ORDER BY sessions DESC LIMIT 20`, from),
    all(env, `SELECT dev, COUNT(DISTINCT vid) AS visitors FROM hits WHERE day >= ?1 GROUP BY dev ORDER BY visitors DESC`, from),
    all(env, `SELECT lang, COUNT(*) AS pv, COUNT(DISTINCT vid) AS visitors FROM hits WHERE day >= ?1 GROUP BY lang ORDER BY pv DESC`, from),
    all(env, `SELECT country, COUNT(DISTINCT vid) AS visitors FROM hits WHERE day >= ?1 AND country != '' GROUP BY country ORDER BY visitors DESC LIMIT 15`, from),
    all(env, `SELECT hour, COUNT(*) AS pv FROM hits WHERE day >= ?1 GROUP BY hour ORDER BY hour`, from),
    all(env, `SELECT k, SUM(n) AS n FROM events WHERE day >= ?1 GROUP BY k`, from),
    all(env, `SELECT k, SUM(n) AS n FROM events WHERE day >= ?1 AND day <= ?2 GROUP BY k`, pFrom, pTo),
    one(env, `SELECT COUNT(*) AS n FROM users WHERE created >= ?1`, Date.parse(`${from}T00:00:00+09:00`)),
    one(env, `SELECT COUNT(*) AS n FROM users WHERE created >= ?1 AND created < ?2`, Date.parse(`${pFrom}T00:00:00+09:00`), Date.parse(`${from}T00:00:00+09:00`)),
    one(env, `SELECT COUNT(DISTINCT user_id) AS n FROM activity WHERE day >= ?1`, from),
    one(env, `SELECT COUNT(*) AS n FROM posts WHERE created >= ?1 AND status != 'deleted'`, Date.parse(`${from}T00:00:00+09:00`)),
    one(env, `SELECT COUNT(*) AS n FROM comments WHERE created >= ?1 AND status != 'deleted'`, Date.parse(`${from}T00:00:00+09:00`)),
    all(env, `SELECT kind, status, via, COUNT(*) AS n FROM submissions WHERE created >= ?1 GROUP BY kind, status, via`, Date.parse(`${from}T00:00:00+09:00`)),
    all(env, `SELECT bot, kind, SUM(n) AS n FROM bot_hits WHERE day >= ?1 GROUP BY bot, kind ORDER BY n DESC`, from),
    all(env, `SELECT day, SUM(n) AS n FROM bot_hits WHERE day >= ?1 GROUP BY day ORDER BY day`, from),
    all(env, `SELECT id, item, title, clicks FROM mall ORDER BY clicks DESC LIMIT 10`),
    all(env, `SELECT a.id, a.slot, a.title, SUM(d.views) AS views, SUM(d.clicks) AS clicks FROM ads a JOIN ad_daily d ON d.ad_id = a.id WHERE d.day >= ?1 GROUP BY a.id ORDER BY views DESC LIMIT 20`, from),
  ]);
  const evm = Object.fromEntries(ev.map((e) => [e.k, e.n]));
  const evp = Object.fromEntries(evPrev.map((e) => [e.k, e.n]));
  return {
    days, from, to: today,
    cur: { ...cur, bounce: b1 ? b1.n : 0, joins: joins ? joins.n : 0 },
    prev: { ...prev, bounce: b0 ? b0.n : 0, joins: joinsPrev ? joinsPrev.n : 0 },
    daily, pages, srcs, devs, langs, countries, hours,
    events: evm, eventsPrev: evp,
    members: { joins: joins ? joins.n : 0, active: active ? active.n : 0, posts: posts ? posts.n : 0, comments: comments ? comments.n : 0 },
    subs, bots, botDaily, mallTop, adStats,
  };
}

// ── IndexNow(빙·네이버 등). 순위 페이지와 홈을 알린다.
export async function indexNow(env, url) {
  if (!SITE.indexNowKey) return { err: 'site.config.mjs 에 indexNowKey 가 없어요.' };
  const base = (SITE.url || url.origin).replace(/\/$/, '');
  const live = await liveRankings(env);
  const urls = [`${base}/`, `${base}/rank`, ...live.map((r) => `${base}/rank/${r.cat}/${r.slug}`), ...['en', 'zh', 'ja'].map((l) => `${base}/${l}/rank`)];
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(base).host, key: SITE.indexNowKey, keyLocation: `${base}/${SITE.indexNowKey}.txt`, urlList: urls }),
  }).catch((e) => ({ ok: false, status: String(e) }));
  return { ok: res.ok, status: res.status, count: urls.length };
}

// ── 의견 보내기(바닥글)
export async function addFeedback(env, request, user, b) {
  const body = tidy(b && b.body, 500);
  if (Array.from(body).length < 3) return { err: '세 글자 이상 적어 주세요.' };
  if (!(await rateOk(env, `fb:${clientIp(request)}`, 10, DAY))) return { err: '잠시 뒤에 다시 보내 주세요.' };
  await run(env, 'INSERT INTO feedback (body, path, uid, created) VALUES (?1, ?2, ?3, ?4)', body, String(b.path || '').slice(0, 120), user ? user.id : 0, Date.now());
  return { ok: true };
}

// ── 관리자: 순위·제보·투표·한줄평·의견·작업 기록
export async function rankAdmin(request, env, url, actor, sub) {
  const method = request.method;
  const body = () => request.json().catch(() => ({}));
  if (sub === 'rk' && method === 'GET') {
    const d = await data(env);
    const rankings = [];
    for (const r of d.rankings) {
      const round = await latestRound(env, r.slug);
      rankings.push({ ...r, round: round ? { edition: round.edition, day: round.day, at: round.at, meta: round.meta, rows: round.rows } : null });
    }
    return { cats: Object.values(catById), rankings, items: [...d.items.values()] };
  }
  if (sub === 'rk/item' && method === 'POST') {
    const b = await body();
    const r = await upsertItem(env, b.slug, b);
    if (!r.err) await adminLog(env, actor.name, '항목 저장', b.slug, b.name);
    return r;
  }
  if (sub === 'rk/item/status' && method === 'POST') {
    const b = await body();
    await run(env, 'UPDATE rk_items SET status = ?2, edited = 1, updated = ?3 WHERE slug = ?1', b.slug, b.status === 'hidden' ? 'hidden' : 'live', Date.now());
    clearCache();
    await adminLog(env, actor.name, b.status === 'hidden' ? '항목 숨김' : '항목 보이기', b.slug);
    return { ok: true };
  }
  if (sub === 'rk/ranking' && method === 'POST') {
    const b = await body();
    if (!slugOk(b.slug)) return { err: '주소 이름(slug)은 영문 소문자·숫자·하이픈으로 적어 주세요.' };
    if (!catById[b.cat]) return { err: '분야를 골라 주세요.' };
    const title = one1(b.title, 60);
    if (!title) return { err: '순위 제목을 적어 주세요.' };
    const d = await data(env);
    const items = (Array.isArray(b.items) ? b.items : String(b.items || '').split(/[\s,]+/)).filter((s) => d.items.has(s)).slice(0, 30);
    const w = Array.isArray(b.w) && b.w.length === 3 ? b.w.map((x) => Math.max(0, Math.min(100, Number(x) || 0))) : [40, 40, 20];
    if (w[0] + w[1] + w[2] !== 100) return { err: '비중 세 개의 합이 100이어야 해요.' };
    const kind = ['mix', 'vote', 'forecast'].includes(b.kind) ? b.kind : 'mix';
    const now = Date.now();
    const i18n = {};
    for (const l of ['en', 'zh', 'ja']) if (b.i18n && b.i18n[l]) i18n[l] = one1(b.i18n[l], 80);
    const faq = Array.isArray(b.faq) ? b.faq.filter((f) => f && f.q && f.a).slice(0, 6).map((f) => ({ q: one1(f.q, 120), a: tidy(f.a, 600) })) : [];
    await run(env, `INSERT INTO rk_rankings (slug, cat, title, intro, kind, w, items, faq, fam, mall, i18n, sort, status, edited, created, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, 1, ?14, ?14)
      ON CONFLICT(slug) DO UPDATE SET cat = excluded.cat, title = excluded.title, intro = excluded.intro, kind = excluded.kind, w = excluded.w, items = excluded.items, faq = excluded.faq, fam = excluded.fam, mall = excluded.mall, i18n = excluded.i18n, sort = excluded.sort, status = excluded.status, edited = 1, updated = excluded.updated`,
      b.slug, b.cat, title, tidy(b.intro, 500), kind, JSON.stringify(w), JSON.stringify(items), JSON.stringify(faq), JSON.stringify((b.fam || []).slice(0, 2)), b.mall ? 1 : 0, JSON.stringify(i18n), Number(b.sort) || 99, b.status === 'hidden' ? 'hidden' : 'live', now);
    clearCache();
    await adminLog(env, actor.name, '순위 저장', b.slug, title);
    return { ok: true };
  }
  if (sub === 'rk/run' && method === 'POST') {
    const r = await runEdition(env, 'manual');
    await adminLog(env, actor.name, '순위 지금 갱신', r.edition, `${r.rankings}개`);
    return r;
  }
  if (sub === 'rk/jobs') return { rows: await all(env, 'SELECT * FROM rk_jobs ORDER BY id DESC LIMIT 60'), naver: !!env.NAVER_CLIENT_ID, bot: !!env.BOT_KEY };
  if (sub === 'rk/history') return { rows: (await all(env, 'SELECT edition, day, at, data FROM rk_rounds WHERE rank = ?1 ORDER BY at DESC LIMIT 30', url.searchParams.get('rank') || '')).map((r) => ({ ...r, data: J(r.data, {}) })) };
  if (sub === 'votes' && method === 'GET') {
    const from = kstDay(Date.now() - 13 * DAY);
    return {
      daily: await all(env, `SELECT day, COUNT(*) AS n, SUM(CASE WHEN uid > 0 THEN 1 ELSE 0 END) AS members, SUM(held) AS held FROM rk_votes WHERE day >= ?1 GROUP BY day ORDER BY day`, from),
      byRank: await all(env, `SELECT rank, COUNT(*) AS n, SUM(held) AS held FROM rk_votes WHERE day >= ?1 GROUP BY rank ORDER BY n DESC`, kstDay(Date.now() - 6 * DAY)),
      held: await all(env, `SELECT rank, day, ip, COUNT(*) AS n FROM rk_votes WHERE held = 1 GROUP BY rank, day, ip ORDER BY day DESC LIMIT 50`),
      polls: await all(env, `SELECT day, pick, COUNT(*) AS n FROM poll_votes WHERE day >= ?1 GROUP BY day, pick ORDER BY day DESC`, from),
    };
  }
  if (sub === 'votes/held' && method === 'POST') {
    const b = await body();
    if (b.action === 'release') await run(env, 'UPDATE rk_votes SET held = 0 WHERE held = 1 AND rank = ?1 AND day = ?2 AND ip = ?3', b.rank, b.day, b.ip);
    else await run(env, 'DELETE FROM rk_votes WHERE held = 1 AND rank = ?1 AND day = ?2 AND ip = ?3', b.rank, b.day, b.ip);
    await adminLog(env, actor.name, b.action === 'release' ? '보류 표 반영' : '보류 표 삭제', b.rank, `${b.day}`);
    return { ok: true };
  }
  if (sub === 'subs' && method === 'GET') {
    const st = url.searchParams.get('status') || '';
    const kind = url.searchParams.get('kind') || '';
    const where = ['1 = 1'];
    const args = [];
    if (SUB_STATUS[st]) where.push(`status = ?${args.push(st)}`);
    if (SUB_KINDS[kind]) where.push(`kind = ?${args.push(kind)}`);
    return { kinds: SUB_KINDS, statuses: SUB_STATUS, rows: await all(env, `SELECT id, code, kind, title, body, url, cat, owner, name, email, company, via, agent, uid, public, pinned_until, status, memo, created, updated FROM submissions WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT 200`, ...args) };
  }
  let m = sub.match(/^subs\/(\d+)$/);
  if (m && method === 'POST') {
    const b = await body();
    const s = await one(env, 'SELECT * FROM submissions WHERE id = ?1', Number(m[1]));
    if (!s) return { err: '제보를 찾지 못했어요.' };
    const status = SUB_STATUS[b.status] ? b.status : s.status;
    const pin = b.pin_days ? Date.now() + Math.min(60, Number(b.pin_days)) * DAY : b.unpin ? 0 : s.pinned_until;
    await run(env, 'UPDATE submissions SET status = ?2, memo = ?3, public = ?4, pinned_until = ?5, updated = ?6 WHERE id = ?1', s.id, status, b.memo != null ? tidy(b.memo, 500) : s.memo, b.public != null ? (b.public ? 1 : 0) : s.public, pin, Date.now());
    if (b.candidate) {
      await queueAdd(env, 'item_new', { from: s.code, name: s.title, cat: s.cat, line: '', body: [s.body], tags: [], since: kstDay().slice(0, 7), kw: s.title, rankings: [], src: s.url }, `제보 ${s.code}`, '제보를 후보로 올렸어요. 주소 이름(slug)·한 줄 설명·넣을 순위를 채운 뒤 승인해 주세요.');
      if (status === s.status) await run(env, `UPDATE submissions SET status = 'review' WHERE id = ?1`, s.id);
    }
    if (b.notify && s.email && status !== s.status) {
      await sendMail(env, s.email, `[요즘랭킹] 제보 진행 상황 (${s.code})`, `<p>보내 주신 “${s.title.replace(/</g, '&lt;')}”의 진행 상황이 ‘${SUB_STATUS[status]}’(으)로 바뀌었어요.</p>${b.memo ? `<p>${String(b.memo).replace(/</g, '&lt;')}</p>` : ''}<p>요즘랭킹 드림</p>`);
    }
    await adminLog(env, actor.name, '제보 처리', s.code, SUB_STATUS[status]);
    return { ok: true };
  }
  if (sub === 'queue' && method === 'GET') return queueList(env, url.searchParams);
  if (sub === 'queue' && method === 'POST') {
    const b = await body();
    return queueAdd(env, b.kind, b.payload, actor.name, b.note);
  }
  m = sub.match(/^queue\/(\d+)$/);
  if (m && method === 'POST') return queueDecide(env, actor, Number(m[1]), await body());
  if (sub === 'notes' && method === 'GET') {
    const f = url.searchParams.get('filter') === 'all' ? '1 = 1' : `(n.reports > 0 OR n.status = 'hidden')`;
    return { rows: await all(env, `SELECT n.id, n.item, n.body, n.created, n.likes, n.reports, n.status, u.nick, n.uid FROM rk_notes n LEFT JOIN users u ON u.id = n.uid WHERE ${f} AND n.status != 'deleted' ORDER BY n.id DESC LIMIT 100`) };
  }
  m = sub.match(/^notes\/(\d+)$/);
  if (m && method === 'POST') {
    const b = await body();
    const st = { hide: 'hidden', show: 'ok', delete: 'deleted' }[b.action];
    if (!st) return { err: '알 수 없는 처리예요.' };
    await run(env, `UPDATE rk_notes SET status = ?2, reports = CASE WHEN ?2 = 'ok' THEN 0 ELSE reports END WHERE id = ?1`, Number(m[1]), st);
    await adminLog(env, actor.name, '한줄평 처리', `#${m[1]}`, b.action);
    return { ok: true };
  }
  if (sub === 'feedback' && method === 'GET') return { rows: await all(env, 'SELECT * FROM feedback ORDER BY id DESC LIMIT 100') };
  m = sub.match(/^feedback\/(\d+)$/);
  if (m && method === 'POST') {
    await run(env, `UPDATE feedback SET status = 'done' WHERE id = ?1`, Number(m[1]));
    return { ok: true };
  }
  if (sub === 'family' && method === 'GET') {
    const st = await getSettings(env);
    const from = kstDay(Date.now() - 29 * DAY);
    const clicks = await all(env, `SELECT k, SUM(n) AS n FROM events WHERE day >= ?1 AND k LIKE 'fam:%' GROUP BY k`, from);
    return { over: st.family, live: await family(env), clicks };
  }
  return null;
}
export { onReportOk };
