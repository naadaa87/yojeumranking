// 커뮤니티: 게시판, 글, 댓글, 좋아요, 신고
import { isBad, looksPersonal, normalize } from '../lib/filter.js';
import { BOARDS, boardById, levelOf } from '../../content/levels.mjs';
import { one, all, run, getSettings, DAY } from './db.js';
import { onPost, onComment, onLike } from './points.js';
import { isBanned } from './auth.js';

const PAGE = 20;
// 글에 붙이는 순위 항목(slug). 실제로 있는 항목만 받는다.
async function itemOk(env, slug) {
  const s = String(slug || '');
  if (!/^[a-z0-9-]{2,60}$/.test(s)) return '';
  const r = await one(env, `SELECT slug FROM rk_items WHERE slug = ?1 AND status = 'live'`, s);
  return r ? s : '';
}
const HIDE_AT = 5; // 서로 다른 회원 5명이 신고하면 운영자 확인 전까지 가려 둔다

// 글은 꾸밈 없이 글자만 받는다(줄바꿈은 살림). 화면에서 그대로 글자로만 보여 준다.
function tidy(s, max) {
  return String(s ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u2028-\u202e\ufeff]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim()
    .slice(0, max);
}
async function textProblem(env, ...texts) {
  const st = await getSettings(env);
  const extra = st.words.split(',').map((w) => normalize(w)).filter(Boolean);
  for (const t of texts) {
    if (isBad(t)) return '쓸 수 없는 표현이 들어 있어요. 표현을 조금 바꿔 주세요.';
    const n = normalize(t);
    if (extra.some((w) => n.includes(w))) return '쓸 수 없는 표현이 들어 있어요. 표현을 조금 바꿔 주세요.';
    if (looksPersonal(t)) return '전화번호나 이메일 같은 연락처는 올릴 수 없어요.';
  }
  return '';
}
async function canWrite(env, user) {
  if (!user) return '로그인하고 이용해 주세요.';
  if (isBanned(user)) return user.ban_until ? `글쓰기가 ${new Date(user.ban_until + 9 * 3600 * 1000).toISOString().slice(0, 10)}까지 제한됐어요.` : '글쓰기가 제한된 계정이에요.';
  const st = await getSettings(env);
  if (st.community !== 'on' && user.role === 'user') return '지금은 커뮤니티 글쓰기를 잠시 닫아 두었어요.';
  return '';
}
const isStaff = (u) => !!u && (u.role === 'admin' || u.role === 'mod');
const authorOf = (r) => ({ id: r.user_id, nick: r.nick || '탈퇴한 회원', av: r.av || 0, lv: levelOf(r.points || 0).lv, lvName: levelOf(r.points || 0).name, role: r.role === 'admin' || r.role === 'mod' ? 'staff' : '' });
const listRow = (r) => ({ id: r.id, board: r.board, title: r.title, game: r.game, created: r.created, views: r.views, likes: r.likes, comments: r.comments, pinned: r.pinned, author: authorOf(r) });

export async function listPosts(env, q) {
  const board = boardById[q.get('board')] ? q.get('board') : '';
  const sort = q.get('sort') === 'hot' ? 'hot' : 'new';
  const page = Math.max(1, Math.min(200, Number(q.get('page')) || 1));
  const search = String(q.get('q') || '').trim().slice(0, 30);
  const game = await itemOk(env, q.get('game'));
  const mine = Number(q.get('user')) || 0;
  const where = [`p.status = 'ok'`];
  const args = [];
  if (board) where.push(`p.board = ?${args.push(board)}`);
  if (game) where.push(`p.game = ?${args.push(game)}`);
  if (mine) where.push(`p.user_id = ?${args.push(mine)}`);
  if (search) where.push(`(p.title LIKE ?${args.push(`%${search.replace(/[%_]/g, '')}%`)} OR p.body LIKE ?${args.length})`);
  const plain = !board && !search && !game && !mine;
  if (plain) where.push(`p.board != 'notice'`); // 전체 보기에서는 공지를 맨 위에 따로 보여 준다
  if (sort === 'hot') where.push(`p.created > ?${args.push(Date.now() - 30 * DAY)}`);
  const order = sort === 'hot' ? 'p.likes * 3 + p.comments * 2 + p.views / 20 DESC, p.created DESC' : `${board ? 'p.pinned DESC, ' : ''}p.created DESC`;
  const sql = `SELECT p.id, p.board, p.user_id, p.title, p.game, p.created, p.views, p.likes, p.comments, p.pinned, u.nick, u.av, u.points, u.role FROM posts p LEFT JOIN users u ON u.id = p.user_id WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ${PAGE + 1} OFFSET ${(page - 1) * PAGE}`;
  const rows = await all(env, sql, ...args);
  const out = { posts: rows.slice(0, PAGE).map(listRow), more: rows.length > PAGE, page };
  if (page === 1 && plain) {
    const notice = await all(env, `SELECT p.id, p.board, p.user_id, p.title, p.game, p.created, p.views, p.likes, p.comments, p.pinned, u.nick, u.av, u.points, u.role FROM posts p LEFT JOIN users u ON u.id = p.user_id WHERE p.status = 'ok' AND p.board = 'notice' ORDER BY p.pinned DESC, p.created DESC LIMIT 2`);
    out.notices = notice.map(listRow);
  }
  return out;
}

export async function getPost(env, user, id, countView) {
  const p = await one(env, `SELECT p.*, u.nick, u.av, u.points, u.role FROM posts p LEFT JOIN users u ON u.id = p.user_id WHERE p.id = ?1`, id);
  if (!p || p.status === 'deleted') return null;
  const staff = isStaff(user);
  const own = !!user && user.id === p.user_id;
  if (p.status !== 'ok' && !staff && !own) return null;
  if (countView && !own) await run(env, 'UPDATE posts SET views = views + 1 WHERE id = ?1', id);
  const rows = await all(env, `SELECT c.id, c.user_id, c.body, c.created, c.status, u.nick, u.av, u.points, u.role FROM comments c LEFT JOIN users u ON u.id = c.user_id WHERE c.post_id = ?1 AND c.status != 'deleted' ORDER BY c.id LIMIT 300`, id);
  const liked = user ? !!(await one(env, 'SELECT 1 AS x FROM post_likes WHERE post_id = ?1 AND user_id = ?2', id, user.id)) : false;
  return {
    post: { ...listRow(p), body: p.body, updated: p.updated, status: p.status, liked, mine: own, canEdit: own, canDelete: own || staff },
    comments: rows.map((c) => ({ id: c.id, body: c.status === 'ok' || staff ? c.body : '', hidden: c.status !== 'ok', created: c.created, author: authorOf(c), mine: !!user && user.id === c.user_id, canDelete: (!!user && user.id === c.user_id) || staff })),
  };
}

export async function savePost(env, user, b, id = 0) {
  const no = await canWrite(env, user);
  if (no) return { err: no, status: user ? 403 : 401 };
  const board = boardById[b.board];
  if (!board) return { err: '게시판을 골라 주세요.' };
  if (board.admin && !isStaff(user)) return { err: '공지는 운영자만 쓸 수 있어요.', status: 403 };
  if (board.minLv && levelOf(user.points).lv < board.minLv && !isStaff(user)) return { err: `이 게시판은 Lv.${board.minLv}부터 쓸 수 있어요. 투표와 한줄평으로 점수를 모아 보세요.`, status: 403 };
  const title = tidy(b.title, 60).replace(/\n/g, ' ');
  const body = tidy(b.body, 3000);
  if (Array.from(title).length < 2) return { err: '제목을 2자 이상 적어 주세요.' };
  if (Array.from(body).length < 5) return { err: '내용을 5자 이상 적어 주세요.' };
  const bad = await textProblem(env, title, body);
  if (bad) return { err: bad };
  const game = await itemOk(env, b.game);
  const now = Date.now();
  if (id) {
    const p = await one(env, 'SELECT user_id, status FROM posts WHERE id = ?1', id);
    if (!p || p.status === 'deleted') return { err: '글을 찾지 못했어요.', status: 404 };
    if (p.user_id !== user.id) return { err: '내가 쓴 글만 고칠 수 있어요.', status: 403 };
    await run(env, 'UPDATE posts SET board = ?2, title = ?3, body = ?4, game = ?5, updated = ?6 WHERE id = ?1', id, board.id, title, body, game, now);
    return { id };
  }
  const last = await one(env, 'SELECT created FROM posts WHERE user_id = ?1 ORDER BY id DESC LIMIT 1', user.id);
  if (last && now - last.created < 30000) return { err: '글은 30초에 하나씩 쓸 수 있어요.', status: 429 };
  const today = await one(env, 'SELECT COUNT(*) AS c FROM posts WHERE user_id = ?1 AND created > ?2', user.id, now - DAY);
  if (today && today.c >= 20 && !isStaff(user)) return { err: '하루에 쓸 수 있는 글 수를 넘었어요.', status: 429 };
  const r = await run(env, 'INSERT INTO posts (board, user_id, title, body, game, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6)', board.id, user.id, title, body, game, now);
  const newId = r.meta.last_row_id;
  const reward = board.admin ? null : await onPost(env, user, newId);
  return { id: newId, reward };
}

export async function deletePost(env, user, id) {
  if (!user) return { err: '로그인하고 이용해 주세요.', status: 401 };
  const p = await one(env, 'SELECT user_id, status FROM posts WHERE id = ?1', id);
  if (!p || p.status === 'deleted') return { err: '글을 찾지 못했어요.', status: 404 };
  if (p.user_id !== user.id && !isStaff(user)) return { err: '내가 쓴 글만 지울 수 있어요.', status: 403 };
  await run(env, `UPDATE posts SET status = 'deleted', updated = ?2 WHERE id = ?1`, id, Date.now());
  return { ok: true };
}

export async function addComment(env, user, postId, b) {
  const no = await canWrite(env, user);
  if (no) return { err: no, status: user ? 403 : 401 };
  const p = await one(env, `SELECT id FROM posts WHERE id = ?1 AND status = 'ok'`, postId);
  if (!p) return { err: '글을 찾지 못했어요.', status: 404 };
  const body = tidy(b.body, 500);
  if (!body) return { err: '댓글 내용을 적어 주세요.' };
  const bad = await textProblem(env, body);
  if (bad) return { err: bad };
  const now = Date.now();
  const last = await one(env, 'SELECT created FROM comments WHERE user_id = ?1 ORDER BY id DESC LIMIT 1', user.id);
  if (last && now - last.created < 8000) return { err: '댓글은 조금 천천히 써 주세요.', status: 429 };
  const r = await run(env, 'INSERT INTO comments (post_id, user_id, body, created) VALUES (?1, ?2, ?3, ?4)', postId, user.id, body, now);
  await run(env, `UPDATE posts SET comments = (SELECT COUNT(*) FROM comments WHERE post_id = ?1 AND status = 'ok') WHERE id = ?1`, postId);
  const reward = await onComment(env, user, r.meta.last_row_id);
  return { id: r.meta.last_row_id, reward };
}

export async function deleteComment(env, user, id) {
  if (!user) return { err: '로그인하고 이용해 주세요.', status: 401 };
  const c = await one(env, 'SELECT user_id, post_id, status FROM comments WHERE id = ?1', id);
  if (!c || c.status === 'deleted') return { err: '댓글을 찾지 못했어요.', status: 404 };
  if (c.user_id !== user.id && !isStaff(user)) return { err: '내가 쓴 댓글만 지울 수 있어요.', status: 403 };
  await run(env, `UPDATE comments SET status = 'deleted' WHERE id = ?1`, id);
  await run(env, `UPDATE posts SET comments = (SELECT COUNT(*) FROM comments WHERE post_id = ?1 AND status = 'ok') WHERE id = ?1`, c.post_id);
  return { ok: true };
}

export async function toggleLike(env, user, postId) {
  if (!user) return { err: '로그인하고 이용해 주세요.', status: 401 };
  const p = await one(env, `SELECT id, user_id FROM posts WHERE id = ?1 AND status = 'ok'`, postId);
  if (!p) return { err: '글을 찾지 못했어요.', status: 404 };
  if (p.user_id === user.id) return { err: '내 글에는 좋아요를 누를 수 없어요.' };
  const has = await one(env, 'SELECT 1 AS x FROM post_likes WHERE post_id = ?1 AND user_id = ?2', postId, user.id);
  let reward = null;
  if (has) await run(env, 'DELETE FROM post_likes WHERE post_id = ?1 AND user_id = ?2', postId, user.id);
  else {
    await run(env, 'INSERT OR IGNORE INTO post_likes (post_id, user_id, created) VALUES (?1, ?2, ?3)', postId, user.id, Date.now());
    reward = await onLike(env, user, postId, p.user_id);
  }
  await run(env, 'UPDATE posts SET likes = (SELECT COUNT(*) FROM post_likes WHERE post_id = ?1) WHERE id = ?1', postId);
  const n = await one(env, 'SELECT likes FROM posts WHERE id = ?1', postId);
  return { liked: !has, likes: n ? n.likes : 0, reward };
}

const REASONS = ['욕설·비방', '음란·선정', '광고·도배', '개인정보 노출', '과음·위험 행동 조장', '기타'];
export async function report(env, user, b) {
  if (!user) return { err: '로그인하고 이용해 주세요.', status: 401 };
  const kind = b.kind === 'comment' ? 'comment' : 'post';
  const id = Number(b.id) || 0;
  const reason = REASONS.includes(b.reason) ? b.reason : '기타';
  const table = kind === 'post' ? 'posts' : 'comments';
  const t = await one(env, `SELECT id, user_id FROM ${table} WHERE id = ?1 AND status != 'deleted'`, id);
  if (!t) return { err: '대상을 찾지 못했어요.', status: 404 };
  if (t.user_id === user.id) return { err: '내가 쓴 글은 신고할 수 없어요.' };
  const today = await one(env, 'SELECT COUNT(*) AS c FROM reports WHERE user_id = ?1 AND created > ?2', user.id, Date.now() - DAY);
  if (today && today.c >= 20) return { err: '하루에 할 수 있는 신고 수를 넘었어요.', status: 429 };
  const r = await run(env, 'INSERT OR IGNORE INTO reports (kind, target_id, user_id, reason, created) VALUES (?1, ?2, ?3, ?4, ?5)', kind, id, user.id, reason, Date.now());
  if (!r.meta.changes) return { ok: true, dup: true };
  const c = await one(env, `SELECT COUNT(*) AS c FROM reports WHERE kind = ?1 AND target_id = ?2`, kind, id);
  const n = c ? c.c : 1;
  await run(env, `UPDATE ${table} SET reports = ?2${n >= HIDE_AT ? `, status = CASE WHEN status = 'ok' THEN 'hidden' ELSE status END` : ''} WHERE id = ?1`, id, n);
  if (kind === 'comment' && n >= HIDE_AT) {
    const cm = await one(env, 'SELECT post_id FROM comments WHERE id = ?1', id);
    if (cm) await run(env, `UPDATE posts SET comments = (SELECT COUNT(*) FROM comments WHERE post_id = ?1 AND status = 'ok') WHERE id = ?1`, cm.post_id);
  }
  return { ok: true };
}

// 첫 화면·게임 상세에 보여 줄 최근 글 몇 개
export async function recentPosts(env, { game = '', limit = 5 } = {}) {
  const rows = game
    ? await all(env, `SELECT p.id, p.board, p.user_id, p.title, p.game, p.created, p.views, p.likes, p.comments, p.pinned, u.nick, u.av, u.points, u.role FROM posts p LEFT JOIN users u ON u.id = p.user_id WHERE p.status = 'ok' AND p.game = ?1 ORDER BY p.created DESC LIMIT ?2`, game, limit)
    : await all(env, `SELECT p.id, p.board, p.user_id, p.title, p.game, p.created, p.views, p.likes, p.comments, p.pinned, u.nick, u.av, u.points, u.role FROM posts p LEFT JOIN users u ON u.id = p.user_id WHERE p.status = 'ok' AND p.board != 'notice' ORDER BY p.created DESC LIMIT ?1`, limit);
  return rows.map(listRow);
}
export { BOARDS, REASONS };
