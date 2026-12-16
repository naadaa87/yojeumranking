// 서버와 주고받기, 로그인 상태, 포인트·뱃지 알림
import { $, $$, esc, toast, sheet, fanfare, buzz } from './util.js';
import { AV_COLORS, LEVELS } from '../../content/levels.mjs';

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    return { error: '인터넷 연결을 확인해 주세요.', status: 0 };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { error: data.error || '잠시 문제가 생겼어요. 다시 시도해 주세요.', status: res.status };
  return data;
}

// ── 로그인 상태 ──
let mePromise = null;
export function me(fresh = false) {
  if (!mePromise || fresh) mePromise = api('/api/me').then((r) => (r.error ? { user: null, providers: {}, signup: true, community: true, banner: '' } : r));
  return mePromise;
}
const waiters = [];
export function onUser(fn) {
  waiters.push(fn);
  me().then((m) => fn(m.user, m));
}
export async function refreshUser() {
  const m = await me(true);
  paintUser(m.user);
  waiters.forEach((fn) => fn(m.user, m));
  return m.user;
}

// ── 아바타·등급 표시 ──
export const avatar = (u, size = 32) =>
  `<span class="av" style="--s:${size}px;background:${AV_COLORS[(u && u.av) % AV_COLORS.length] || AV_COLORS[0]}" aria-hidden="true">${esc(Array.from((u && u.nick) || '?')[0])}</span>`;
export const lvTag = (lv, name) => `<span class="lvtag lv${lv}">Lv.${lv}${name ? ` ${esc(name)}` : ''}</span>`;
export const levelName = (lv) => (LEVELS.find((l) => l.lv === lv) || LEVELS[0]).name;
export function timeAgo(t) {
  const d = Date.now() - t;
  if (d < 60000) return '방금';
  if (d < 3600000) return `${Math.floor(d / 60000)}분 전`;
  if (d < 86400000) return `${Math.floor(d / 3600000)}시간 전`;
  if (d < 7 * 86400000) return `${Math.floor(d / 86400000)}일 전`;
  const k = new Date(t);
  return `${k.getFullYear()}.${String(k.getMonth() + 1).padStart(2, '0')}.${String(k.getDate()).padStart(2, '0')}`;
}

function paintUser(u) {
  $$('[data-user]').forEach((el) => {
    if (u) {
      el.href = '/me';
      el.classList.add('in');
      el.innerHTML = `${avatar(u, 26)}<span class="uc-t"><b>${esc(u.nick)}</b><small>Lv.${u.level.lv} · ${u.points.toLocaleString()}점</small></span>`;
      el.setAttribute('aria-label', `내 정보: ${u.nick}`);
    } else {
      el.href = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;
      el.classList.remove('in');
      el.textContent = '로그인';
    }
  });
  $$('[data-tab-me]').forEach((el) => (el.href = u ? '/me' : '/login'));
}

// ── 포인트·뱃지·등급 알림 ──
const queue = [];
let showing = false;
function nextPop() {
  if (showing || !queue.length) return;
  showing = true;
  const html = queue.shift();
  fanfare();
  buzz([40, 60, 40]);
  const s = sheet(`${html}<button class="btn coral big" data-ok style="margin-top:16px">좋아요</button>`, {
    onClose: () => {
      showing = false;
      setTimeout(nextPop, 200);
    },
  });
  s.el.classList.add('pop-sheet');
  $('[data-ok]', s.el).onclick = () => s.close();
}
export function showReward(r, { quiet = false } = {}) {
  if (!r) return;
  if (r.gained > 0 && !quiet) {
    const first = r.gains[0];
    toast(`+${r.gained}점 ${first ? `· ${first.label}${r.gains.length > 1 ? ` 외 ${r.gains.length - 1}건` : ''}` : ''}`, 2600);
  }
  (r.badges || []).forEach((b) =>
    queue.push(`<div class="pop"><span class="badge t${b.tier} big"><svg class="ico"><use href="#i-${b.icon}"/></svg></span><small>새 뱃지</small><h2>${esc(b.name)}</h2><p>${esc(b.desc)}</p></div>`),
  );
  if (r.levelUp) queue.push(`<div class="pop"><span class="lvup">Lv.${r.levelUp.lv}</span><small>등급이 올랐어요</small><h2>${esc(r.levelUp.name)}</h2><p>지금까지 모은 점수 ${r.points.toLocaleString()}점</p></div>`);
  if (r.gained > 0 || r.levelUp || (r.badges || []).length) {
    refreshUser();
    document.dispatchEvent(new CustomEvent('pan:points'));
  }
  nextPop();
}

// 게임·도구를 열었을 때(로그인한 회원만 서버에 알림)
const played = new Set();
export async function reportPlay(slug) {
  if (!slug || played.has(slug)) return;
  played.add(slug);
  const m = await me();
  if (!m.user) return;
  const r = await api('/api/act', { method: 'POST', body: { k: 'play', slug } });
  showReward(r.reward);
}
// 혼자 하는 게임 기록. 로그인하지 않았으면 이 기기에만 남는다.
export async function reportSolo(game, score) {
  const m = await me();
  if (!m.user) return { guest: true };
  const r = await api('/api/solo', { method: 'POST', body: { game, score } });
  if (r.error) return { error: r.error };
  showReward(r.reward);
  return r.reward || {};
}

export function initMember() {
  me().then(async (m) => {
    paintUser(m.user);
    if (m.banner) {
      const bar = document.createElement('div');
      bar.className = 'site-banner';
      bar.textContent = m.banner;
      const top = $('.top') || $('.app-top');
      if (top) top.after(bar);
    }
    if (m.user && !m.user.attended) {
      const r = await api('/api/act', { method: 'POST', body: { k: 'attend' } });
      if (r.reward) {
        toast(`출석 ${r.reward.streak}일째! +${r.reward.gained}점`, 2800);
        showReward(r.reward, { quiet: true });
      }
    }
  });
}

// 로그인이 필요한 동작 앞에서 부른다. 로그인돼 있으면 true.
export async function needLogin(msg = '로그인하면 점수와 기록이 쌓여요.') {
  const m = await me();
  if (m.user) return true;
  const s = sheet(`<h2>로그인이 필요해요</h2><p>${esc(msg)}</p><div class="btn-row" style="margin-top:14px"><a class="btn coral" href="/login?next=${encodeURIComponent(location.pathname + location.search)}">로그인</a><a class="btn" href="/join">회원가입</a><button class="btn" data-x>닫기</button></div>`);
  $('[data-x]', s.el).onclick = () => s.close();
  return false;
}
