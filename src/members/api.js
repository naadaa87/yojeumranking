// 회원·포인트·커뮤니티 API 길잡이. 해당 주소가 아니면 null 을 돌려준다.
import { memberSchema, getSettings, kstDay, one } from './db.js';
import * as auth from './auth.js';
import * as pts from './points.js';
import * as com from './community.js';
import * as adm from './admin.js';
import { levelOf, soloById } from '../../content/levels.mjs';

const json = (data, status = 200, cookies = []) => {
  const res = new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
  cookies.filter(Boolean).forEach((c) => res.headers.append('set-cookie', c));
  return res;
};
const fail = (r) => json({ error: r.err }, r.status || 400);
const body = (request) => request.json().catch(() => ({}));

function lightUser(u) {
  const l = levelOf(u.points);
  return { id: u.id, nick: u.nick, av: u.av, role: u.role, points: u.points, level: l, streak: u.streak, attended: u.last_attend === kstDay(), banned: auth.isBanned(u) };
}

// 다른 사이트에서 몰래 보내는 요청 막기
function sameOrigin(request, url) {
  const o = request.headers.get('origin');
  if (!o) return true;
  try {
    return new URL(o).host === url.host;
  } catch {
    return false;
  }
}

export async function handleMembers(request, env, ctx, url) {
  const path = url.pathname;
  const method = request.method;
  const isApi = path.startsWith('/api/me') || path.startsWith('/api/auth/') || path.startsWith('/api/community/') || ['/api/act', '/api/solo', '/api/league', '/api/solo/tops'].includes(path) || path.startsWith('/api/users/');
  const isAuthPage = path.startsWith('/auth/');
  if (!isApi && !isAuthPage) return null;
  if (!env.DB) return isApi ? json({ error: 'D1 저장소가 연결되지 않았어요.' }, 503) : Response.redirect(`${url.origin}/login?err=db`, 302);
  await memberSchema(env);

  // 소셜 로그인 왕복
  let m = path.match(/^\/auth\/(google|kakao)$/);
  if (m) return auth.oauthStart(env, request, m[1]);
  m = path.match(/^\/auth\/(google|kakao)\/callback$/);
  if (m) return auth.oauthCallback(env, request, m[1]);
  if (isAuthPage) return null;

  if (method !== 'GET' && !sameOrigin(request, url)) return json({ error: '잘못된 요청이에요.' }, 403);
  const user = await auth.currentUser(env, request);
  const need = () => json({ error: '로그인하고 이용해 주세요.' }, 401);

  // ── 내 정보 ──
  if (path === '/api/me' && method === 'GET') {
    const st = await getSettings(env);
    return json({ user: user ? lightUser(user) : null, providers: auth.providersOn(env), signup: st.signup === 'on', community: st.community === 'on', banner: st.banner, mail: auth.mailReady(env) });
  }
  if (path === '/api/me/full' && method === 'GET') {
    if (!user) return need();
    return json({ user: lightUser(user), profile: await pts.fullProfile(env, user) });
  }
  if (path === '/api/me/profile' && method === 'POST') {
    if (!user) return need();
    const r = await auth.updateProfile(env, user, await body(request));
    if (r.err) return fail(r);
    const reward = r.bioSet ? await pts.onProfile(env, user) : null;
    return json({ ok: true, reward });
  }
  if (path === '/api/me/password' && method === 'POST') {
    if (!user) return need();
    const r = await auth.changePassword(env, request, user, await body(request));
    return r.err ? fail(r) : json(r);
  }
  if (path === '/api/me/delete' && method === 'POST') {
    if (!user) return need();
    const b = await body(request);
    if (user.pw && !(await auth.verifyPassword(String(b.password || ''), user.pw))) return json({ error: '비밀번호가 맞지 않아요.' }, 400);
    if (!user.pw && b.confirm !== '탈퇴') return json({ error: '확인 칸에 ‘탈퇴’라고 적어 주세요.' }, 400);
    if (user.role === 'admin') return json({ error: '관리자 계정은 관리 화면에서 역할을 내린 뒤 탈퇴할 수 있어요.' }, 400);
    await auth.deleteAccount(env, user.id);
    pts.clearRankCache();
    return json({ ok: true }, 200, [await auth.endSession(env, request)]);
  }

  // ── 가입·로그인 ──
  if (path === '/api/auth/join' && method === 'POST') {
    const r = await auth.join(env, request, await body(request));
    return r.err ? fail(r) : json({ ok: true, user: lightUser(r.user), reward: r.reward }, 200, [r.setCookie]);
  }
  if (path === '/api/auth/login' && method === 'POST') {
    const r = await auth.login(env, request, await body(request));
    return r.err ? fail(r) : json({ ok: true, user: lightUser(r.user) }, 200, [r.setCookie]);
  }
  if (path === '/api/auth/logout' && method === 'POST') return json({ ok: true }, 200, [await auth.endSession(env, request)]);
  if (path === '/api/auth/forgot' && method === 'POST') {
    const r = await auth.forgot(env, request, await body(request));
    return r.err ? fail(r) : json(r);
  }
  if (path === '/api/auth/reset' && method === 'POST') {
    const r = await auth.resetPassword(env, request, await body(request));
    return r.err ? fail(r) : json(r);
  }
  if (path === '/api/auth/pending' && method === 'GET') {
    const p = await auth.pendingSocial(env, request);
    return json(p ? { provider: p.provider, suggest: p.suggest } : { provider: null });
  }
  if (path === '/api/auth/social-join' && method === 'POST') {
    const r = await auth.socialJoin(env, request, await body(request));
    return r.err ? fail(r) : json({ ok: true, user: lightUser(r.user), reward: r.reward }, 200, [r.setCookie, r.clearPending]);
  }

  // ── 활동 ──
  if (path === '/api/act' && method === 'POST') {
    if (!user) return json({ reward: null });
    const b = await body(request);
    let reward = null;
    if (b.k === 'attend') reward = await pts.onAttend(env, user);
    else if (b.k === 'play') reward = await pts.onPlay(env, user, b.slug);
    return json({ reward });
  }
  if (path === '/api/solo' && method === 'POST') {
    const b = await body(request);
    if (!soloById[b.game]) return json({ error: '놀이를 찾지 못했어요.' }, 400);
    if (!user) return json({ reward: null });
    const r = await pts.onSolo(env, user, b.game, b.score);
    return r.error ? json(r, 400) : json({ reward: r });
  }
  if (path === '/api/solo/tops' && method === 'GET') {
    const mine = user ? Object.fromEntries((await auth.all(env, 'SELECT game, best FROM scores WHERE user_id = ?1', user.id)).map((s) => [s.game, s.best])) : {};
    return json({ tops: await pts.soloTops(env), mine });
  }
  if (path === '/api/league' && method === 'GET') {
    const kind = ['week', 'month', 'total', 'scout', 'game'].includes(url.searchParams.get('kind')) ? url.searchParams.get('kind') : 'week';
    const game = url.searchParams.get('game') || '';
    const rows = await pts.ranking(env, kind, game);
    let me = null;
    if (user) {
      const idx = rows.findIndex((r) => r.id === user.id);
      let value = null;
      if (kind === 'game') {
        const s = await one(env, 'SELECT best FROM scores WHERE user_id = ?1 AND game = ?2', user.id, game);
        value = s ? s.best : null;
      } else if (kind === 'total') value = user.points;
      me = { rank: idx >= 0 ? idx + 1 : null, value: idx >= 0 ? rows[idx].value : value };
    }
    return json({ kind, game, rows, me });
  }
  m = path.match(/^\/api\/users\/(\d+)$/);
  if (m && method === 'GET') {
    const u = await one(env, `SELECT id, nick, av, bio, points, streak, created, status FROM users WHERE id = ?1`, Number(m[1]));
    if (!u || u.status === 'deleted') return json({ error: '회원을 찾지 못했어요.' }, 404);
    const badges = await auth.all(env, 'SELECT badge FROM user_badges WHERE user_id = ?1 ORDER BY created', u.id);
    const posts = await one(env, `SELECT COUNT(*) AS c FROM posts WHERE user_id = ?1 AND status = 'ok'`, u.id);
    return json({ ...pts.publicUser(u), bio: u.bio, created: u.created, badges: badges.map((b) => b.badge), posts: posts ? posts.c : 0 });
  }

  // ── 커뮤니티 ──
  if (path === '/api/community/posts' && method === 'GET') return json(await com.listPosts(env, url.searchParams));
  if (path === '/api/community/recent' && method === 'GET') return json({ posts: await com.recentPosts(env, { game: url.searchParams.get('game') || '', limit: 5 }) });
  if (path === '/api/community/posts' && method === 'POST') {
    const r = await com.savePost(env, user, await body(request));
    return r.err ? fail(r) : json(r);
  }
  m = path.match(/^\/api\/community\/posts\/(\d+)$/);
  if (m) {
    const id = Number(m[1]);
    if (method === 'GET') {
      const r = await com.getPost(env, user, id, url.searchParams.get('v') === '1');
      return r ? json(r) : json({ error: '글을 찾지 못했어요. 지워졌거나 가려진 글일 수 있어요.' }, 404);
    }
    if (method === 'POST') {
      const r = await com.savePost(env, user, await body(request), id);
      return r.err ? fail(r) : json(r);
    }
    if (method === 'DELETE') {
      const r = await com.deletePost(env, user, id);
      return r.err ? fail(r) : json(r);
    }
  }
  m = path.match(/^\/api\/community\/posts\/(\d+)\/(like|comments)$/);
  if (m && method === 'POST') {
    const r = m[2] === 'like' ? await com.toggleLike(env, user, Number(m[1])) : await com.addComment(env, user, Number(m[1]), await body(request));
    return r.err ? fail(r) : json(r);
  }
  m = path.match(/^\/api\/community\/comments\/(\d+)$/);
  if (m && method === 'DELETE') {
    const r = await com.deleteComment(env, user, Number(m[1]));
    return r.err ? fail(r) : json(r);
  }
  if (path === '/api/community/report' && method === 'POST') {
    const r = await com.report(env, user, await body(request));
    return r.err ? fail(r) : json(r);
  }
  return json({ error: 'not found' }, 404);
}

// ── 관리자 API ── (index.js 가 권한을 확인한 뒤 부른다)
export async function adminActor(env, request, sameKey) {
  const key = request.headers.get('x-admin-key') || '';
  if (env.ADMIN_KEY && key && sameKey(key, env.ADMIN_KEY)) return { name: '관리자 키', role: 'admin', id: 0 };
  if (!env.DB) return null;
  await memberSchema(env);
  const u = await auth.currentUser(env, request);
  if (u && (u.role === 'admin' || u.role === 'mod') && !auth.isBanned(u)) return { name: u.nick, role: u.role, id: u.id };
  return null;
}

export async function handleAdmin(request, env, url, actor, sub) {
  const method = request.method;
  const q = url.searchParams;
  const out = (r) => (r && r.err ? json({ error: r.err }, 400) : json(r));
  const adminOnly = () => json({ error: '관리자만 볼 수 있어요.' }, 403);
  await memberSchema(env);
  if (sub === 'whoami') return json({ name: actor.name, role: actor.role });
  if (sub === 'dash') return json(await adm.dash(env));
  // 운영진(mod)은 게시판·신고만
  if (sub === 'posts' && method === 'GET') return json(await adm.posts(env, q));
  if (sub === 'comments' && method === 'GET') return json(await adm.commentsList(env, q));
  if (sub === 'reports' && method === 'GET') return json(await adm.reports(env, q));
  if (sub === 'reports' && method === 'POST') return out(await adm.reportAction(env, actor, await body(request)));
  let m = sub.match(/^posts\/(\d+)$/);
  if (m && method === 'POST') return out(await adm.postAction(env, actor, Number(m[1]), await body(request)));
  m = sub.match(/^comments\/(\d+)$/);
  if (m && method === 'POST') return out(await adm.commentAction(env, actor, Number(m[1]), await body(request)));
  if (sub === 'notice' && method === 'POST') return out(await adm.writeNotice(env, actor, await body(request)));

  const adminSubs = ['members', 'scores', 'settings', 'log'];
  if (adminSubs.some((s) => sub === s || sub.startsWith(`${s}/`))) {
    if (actor.role !== 'admin') return adminOnly();
    if (sub === 'members' && method === 'GET') return json(await adm.members(env, q));
    m = sub.match(/^members\/(\d+)$/);
    if (m && method === 'GET') {
      const r = await adm.member(env, Number(m[1]));
      return r ? json(r) : json({ error: '회원을 찾지 못했어요.' }, 404);
    }
    if (m && method === 'POST') return out(await adm.memberAction(env, actor, Number(m[1]), await body(request), url.origin));
    if (sub === 'scores' && method === 'GET') return json(await adm.scores(env, q));
    m = sub.match(/^scores\/([a-z0-9-]+)\/(\d+)$/);
    if (m && method === 'DELETE') return out(await adm.scoreDelete(env, actor, m[1], Number(m[2])));
    if (sub === 'settings' && method === 'GET') return json(await adm.settingsGet(env));
    if (sub === 'settings' && method === 'POST') return out(await adm.settingsSave(env, actor, await body(request)));
    if (sub === 'log' && method === 'GET') return json(await adm.logList(env, q));
  }
  return null;
}
