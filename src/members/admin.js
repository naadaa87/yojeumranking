// 관리자 기능: 요약, 회원, 게시판·신고, 기록, 설정, 관리 기록
import { BOARDS, boardById, levelOf, soloById, SOLO, badgeById } from '../../content/levels.mjs';
import { one, all, run, getSettings, setSetting, adminLog, kstDay, weekStart, DAY } from './db.js';
import { adminPoints, clearRankCache } from './points.js';
import { makeResetToken, deleteAccount, checkMemberNick, nickKey } from './auth.js';
import { cleanText } from '../lib/filter.js';

const PAGE = 30;
const num = async (env, sql, ...a) => {
  const r = await one(env, sql, ...a);
  return r ? Object.values(r)[0] || 0 : 0;
};

export async function dash(env) {
  const now = Date.now();
  const today0 = Date.parse(`${kstDay()}T00:00:00Z`) - 9 * 3600 * 1000;
  const [members, joinToday, join7, active7, posts, postsToday, comments, openReports, hidden, banned] = await Promise.all([
    num(env, `SELECT COUNT(*) FROM users WHERE status != 'deleted'`),
    num(env, `SELECT COUNT(*) FROM users WHERE status != 'deleted' AND created >= ?1`, today0),
    num(env, `SELECT COUNT(*) FROM users WHERE status != 'deleted' AND created >= ?1`, now - 7 * DAY),
    num(env, `SELECT COUNT(*) FROM users WHERE status = 'active' AND last_seen >= ?1`, now - 7 * DAY),
    num(env, `SELECT COUNT(*) FROM posts WHERE status = 'ok'`),
    num(env, `SELECT COUNT(*) FROM posts WHERE status = 'ok' AND created >= ?1`, today0),
    num(env, `SELECT COUNT(*) FROM comments WHERE status = 'ok'`),
    num(env, `SELECT COUNT(*) FROM reports WHERE status = 'open'`),
    num(env, `SELECT (SELECT COUNT(*) FROM posts WHERE status = 'hidden') + (SELECT COUNT(*) FROM comments WHERE status = 'hidden')`),
    num(env, `SELECT COUNT(*) FROM users WHERE status = 'banned'`),
  ]);
  const since = kstDay(now - 13 * DAY);
  const joins = await all(env, `SELECT strftime('%Y-%m-%d', (created + 32400000) / 1000, 'unixepoch') AS day, COUNT(*) AS n FROM users WHERE created >= ?1 GROUP BY day ORDER BY day`, now - 14 * DAY);
  const acts = await all(env, `SELECT day, COUNT(DISTINCT user_id) AS n FROM activity WHERE day >= ?1 GROUP BY day ORDER BY day`, since);
  const kinds = await all(env, `SELECT kind, SUM(n) AS n FROM activity WHERE day >= ?1 GROUP BY kind ORDER BY n DESC`, kstDay(now - 6 * DAY));
  const games = await all(env, `SELECT slug, COUNT(*) AS users, SUM(n) AS n FROM user_plays GROUP BY slug ORDER BY users DESC LIMIT 12`);
  const levels = await all(env, `SELECT points FROM users WHERE status = 'active'`);
  const byLevel = {};
  levels.forEach((u) => {
    const l = levelOf(u.points).lv;
    byLevel[l] = (byLevel[l] || 0) + 1;
  });
  const prov = await all(env, 'SELECT provider, COUNT(*) AS n FROM identities GROUP BY provider');
  const emailUsers = await num(env, `SELECT COUNT(*) FROM users WHERE status != 'deleted' AND pw IS NOT NULL`);
  return { members, joinToday, join7, active7, posts, postsToday, comments, openReports, hidden, banned, joins, acts, kinds, games, byLevel, providers: { email: emailUsers, ...Object.fromEntries(prov.map((p) => [p.provider, p.n])) } };
}

// ── 회원 ──
export async function members(env, q) {
  const page = Math.max(1, Number(q.get('page')) || 1);
  const s = String(q.get('q') || '').trim().slice(0, 40);
  const filter = q.get('filter') || '';
  const sort = { points: 'points DESC', seen: 'last_seen DESC', new: 'created DESC' }[q.get('sort')] || 'created DESC';
  const where = [`status != 'deleted'`];
  const args = [];
  if (s) where.push(`(nick LIKE ?${args.push(`%${s.replace(/[%_]/g, '')}%`)} OR email LIKE ?${args.length} OR id = ?${args.push(Number(s) || -1)})`);
  if (filter === 'banned') where.push(`status = 'banned'`);
  if (filter === 'staff') where.push(`role != 'user'`);
  const rows = await all(env, `SELECT id, email, nick, av, role, status, ban_until, points, streak, created, last_seen FROM users WHERE ${where.join(' AND ')} ORDER BY ${sort} LIMIT ${PAGE + 1} OFFSET ${(page - 1) * PAGE}`, ...args);
  const total = await num(env, `SELECT COUNT(*) FROM users WHERE ${where.join(' AND ')}`, ...args);
  return { rows: rows.slice(0, PAGE).map((u) => ({ ...u, lv: levelOf(u.points).lv, lvName: levelOf(u.points).name })), more: rows.length > PAGE, page, total };
}

export async function member(env, id) {
  const u = await one(env, 'SELECT id, email, nick, av, bio, role, status, ban_until, ban_reason, points, streak, best_streak, last_attend, created, last_seen FROM users WHERE id = ?1', id);
  if (!u) return null;
  const [idents, badges, scores, posts, comments, reports, log, games] = await Promise.all([
    all(env, 'SELECT provider, email, created FROM identities WHERE user_id = ?1', id),
    all(env, 'SELECT badge, created FROM user_badges WHERE user_id = ?1 ORDER BY created', id),
    all(env, 'SELECT game, best, tries, updated FROM scores WHERE user_id = ?1', id),
    all(env, `SELECT id, board, title, status, created, likes, comments, reports FROM posts WHERE user_id = ?1 ORDER BY id DESC LIMIT 10`, id),
    num(env, `SELECT COUNT(*) FROM comments WHERE user_id = ?1 AND status != 'deleted'`, id),
    num(env, `SELECT (SELECT COUNT(*) FROM reports r JOIN posts p ON p.id = r.target_id WHERE r.kind = 'post' AND p.user_id = ?1) + (SELECT COUNT(*) FROM reports r JOIN comments c ON c.id = r.target_id WHERE r.kind = 'comment' AND c.user_id = ?1)`, id),
    all(env, 'SELECT kind, ref, pts, created FROM point_log WHERE user_id = ?1 ORDER BY id DESC LIMIT 30', id),
    num(env, `SELECT COUNT(*) FROM rk_notes WHERE uid = ?1 AND status = 'ok'`, id),
  ]);
  return { user: { ...u, lv: levelOf(u.points).lv, lvName: levelOf(u.points).name, hasPassword: undefined }, idents, badges: badges.map((b) => ({ ...b, name: (badgeById[b.badge] || {}).name || b.badge })), scores, posts, comments, reported: reports, log, games };
}

export async function memberAction(env, actor, id, b, origin) {
  const u = await one(env, 'SELECT id, nick, role, status FROM users WHERE id = ?1', id);
  if (!u || u.status === 'deleted') return { err: '회원을 찾지 못했어요.' };
  const act = String(b.action || '');
  if (act === 'ban') {
    const days = Math.max(0, Math.min(3650, Number(b.days) || 0));
    const reason = cleanText(b.reason, 100);
    if (u.role === 'admin') return { err: '관리자 계정은 정지할 수 없어요. 먼저 역할을 내려 주세요.' };
    await run(env, `UPDATE users SET status = 'banned', ban_until = ?2, ban_reason = ?3 WHERE id = ?1`, id, days ? Date.now() + days * DAY : 0, reason);
    await adminLog(env, actor.name, '회원 글쓰기 제한', `#${id} ${u.nick}`, `${days ? `${days}일` : '기한 없음'} · ${reason}`);
    clearRankCache();
    return { ok: true };
  }
  if (act === 'unban') {
    await run(env, `UPDATE users SET status = 'active', ban_until = 0, ban_reason = '' WHERE id = ?1`, id);
    await adminLog(env, actor.name, '회원 제한 해제', `#${id} ${u.nick}`);
    clearRankCache();
    return { ok: true };
  }
  if (act === 'points') {
    const pts = Math.max(-100000, Math.min(100000, Math.round(Number(b.pts) || 0)));
    const reason = cleanText(b.reason, 60);
    if (!pts) return { err: '포인트를 숫자로 넣어 주세요.' };
    if (!reason) return { err: '사유를 적어 주세요.' };
    await adminPoints(env, id, pts, reason);
    await adminLog(env, actor.name, '포인트 조정', `#${id} ${u.nick}`, `${pts > 0 ? '+' : ''}${pts}P · ${reason}`);
    clearRankCache();
    return { ok: true };
  }
  if (act === 'role') {
    if (actor.role !== 'admin') return { err: '역할은 관리자만 바꿀 수 있어요.' };
    const role = ['user', 'mod', 'admin'].includes(b.role) ? b.role : null;
    if (!role) return { err: '역할을 골라 주세요.' };
    if (actor.id === id && role !== 'admin') return { err: '내 관리자 권한은 스스로 내릴 수 없어요.' };
    await run(env, 'UPDATE users SET role = ?2 WHERE id = ?1', id, role);
    await adminLog(env, actor.name, '역할 변경', `#${id} ${u.nick}`, `${u.role} → ${role}`);
    return { ok: true };
  }
  if (act === 'nick') {
    const nick = cleanText(b.nick, 20);
    const err = checkMemberNick(nick);
    if (err) return { err };
    if (await one(env, 'SELECT id FROM users WHERE nick_key = ?1 AND id != ?2', nickKey(nick), id)) return { err: '이미 쓰고 있는 닉네임이에요.' };
    await run(env, 'UPDATE users SET nick = ?2, nick_key = ?3 WHERE id = ?1', id, nick, nickKey(nick));
    await adminLog(env, actor.name, '닉네임 변경', `#${id} ${u.nick}`, `→ ${nick}`);
    return { ok: true };
  }
  if (act === 'reset') {
    if (actor.role !== 'admin') return { err: '관리자만 할 수 있어요.' };
    const token = await makeResetToken(env, id, 60);
    await adminLog(env, actor.name, '비밀번호 재설정 링크 발급', `#${id} ${u.nick}`);
    return { ok: true, link: `${origin}/reset?token=${token}` };
  }
  if (act === 'logout') {
    await run(env, 'DELETE FROM sessions WHERE user_id = ?1', id);
    await adminLog(env, actor.name, '모든 기기 로그아웃', `#${id} ${u.nick}`);
    return { ok: true };
  }
  if (act === 'delete') {
    if (actor.role !== 'admin') return { err: '관리자만 할 수 있어요.' };
    if (u.role === 'admin') return { err: '관리자 계정은 먼저 역할을 내려 주세요.' };
    await deleteAccount(env, id);
    if (b.posts === true) {
      await run(env, `UPDATE posts SET status = 'deleted', updated = ?2 WHERE user_id = ?1`, id, Date.now());
      await run(env, `UPDATE comments SET status = 'deleted' WHERE user_id = ?1`, id);
    }
    await adminLog(env, actor.name, '회원 탈퇴 처리', `#${id} ${u.nick}`, b.posts === true ? '글·댓글도 삭제' : '글·댓글은 남김');
    clearRankCache();
    return { ok: true };
  }
  return { err: '알 수 없는 작업이에요.' };
}

// ── 게시판 ──
export async function posts(env, q) {
  const page = Math.max(1, Number(q.get('page')) || 1);
  const status = ['ok', 'hidden', 'deleted'].includes(q.get('status')) ? q.get('status') : '';
  const board = boardById[q.get('board')] ? q.get('board') : '';
  const s = String(q.get('q') || '').trim().slice(0, 40);
  const where = ['1 = 1'];
  const args = [];
  if (status) where.push(`p.status = ?${args.push(status)}`);
  else where.push(`p.status != 'deleted'`);
  if (board) where.push(`p.board = ?${args.push(board)}`);
  if (s) where.push(`(p.title LIKE ?${args.push(`%${s.replace(/[%_]/g, '')}%`)} OR p.body LIKE ?${args.length} OR u.nick LIKE ?${args.length})`);
  const rows = await all(env, `SELECT p.id, p.board, p.user_id, p.title, substr(p.body, 1, 140) AS body, p.created, p.views, p.likes, p.comments, p.reports, p.pinned, p.status, u.nick FROM posts p LEFT JOIN users u ON u.id = p.user_id WHERE ${where.join(' AND ')} ORDER BY p.id DESC LIMIT ${PAGE + 1} OFFSET ${(page - 1) * PAGE}`, ...args);
  return { rows: rows.slice(0, PAGE), more: rows.length > PAGE, page };
}
export async function commentsList(env, q) {
  const page = Math.max(1, Number(q.get('page')) || 1);
  const status = ['ok', 'hidden'].includes(q.get('status')) ? q.get('status') : '';
  const rows = await all(env, `SELECT c.id, c.post_id, c.user_id, c.body, c.created, c.reports, c.status, u.nick FROM comments c LEFT JOIN users u ON u.id = c.user_id WHERE ${status ? `c.status = '${status}'` : `c.status != 'deleted'`} ORDER BY c.id DESC LIMIT ${PAGE + 1} OFFSET ${(page - 1) * PAGE}`);
  return { rows: rows.slice(0, PAGE), more: rows.length > PAGE, page };
}
const recount = (env, postId) => run(env, `UPDATE posts SET comments = (SELECT COUNT(*) FROM comments WHERE post_id = ?1 AND status = 'ok') WHERE id = ?1`, postId);

export async function postAction(env, actor, id, b) {
  const p = await one(env, 'SELECT id, title, status, board FROM posts WHERE id = ?1', id);
  if (!p) return { err: '글을 찾지 못했어요.' };
  const act = String(b.action || '');
  const now = Date.now();
  if (act === 'hide') await run(env, `UPDATE posts SET status = 'hidden' WHERE id = ?1`, id);
  else if (act === 'show') await run(env, `UPDATE posts SET status = 'ok', reports = 0 WHERE id = ?1`, id);
  else if (act === 'delete') await run(env, `UPDATE posts SET status = 'deleted', updated = ?2 WHERE id = ?1`, id, now);
  else if (act === 'pin') await run(env, 'UPDATE posts SET pinned = 1 WHERE id = ?1', id);
  else if (act === 'unpin') await run(env, 'UPDATE posts SET pinned = 0 WHERE id = ?1', id);
  else if (act === 'move' && boardById[b.board]) await run(env, 'UPDATE posts SET board = ?2 WHERE id = ?1', id, b.board);
  else return { err: '알 수 없는 작업이에요.' };
  if (['hide', 'show', 'delete'].includes(act)) await run(env, `UPDATE reports SET status = 'done' WHERE kind = 'post' AND target_id = ?1`, id);
  const label = { hide: '글 숨김', show: '글 다시 보이기', delete: '글 삭제', pin: '글 고정', unpin: '글 고정 해제', move: '글 이동' }[act];
  await adminLog(env, actor.name, label, `글 #${id}`, p.title.slice(0, 40) + (act === 'move' ? ` → ${b.board}` : ''));
  return { ok: true };
}
export async function commentAction(env, actor, id, b) {
  const c = await one(env, 'SELECT id, post_id, body FROM comments WHERE id = ?1', id);
  if (!c) return { err: '댓글을 찾지 못했어요.' };
  const act = String(b.action || '');
  const status = { hide: 'hidden', show: 'ok', delete: 'deleted' }[act];
  if (!status) return { err: '알 수 없는 작업이에요.' };
  await run(env, `UPDATE comments SET status = ?2${act === 'show' ? ', reports = 0' : ''} WHERE id = ?1`, id, status);
  await run(env, `UPDATE reports SET status = 'done' WHERE kind = 'comment' AND target_id = ?1`, id);
  await recount(env, c.post_id);
  await adminLog(env, actor.name, { hide: '댓글 숨김', show: '댓글 다시 보이기', delete: '댓글 삭제' }[act], `댓글 #${id}`, c.body.slice(0, 40));
  return { ok: true };
}

// 신고: 대상별로 묶어서 보여 준다
export async function reports(env, q) {
  const status = q.get('status') === 'done' ? 'done' : 'open';
  const rows = await all(env, `SELECT kind, target_id, COUNT(*) AS n, MAX(created) AS last, GROUP_CONCAT(DISTINCT reason) AS reasons FROM reports WHERE status = ?1 GROUP BY kind, target_id ORDER BY last DESC LIMIT 100`, status);
  const out = [];
  for (const r of rows) {
    const t =
      r.kind === 'post'
        ? await one(env, `SELECT p.id, p.title AS text, substr(p.body, 1, 200) AS more, p.status, p.user_id, u.nick, p.id AS post_id FROM posts p LEFT JOIN users u ON u.id = p.user_id WHERE p.id = ?1`, r.target_id)
        : await one(env, `SELECT c.id, c.body AS text, '' AS more, c.status, c.user_id, u.nick, c.post_id FROM comments c LEFT JOIN users u ON u.id = c.user_id WHERE c.id = ?1`, r.target_id);
    out.push({ ...r, target: t });
  }
  return { rows: out };
}
export async function reportAction(env, actor, b) {
  const kind = b.kind === 'comment' ? 'comment' : 'post';
  const id = Number(b.id) || 0;
  if (b.action === 'dismiss') {
    await run(env, `UPDATE reports SET status = 'done' WHERE kind = ?1 AND target_id = ?2`, kind, id);
    const table = kind === 'post' ? 'posts' : 'comments';
    await run(env, `UPDATE ${table} SET reports = 0, status = CASE WHEN status = 'hidden' THEN 'ok' ELSE status END WHERE id = ?1`, id);
    if (kind === 'comment') {
      const c = await one(env, 'SELECT post_id FROM comments WHERE id = ?1', id);
      if (c) await recount(env, c.post_id);
    }
    await adminLog(env, actor.name, '신고 기각', `${kind === 'post' ? '글' : '댓글'} #${id}`);
    return { ok: true };
  }
  return kind === 'post' ? postAction(env, actor, id, { action: b.action }) : commentAction(env, actor, id, { action: b.action });
}

// 공지 쓰기(작성자: 로그인한 운영자, 없으면 운영 계정을 하나 만들어 씀)
export async function writeNotice(env, actor, b) {
  const title = cleanText(b.title, 60);
  const body = String(b.body || '').replace(/\r\n?/g, '\n').trim().slice(0, 3000);
  if (title.length < 2 || body.length < 5) return { err: '제목과 내용을 적어 주세요.' };
  let uid = actor.id || 0;
  if (!uid) {
    const sys = await one(env, `SELECT id FROM users WHERE nick_key = '요즘랭킹 편집부'`);
    if (sys) uid = sys.id;
    else {
      const now = Date.now();
      const r = await run(env, `INSERT INTO users (email, pw, nick, nick_key, av, role, created, last_seen, agreed) VALUES (NULL, NULL, '요즘랭킹 편집부', '요즘랭킹 편집부', 0, 'admin', ?1, ?1, ?1)`, now);
      uid = r.meta.last_row_id;
    }
  }
  const r = await run(env, `INSERT INTO posts (board, user_id, title, body, created, pinned) VALUES ('notice', ?1, ?2, ?3, ?4, ?5)`, uid, title, body, Date.now(), b.pinned ? 1 : 0);
  await adminLog(env, actor.name, '공지 작성', `글 #${r.meta.last_row_id}`, title);
  return { ok: true, id: r.meta.last_row_id };
}

// ── 기록(혼자 하는 게임) ──
export async function scores(env, q) {
  const s = soloById[q.get('game')] || SOLO[0];
  const rows = await all(env, `SELECT s.user_id, s.best, s.tries, s.updated, u.nick, u.status FROM scores s JOIN users u ON u.id = s.user_id WHERE s.game = ?1 ORDER BY s.best ${s.better === 'low' ? 'ASC' : 'DESC'} LIMIT 100`, s.id);
  return { game: s.id, rows };
}
export async function scoreDelete(env, actor, game, uid) {
  if (!soloById[game]) return { err: '놀이를 찾지 못했어요.' };
  await run(env, 'DELETE FROM scores WHERE game = ?1 AND user_id = ?2', game, uid);
  await adminLog(env, actor.name, '기록 삭제', `${soloById[game].name} · 회원 #${uid}`);
  clearRankCache();
  return { ok: true };
}

// ── 설정·관리 기록 ──
export async function settingsGet(env) {
  return getSettings(env, true);
}
export async function settingsSave(env, actor, b) {
  const cur = await getSettings(env, true);
  const next = {};
  if (b.signup != null) next.signup = b.signup === 'off' ? 'off' : 'on';
  if (b.community != null) next.community = b.community === 'off' ? 'off' : 'on';
  if (b.banner != null) next.banner = cleanText(b.banner, 120);
  if (b.submit != null) next.submit = b.submit === 'off' ? 'off' : 'on';
  if (b.note != null) next.note = cleanText(b.note, 160);
  if (b.vote_min != null) next.vote_min = String(Math.max(0, Math.min(1000, Number(b.vote_min) || 0)));
  if (b.react_min != null) next.react_min = String(Math.max(0, Math.min(5000, Number(b.react_min) || 0)));
  if (b.family != null) {
    try {
      const f = b.family ? JSON.parse(b.family) : null;
      next.family = f && typeof f === 'object' ? JSON.stringify(f).slice(0, 4000) : '';
    } catch {
      return { err: '패밀리 설정은 JSON 형식이어야 해요.' };
    }
  }
  if (b.words != null) next.words = String(b.words).split(/[,\n]/).map((w) => cleanText(w, 20)).filter(Boolean).slice(0, 200).join(',');
  for (const [k, v] of Object.entries(next)) {
    if (cur[k] !== v) {
      await setSetting(env, k, v);
      await adminLog(env, actor.name, '설정 변경', k, k === 'words' ? `${v.split(',').filter(Boolean).length}개` : v || '(비움)');
    }
  }
  return { ok: true, settings: await getSettings(env, true) };
}
export async function logList(env, q) {
  const page = Math.max(1, Number(q.get('page')) || 1);
  const rows = await all(env, `SELECT id, actor, action, target, detail, created FROM admin_log ORDER BY id DESC LIMIT ${PAGE + 1} OFFSET ${(page - 1) * PAGE}`);
  return { rows: rows.slice(0, PAGE), more: rows.length > PAGE, page };
}
export { BOARDS, weekStart };
