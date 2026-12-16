// 가입·로그인·세션·소셜 로그인(구글, 카카오)
import { cleanText, isBad, looksPersonal } from '../lib/filter.js';
import { one, all, run, getSettings, rateOk, DAY } from './db.js';
import { onJoin } from './points.js';
import { AV_COLORS } from '../../content/levels.mjs';

const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const randomToken = (bytes = 32) => b64(crypto.getRandomValues(new Uint8Array(bytes)));
export async function sha256(s) {
  return b64(await crypto.subtle.digest('SHA-256', enc.encode(s)));
}

// ── 비밀번호: PBKDF2-SHA256 ── (Workers 는 10만 번까지만 허용)
function iterations(env) {
  const n = Number(env.PW_ITERATIONS);
  return Number.isFinite(n) && n >= 20000 && n <= 100000 ? Math.floor(n) : 100000;
}
async function pbkdf2(password, salt, iter) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
}
export async function hashPassword(env, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iter = iterations(env);
  return `pbkdf2$${iter}$${b64(salt)}$${b64(await pbkdf2(password, salt, iter))}`;
}
export async function verifyPassword(password, stored) {
  const m = String(stored || '').split('$');
  if (m.length !== 4 || m[0] !== 'pbkdf2') return false;
  const got = b64(await pbkdf2(password, unb64(m[2]), Number(m[1])));
  if (got.length !== m[3].length) return false;
  let x = 0;
  for (let i = 0; i < got.length; i++) x |= got.charCodeAt(i) ^ m[3].charCodeAt(i);
  return x === 0;
}

// ── 입력 검사 ──
export function checkEmail(email) {
  const e = String(email || '').trim().toLowerCase();
  if (e.length > 100 || !/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(e)) return null;
  return e;
}
export function checkPassword(pw) {
  const p = String(pw || '');
  if (p.length < 8) return '비밀번호는 8자 이상으로 정해 주세요.';
  if (p.length > 72) return '비밀번호는 72자까지 쓸 수 있어요.';
  if (/^(.)\1+$/.test(p)) return '같은 글자만 반복한 비밀번호는 쓸 수 없어요.';
  if (!/[A-Za-z가-힣]/.test(p) || !/\d/.test(p)) return '비밀번호에 글자와 숫자를 함께 넣어 주세요.';
  return '';
}
export const nickKey = (n) => String(n).toLowerCase().replace(/\s+/g, '');
const RESERVED = ['요즘랭킹', '운영자', '관리자', '운영팀', '편집부', 'admin', 'administrator', '탈퇴한회원', '알수없음', 'yojeumranking', 'yojeum'];
export function checkMemberNick(nick) {
  const n = cleanText(nick, 20);
  const len = Array.from(n).length;
  if (len < 2) return '닉네임은 2자 이상으로 써 주세요.';
  if (len > 10) return '닉네임은 10자까지 쓸 수 있어요.';
  if (!/^[가-힣a-zA-Z0-9_]+$/.test(n)) return '닉네임은 한글·영문·숫자로만, 띄어쓰기 없이 써 주세요.';
  if (isBad(n)) return '쓸 수 없는 표현이 들어 있어요.';
  if (looksPersonal(n)) return '전화번호 같은 개인정보는 닉네임에 쓸 수 없어요.';
  if (RESERVED.some((r) => nickKey(n).includes(r))) return '운영자로 오해할 수 있는 닉네임은 쓸 수 없어요.';
  return '';
}

// ── 세션 ──
const COOKIE = 'pan_sid';
const SESSION_DAYS = 30;
export function readCookie(request, name) {
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}
export function cookie(request, name, value, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
export async function startSession(env, request, userId) {
  const token = randomToken();
  const now = Date.now();
  await run(env, 'INSERT INTO sessions (token, user_id, created, expires) VALUES (?1, ?2, ?3, ?4)', await sha256(token), userId, now, now + SESSION_DAYS * DAY);
  return cookie(request, COOKIE, token, SESSION_DAYS * 86400);
}
export async function endSession(env, request) {
  const token = readCookie(request, COOKIE);
  if (token) await run(env, 'DELETE FROM sessions WHERE token = ?1', await sha256(token));
  return cookie(request, COOKIE, '', 0);
}
export async function currentUser(env, request) {
  const token = readCookie(request, COOKIE);
  if (!token || token.length < 20) return null;
  const now = Date.now();
  const u = await one(env, `SELECT u.*, s.expires AS s_expires FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?1 AND s.expires > ?2`, await sha256(token), now);
  if (!u || u.status === 'deleted') return null;
  // 하루에 한 번만 접속 시각 갱신, 만료 2주 전이면 세션 연장
  if (now - u.last_seen > 6 * 3600 * 1000) await run(env, 'UPDATE users SET last_seen = ?2 WHERE id = ?1', u.id, now);
  if (u.s_expires - now < 14 * DAY) await run(env, 'UPDATE sessions SET expires = ?2 WHERE token = ?1', await sha256(token), now + SESSION_DAYS * DAY);
  return u;
}
export const isBanned = (u) => u.status === 'banned' && (u.ban_until === 0 || u.ban_until > Date.now());

export async function clientKey(request) {
  const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || 'local';
  return (await sha256(`pan:${ip}`)).slice(0, 20);
}

// ── 회원 만들기 ──
async function freeNick(env, base) {
  let n = cleanText(base, 10).replace(/[^가-힣a-zA-Z0-9_]/g, '');
  if (Array.from(n).length < 2 || checkMemberNick(n)) n = '요즘러';
  n = Array.from(n).slice(0, 6).join('');
  for (let i = 0; i < 20; i++) {
    const cand = `${n}${1000 + Math.floor(Math.random() * 9000)}`;
    if (!(await one(env, 'SELECT id FROM users WHERE nick_key = ?1', nickKey(cand)))) return cand;
  }
  return `요즘러${Date.now().toString(36)}`;
}
async function createUser(env, { email, pw, nick }) {
  const now = Date.now();
  const av = Math.floor(Math.random() * AV_COLORS.length);
  const r = await run(env, 'INSERT INTO users (email, pw, nick, nick_key, av, created, last_seen, agreed) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6, ?6)', email, pw, nick, nickKey(nick), av, now);
  const user = await one(env, 'SELECT * FROM users WHERE id = ?1', r.meta.last_row_id);
  const reward = await onJoin(env, user);
  return { user: await one(env, 'SELECT * FROM users WHERE id = ?1', user.id), reward };
}

function agreeOk(b) {
  return b && b.age14 === true && b.terms === true && b.privacy === true;
}

export async function join(env, request, b) {
  const st = await getSettings(env);
  if (st.signup !== 'on') return { err: '지금은 새 가입을 받지 않고 있어요.' };
  const ck = await clientKey(request);
  if (!(await rateOk(env, `jointry:${ck}`, 40, 3600 * 1000))) return { err: '가입 시도가 너무 많아요. 한 시간 뒤에 다시 해 주세요.' };
  const email = checkEmail(b.email);
  if (!email) return { err: '이메일 주소를 다시 확인해 주세요.' };
  const pwErr = checkPassword(b.password);
  if (pwErr) return { err: pwErr };
  const nick = cleanText(b.nick, 20);
  const nickErr = checkMemberNick(nick);
  if (nickErr) return { err: nickErr };
  if (!agreeOk(b)) return { err: '만 14세 이상 확인과 약관·개인정보 수집 동의가 필요해요.' };
  if (await one(env, 'SELECT id FROM users WHERE email = ?1', email)) return { err: '이미 가입한 이메일이에요. 로그인해 주세요.' };
  if (await one(env, 'SELECT id FROM users WHERE nick_key = ?1', nickKey(nick))) return { err: '이미 쓰고 있는 닉네임이에요.' };
  // 한 곳에서 계정을 한꺼번에 많이 만드는 것 막기
  if (!(await rateOk(env, `join:${ck}`, 5, 3600 * 1000))) return { err: '같은 곳에서 가입이 너무 많았어요. 한 시간 뒤에 다시 해 주세요.' };
  const { user, reward } = await createUser(env, { email, pw: await hashPassword(env, b.password), nick });
  return { user, reward, setCookie: await startSession(env, request, user.id) };
}

export async function login(env, request, b) {
  const email = checkEmail(b.email);
  const ck = await clientKey(request);
  if (!(await rateOk(env, `login:${ck}`, 20, 600 * 1000)) || (email && !(await rateOk(env, `login:${await sha256(email)}`.slice(0, 40), 8, 600 * 1000)))) {
    return { err: '로그인 시도가 너무 많아요. 10분 뒤에 다시 해 주세요.' };
  }
  const bad = { err: '이메일이나 비밀번호가 맞지 않아요.' };
  if (!email || typeof b.password !== 'string') return bad;
  const u = await one(env, 'SELECT * FROM users WHERE email = ?1', email);
  if (!u || !u.pw || u.status === 'deleted') {
    await pbkdf2(String(b.password).slice(0, 72), new Uint8Array(16), iterations(env)); // 걸리는 시간을 비슷하게
    return bad;
  }
  if (!(await verifyPassword(b.password, u.pw))) return bad;
  if (Number(u.pw.split('$')[1]) !== iterations(env)) await run(env, 'UPDATE users SET pw = ?2 WHERE id = ?1', u.id, await hashPassword(env, b.password));
  return { user: u, setCookie: await startSession(env, request, u.id) };
}

export async function changePassword(env, request, user, b) {
  if (user.pw && !(await verifyPassword(String(b.current || ''), user.pw))) return { err: '지금 쓰는 비밀번호가 맞지 않아요.' };
  const pwErr = checkPassword(b.password);
  if (pwErr) return { err: pwErr };
  await run(env, 'UPDATE users SET pw = ?2 WHERE id = ?1', user.id, await hashPassword(env, b.password));
  // 다른 기기는 모두 로그아웃
  const keep = await sha256(readCookie(request, COOKIE));
  await run(env, 'DELETE FROM sessions WHERE user_id = ?1 AND token != ?2', user.id, keep);
  return { ok: true };
}

// ── 비밀번호 재설정 ──
export async function makeResetToken(env, userId, minutes = 60) {
  const token = randomToken(24);
  await run(env, 'DELETE FROM pw_resets WHERE user_id = ?1', userId);
  await run(env, 'INSERT INTO pw_resets (token, user_id, expires) VALUES (?1, ?2, ?3)', await sha256(token), userId, Date.now() + minutes * 60000);
  return token;
}
export const mailReady = (env) => !!(env.RESEND_API_KEY && env.MAIL_FROM);
export async function forgot(env, request, b) {
  if (!mailReady(env)) return { manual: true };
  if (!(await rateOk(env, `forgot:${await clientKey(request)}`, 5, 3600 * 1000))) return { err: '요청이 너무 많아요. 잠시 뒤에 다시 해 주세요.' };
  const email = checkEmail(b.email);
  if (!email) return { err: '이메일 주소를 다시 확인해 주세요.' };
  const u = await one(env, `SELECT id, pw FROM users WHERE email = ?1 AND status != 'deleted'`, email);
  if (u) {
    const token = await makeResetToken(env, u.id);
    const link = `${new URL(request.url).origin}/reset?token=${token}`;
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [email],
        subject: '[요즘랭킹] 비밀번호 다시 정하기',
        html: `<p>요즘랭킹 비밀번호를 다시 정하는 링크예요. 한 시간 동안만 쓸 수 있어요.</p><p><a href="${link}">${link}</a></p><p>요청한 적이 없다면 이 메일은 무시해 주세요.</p>`,
      }),
    }).catch(() => {});
  }
  return { ok: true }; // 가입 여부는 알려 주지 않는다
}
export async function resetPassword(env, request, b) {
  const token = String(b.token || '');
  if (token.length < 20) return { err: '링크가 올바르지 않아요.' };
  const row = await one(env, 'SELECT user_id FROM pw_resets WHERE token = ?1 AND expires > ?2', await sha256(token), Date.now());
  if (!row) return { err: '링크가 만료됐어요. 다시 요청해 주세요.' };
  const pwErr = checkPassword(b.password);
  if (pwErr) return { err: pwErr };
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET pw = ?2 WHERE id = ?1').bind(row.user_id, await hashPassword(env, b.password)),
    env.DB.prepare('DELETE FROM pw_resets WHERE user_id = ?1').bind(row.user_id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(row.user_id),
  ]);
  return { ok: true };
}

// ── 소셜 로그인 ──
export const PROVIDERS = {
  google: {
    label: '구글',
    ready: (env) => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    authUrl: (env, redirect, state) =>
      `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: redirect, response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' })}`,
    async profile(env, redirect, code) {
      const tr = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: redirect, grant_type: 'authorization_code' }),
      });
      const tok = await tr.json().catch(() => ({}));
      if (!tr.ok || !tok.access_token) return null;
      const ur = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: `Bearer ${tok.access_token}` } });
      const u = await ur.json().catch(() => ({}));
      if (!ur.ok || !u.sub) return null;
      return { pid: String(u.sub), email: u.email_verified ? String(u.email || '') : '', name: String(u.given_name || u.name || '') };
    },
  },
  kakao: {
    label: '카카오',
    ready: (env) => !!env.KAKAO_REST_KEY,
    authUrl: (env, redirect, state) => `https://kauth.kakao.com/oauth/authorize?${new URLSearchParams({ client_id: env.KAKAO_REST_KEY, redirect_uri: redirect, response_type: 'code', state })}`,
    async profile(env, redirect, code) {
      const body = new URLSearchParams({ grant_type: 'authorization_code', client_id: env.KAKAO_REST_KEY, redirect_uri: redirect, code });
      if (env.KAKAO_CLIENT_SECRET) body.set('client_secret', env.KAKAO_CLIENT_SECRET);
      const tr = await fetch('https://kauth.kakao.com/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded;charset=utf-8' }, body });
      const tok = await tr.json().catch(() => ({}));
      if (!tr.ok || !tok.access_token) return null;
      const ur = await fetch('https://kapi.kakao.com/v2/user/me', { headers: { authorization: `Bearer ${tok.access_token}` } });
      const u = await ur.json().catch(() => ({}));
      if (!ur.ok || !u.id) return null;
      const acc = u.kakao_account || {};
      return { pid: String(u.id), email: acc.is_email_valid && acc.is_email_verified ? String(acc.email || '') : '', name: String((acc.profile && acc.profile.nickname) || (u.properties && u.properties.nickname) || '') };
    },
  },
};
export const providersOn = (env) => Object.fromEntries(Object.entries(PROVIDERS).map(([k, p]) => [k, p.ready(env)]));
const safeNext = (n) => (typeof n === 'string' && /^\/[A-Za-z0-9\-_/?=&%.]*$/.test(n) && !n.startsWith('//') ? n : '/me');

// /auth/google, /auth/kakao → 제공자 로그인 화면으로
export async function oauthStart(env, request, name) {
  const p = PROVIDERS[name];
  const url = new URL(request.url);
  if (!p || !p.ready(env)) return Response.redirect(`${url.origin}/login?err=provider`, 302);
  const state = randomToken(18);
  const next = safeNext(url.searchParams.get('next'));
  const res = new Response(null, { status: 302, headers: { location: p.authUrl(env, `${url.origin}/auth/${name}/callback`, state) } });
  res.headers.append('set-cookie', cookie(request, 'pan_oauth', `${state}|${next}`, 600));
  return res;
}

// /auth/:name/callback
export async function oauthCallback(env, request, name) {
  const p = PROVIDERS[name];
  const url = new URL(request.url);
  const fail = (code) => {
    const r = new Response(null, { status: 302, headers: { location: `${url.origin}/login?err=${code}` } });
    r.headers.append('set-cookie', cookie(request, 'pan_oauth', '', 0));
    return r;
  };
  if (!p || !p.ready(env)) return fail('provider');
  const [state, next] = readCookie(request, 'pan_oauth').split('|');
  const code = url.searchParams.get('code');
  if (url.searchParams.get('error')) return fail('cancel');
  if (!code || !state || state !== url.searchParams.get('state')) return fail('state');
  const prof = await p.profile(env, `${url.origin}/auth/${name}/callback`, code).catch(() => null);
  if (!prof) return fail('oauth');

  const ident = await one(env, 'SELECT user_id FROM identities WHERE provider = ?1 AND pid = ?2', name, prof.pid);
  if (ident) {
    const u = await one(env, 'SELECT id, status FROM users WHERE id = ?1', ident.user_id);
    if (!u || u.status === 'deleted') return fail('gone');
    const res = new Response(null, { status: 302, headers: { location: `${url.origin}${safeNext(next)}` } });
    res.headers.append('set-cookie', await startSession(env, request, u.id));
    res.headers.append('set-cookie', cookie(request, 'pan_oauth', '', 0));
    return res;
  }
  // 처음 온 사람: 닉네임과 동의를 받은 뒤에 계정을 만든다
  const st = await getSettings(env);
  if (st.signup !== 'on') return fail('closed');
  const token = randomToken(24);
  await run(env, 'INSERT INTO pending_social (token, provider, pid, email, name, expires) VALUES (?1, ?2, ?3, ?4, ?5, ?6)', await sha256(token), name, prof.pid, prof.email, cleanText(prof.name, 20), Date.now() + 20 * 60000);
  const res = new Response(null, { status: 302, headers: { location: `${url.origin}/join?social=${name}&next=${encodeURIComponent(safeNext(next))}` } });
  res.headers.append('set-cookie', cookie(request, 'pan_pending', token, 1200));
  res.headers.append('set-cookie', cookie(request, 'pan_oauth', '', 0));
  return res;
}

export async function pendingSocial(env, request) {
  const token = readCookie(request, 'pan_pending');
  if (!token) return null;
  const row = await one(env, 'SELECT provider, pid, email, name FROM pending_social WHERE token = ?1 AND expires > ?2', await sha256(token), Date.now());
  if (!row) return null;
  return { ...row, suggest: await freeNick(env, row.name) };
}

export async function socialJoin(env, request, b) {
  const pend = await pendingSocial(env, request);
  if (!pend) return { err: '시간이 지나 다시 시작해야 해요. 로그인 화면에서 한 번 더 눌러 주세요.' };
  const nick = cleanText(b.nick, 20);
  const nickErr = checkMemberNick(nick);
  if (nickErr) return { err: nickErr };
  if (!agreeOk(b)) return { err: '만 14세 이상 확인과 약관·개인정보 수집 동의가 필요해요.' };
  if (await one(env, 'SELECT id FROM users WHERE nick_key = ?1', nickKey(nick))) return { err: '이미 쓰고 있는 닉네임이에요.' };
  if (await one(env, 'SELECT user_id FROM identities WHERE provider = ?1 AND pid = ?2', pend.provider, pend.pid)) return { err: '이미 가입한 계정이에요. 로그인해 주세요.' };
  if (!(await rateOk(env, `join:${await clientKey(request)}`, 5, 3600 * 1000))) return { err: '같은 곳에서 가입이 너무 많았어요. 한 시간 뒤에 다시 해 주세요.' };
  // 소셜 계정의 이메일은 로그인 ID로 쓰지 않는다(다른 사람이 같은 주소로 먼저 가입했을 수 있어서)
  const { user, reward } = await createUser(env, { email: null, pw: null, nick });
  await run(env, 'INSERT INTO identities (provider, pid, user_id, email, created) VALUES (?1, ?2, ?3, ?4, ?5)', pend.provider, pend.pid, user.id, pend.email || '', Date.now());
  await run(env, 'DELETE FROM pending_social WHERE token = ?1', await sha256(readCookie(request, 'pan_pending')));
  return { user, reward, setCookie: await startSession(env, request, user.id), clearPending: cookie(request, 'pan_pending', '', 0) };
}

// ── 프로필 고치기·탈퇴 ──
export async function updateProfile(env, user, b) {
  const sets = [];
  const args = [user.id];
  if (typeof b.nick === 'string' && cleanText(b.nick, 20) !== user.nick) {
    const nick = cleanText(b.nick, 20);
    const err = checkMemberNick(nick);
    if (err) return { err };
    const other = await one(env, 'SELECT id FROM users WHERE nick_key = ?1 AND id != ?2', nickKey(nick), user.id);
    if (other) return { err: '이미 쓰고 있는 닉네임이에요.' };
    const day = new Date().toISOString().slice(0, 7);
    if (!(await rateOk(env, `nick:${user.id}:${day}`, 2, 31 * DAY))) return { err: '닉네임은 한 달에 두 번까지 바꿀 수 있어요.' };
    args.push(nick, nickKey(nick));
    sets.push(`nick = ?${args.length - 1}`, `nick_key = ?${args.length}`);
  }
  if (b.av != null) {
    const av = Math.max(0, Math.min(AV_COLORS.length - 1, Number(b.av) | 0));
    args.push(av);
    sets.push(`av = ?${args.length}`);
  }
  let bioSet = false;
  if (typeof b.bio === 'string') {
    const bio = cleanText(b.bio, 60);
    if (isBad(bio)) return { err: '소개에 쓸 수 없는 표현이 들어 있어요.' };
    if (looksPersonal(bio)) return { err: '전화번호나 이메일은 소개에 쓸 수 없어요.' };
    args.push(bio);
    sets.push(`bio = ?${args.length}`);
    bioSet = bio.length >= 2;
  }
  if (sets.length) await run(env, `UPDATE users SET ${sets.join(', ')} WHERE id = ?1`, ...args);
  return { ok: true, bioSet };
}

// 탈퇴: 개인정보와 활동 기록은 지우고, 쓴 글·댓글은 '탈퇴한 회원' 이름으로 남긴다.
export async function deleteAccount(env, userId) {
  const gone = `탈퇴${userId}_${Date.now().toString(36)}`;
  await env.DB.batch([
    env.DB.prepare(`UPDATE users SET email = NULL, pw = NULL, nick = '탈퇴한 회원', nick_key = ?2, bio = '', status = 'deleted', points = 0, streak = 0, best_streak = 0, last_attend = '' WHERE id = ?1`).bind(userId, gone),
    env.DB.prepare('DELETE FROM identities WHERE user_id = ?1').bind(userId),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(userId),
    env.DB.prepare('DELETE FROM pw_resets WHERE user_id = ?1').bind(userId),
    env.DB.prepare('DELETE FROM point_log WHERE user_id = ?1').bind(userId),
    env.DB.prepare('DELETE FROM activity WHERE user_id = ?1').bind(userId),
    env.DB.prepare('DELETE FROM user_counts WHERE user_id = ?1').bind(userId),
    env.DB.prepare('DELETE FROM rk_saves WHERE uid = ?1').bind(userId),
    env.DB.prepare(`UPDATE rk_notes SET status = 'deleted' WHERE uid = ?1`).bind(userId),
    env.DB.prepare('DELETE FROM user_badges WHERE user_id = ?1').bind(userId),
    env.DB.prepare('DELETE FROM scores WHERE user_id = ?1').bind(userId),
    env.DB.prepare('DELETE FROM poll_votes WHERE uid = ?1').bind(userId),
    env.DB.prepare('DELETE FROM rk_preds WHERE uid = ?1').bind(userId),
    env.DB.prepare('DELETE FROM post_likes WHERE user_id = ?1').bind(userId),
    env.DB.prepare('DELETE FROM reports WHERE user_id = ?1').bind(userId),
  ]);
}
export { all };
