// 커뮤니티 화면: 목록, 글 보기, 글쓰기
import { $, $$, esc, toast, sheet, pageData } from './util.js';
import { api, me, avatar, showReward, timeAgo, needLogin } from './api.js';
import { BOARDS, boardById, BADGES } from '../../content/levels.mjs';

const q = () => new URLSearchParams(location.search);
const staffTag = (a) => (a.role === 'staff' ? '<span class="staff">운영</span>' : '');
const author = (a, t) => `<span class="by">${avatar(a, 22)}<button type="button" class="nick" data-u="${a.id}">${esc(a.nick)}</button>${staffTag(a)}<small>Lv.${a.lv}</small>${t ? `<small>· ${timeAgo(t)}</small>` : ''}</span>`;
// 글자만 보여 주되 줄바꿈과 주소는 살린다
function rich(text) {
  return esc(text)
    .replace(/(https?:\/\/[^\s<]+)/g, (u) => `<a href="${u}" target="_blank" rel="noopener nofollow ugc">${u}</a>`)
    .replace(/\n/g, '<br>');
}
const gameName = (slug) => {
  const g = (pageData().games || []).find((x) => (Array.isArray(x) ? x[0] : x.s) === slug);
  return g ? (Array.isArray(g) ? g[1] : g.n) : '';
};
function postRow(p, showBoard) {
  return `<li class="post-row${p.pinned ? ' pin' : ''}"><a href="/community/${p.id}">
    <span class="pt">${p.pinned ? '<span class="pill coral">고정</span>' : ''}${showBoard ? `<span class="pill">${esc((boardById[p.board] || {}).name || '')}</span>` : ''}<b>${esc(p.title)}</b>${p.comments ? `<em>[${p.comments}]</em>` : ''}</span>
    <span class="pm">${avatar(p.author, 18)}<span>${esc(p.author.nick)}</span><span>· ${timeAgo(p.created)}</span><span>· 조회 ${p.views}</span>${p.likes ? `<span class="lk">♥ ${p.likes}</span>` : ''}${p.game && gameName(p.game) ? `<span class="pg">#${esc(gameName(p.game))}</span>` : ''}</span>
  </a></li>`;
}

async function userSheet(id) {
  const r = await api(`/api/users/${id}`);
  if (r.error) return toast(r.error);
  const owned = BADGES.filter((b) => r.badges.includes(b.id));
  const s = sheet(`<div class="pop">${avatar(r, 56)}<h2 style="margin-top:8px">${esc(r.nick)}</h2><small>Lv.${r.lv} ${esc(r.lvName)} · ${r.points.toLocaleString()}점</small>
    <p>${r.bio ? esc(r.bio) : '<span class="muted">소개가 아직 없어요.</span>'}</p>
    <div class="mini-badges">${owned.map((b) => `<span class="badge t${b.tier}" title="${esc(b.name)}"><svg class="ico"><use href="#i-${b.icon}"/></svg></span>`).join('') || '<span class="muted">뱃지가 아직 없어요.</span>'}</div></div>
    <div class="btn-row" style="margin-top:14px"><a class="btn" href="/community?user=${r.id}">쓴 글 ${r.posts}개 보기</a><button class="btn" data-x>닫기</button></div>`);
  s.el.classList.add('pop-sheet');
  $('[data-x]', s.el).onclick = () => s.close();
}
function bindUsers(root) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-u]');
    if (b && Number(b.dataset.u)) {
      e.preventDefault();
      userSheet(b.dataset.u);
    }
  });
}

// ── 목록 ──
export async function initCommunity() {
  const root = $('#com');
  const p = q();
  const st = { board: boardById[p.get('board')] ? p.get('board') : '', sort: p.get('sort') === 'hot' ? 'hot' : 'new', q: p.get('q') || '', page: Math.max(1, Number(p.get('page')) || 1), user: p.get('user') || '', game: p.get('game') || '' };
  const url = () => {
    const u = new URLSearchParams();
    Object.entries(st).forEach(([k, v]) => v && !(k === 'page' && v === 1) && !(k === 'sort' && v === 'new') && u.set(k, v));
    return `/community${u.toString() ? `?${u}` : ''}`;
  };
  root.innerHTML = `
    <nav class="btabs" id="bt"><a href="/community" data-b=""${st.board ? '' : ' aria-current="page"'}>전체</a>${BOARDS.map((b) => `<a href="/community?board=${b.id}" data-b="${b.id}"${st.board === b.id ? ' aria-current="page"' : ''}>${esc(b.name)}</a>`).join('')}</nav>
    <p class="bdesc" id="bdesc"></p>
    <div class="com-bar">
      <div class="seg" id="sort" style="width:150px"><button data-v="new" aria-pressed="${st.sort === 'new'}">최신</button><button data-v="hot" aria-pressed="${st.sort === 'hot'}">인기</button></div>
      <form id="sf" class="com-search" role="search"><input class="inp" id="sq" type="search" placeholder="제목·내용 검색" value="${esc(st.q)}" maxlength="30" aria-label="검색어"><button class="btn sm" type="submit">검색</button></form>
      <a class="btn coral" id="write" href="/community/write${st.board && !boardById[st.board].admin ? `?board=${st.board}` : ''}">글쓰기</a>
    </div>
    <div id="filter-note"></div>
    <ul class="post-list" id="list"><li class="muted" style="padding:20px">불러오는 중이에요…</li></ul>
    <div class="pager" id="pager"></div>`;
  async function load() {
    history.replaceState(null, '', url());
    $('#bdesc', root).textContent = st.board ? boardById[st.board].desc : '요즘 유행 이야기를 나누는 곳이에요. 서로 존중하는 말로 써 주세요.';
    const note = [];
    if (st.user) note.push('한 회원이 쓴 글만 보고 있어요.');
    if (st.game && gameName(st.game)) note.push(`#${gameName(st.game)} 글만 보고 있어요.`);
    if (st.q) note.push(`‘${st.q}’ 검색 결과예요.`);
    $('#filter-note', root).innerHTML = note.length ? `<p class="hint">${esc(note.join(' '))} <a href="/community">전체 보기</a></p>` : '';
    const u = new URLSearchParams();
    ['board', 'sort', 'q', 'page', 'user', 'game'].forEach((k) => st[k] && u.set(k, st[k]));
    const r = await api(`/api/community/posts?${u}`);
    const list = $('#list', root);
    if (r.error) return (list.innerHTML = `<li class="muted" style="padding:20px">${esc(r.error)}</li>`);
    const notices = (r.notices || []).map((x) => postRow({ ...x, pinned: 1 }, true)).join('');
    list.innerHTML = notices + (r.posts.length ? r.posts.map((x) => postRow(x, !st.board)).join('') : `<li class="muted" style="padding:28px 20px;text-align:center">아직 글이 없어요. 첫 글을 남겨 보세요.</li>`);
    $('#pager', root).innerHTML = `${st.page > 1 ? '<button class="btn sm" data-p="-1">‹ 이전</button>' : ''}<span>${st.page}쪽</span>${r.more ? '<button class="btn sm" data-p="1">다음 ›</button>' : ''}`;
  }
  $('#bt', root).onclick = (e) => {
    const a = e.target.closest('[data-b]');
    if (!a) return;
    e.preventDefault();
    Object.assign(st, { board: a.dataset.b, page: 1, user: '', game: '' });
    $$('[data-b]', root).forEach((x) => (x === a ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current')));
    $('#write', root).href = `/community/write${st.board && !boardById[st.board].admin ? `?board=${st.board}` : ''}`;
    load();
  };
  $('#sort', root).onclick = (e) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    st.sort = b.dataset.v;
    st.page = 1;
    $$('#sort [data-v]', root).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    load();
  };
  $('#sf', root).onsubmit = (e) => {
    e.preventDefault();
    st.q = $('#sq', root).value.trim();
    st.page = 1;
    load();
  };
  $('#pager', root).onclick = (e) => {
    const b = e.target.closest('[data-p]');
    if (!b) return;
    st.page += Number(b.dataset.p);
    load();
    window.scrollTo({ top: 0 });
  };
  $('#write', root).onclick = async (e) => {
    const m = await me();
    if (!m.user) {
      e.preventDefault();
      needLogin('글을 쓰려면 로그인이 필요해요. 글을 쓰면 포인트도 받아요.');
    }
  };
  load();
}

// ── 글 보기 ──
export async function initPost() {
  const root = $('#com-post');
  const id = Number((location.pathname.match(/\/community\/(\d+)/) || [])[1]);
  bindUsers(root);
  const seenKey = `pan.seen.${id}`;
  let first = !sessionStorage.getItem(seenKey);
  async function load() {
    const r = await api(`/api/community/posts/${id}${first ? '?v=1' : ''}`);
    if (first) {
      sessionStorage.setItem(seenKey, '1');
      first = false;
    }
    if (r.error) {
      root.innerHTML = `<div class="panel" style="text-align:center;padding:40px 20px"><h1 style="font-size:22px">글을 찾지 못했어요</h1><p class="muted" style="margin:8px 0 16px">${esc(r.error)}</p><a class="btn coral" href="/community">커뮤니티로</a></div>`;
      return;
    }
    const p = r.post;
    const m = await me();
    document.title = `${p.title} · 요즘랭킹 커뮤니티`;
    const b = boardById[p.board] || {};
    root.innerHTML = `
      <nav class="crumbs"><a href="/community">커뮤니티</a><span>›</span><a href="/community?board=${p.board}">${esc(b.name || '')}</a></nav>
      <article class="post">
        ${p.status !== 'ok' ? '<p class="form-err">신고가 쌓여 가려진 글이에요. 운영자가 확인하고 있어요.</p>' : ''}
        <h1>${esc(p.title)}</h1>
        <div class="post-meta">${author(p.author, p.created)}<span class="muted">조회 ${p.views}${p.updated ? ' · 고침' : ''}</span></div>
        ${p.game && gameName(p.game) ? `<a class="game-link" href="/item/${p.game}">#${esc(gameName(p.game))} 보기 ›</a>` : ''}
        <div class="post-body">${rich(p.body)}</div>
        <div class="post-acts">
          <button type="button" class="like${p.liked ? ' on' : ''}" id="like" aria-pressed="${p.liked}">♥ <span id="likes">${p.likes}</span></button>
          <span class="sp"></span>
          ${p.canEdit ? `<a class="btn sm" href="/community/write?id=${p.id}">고치기</a>` : ''}
          ${p.canDelete ? '<button class="btn sm" id="del">지우기</button>' : ''}
          ${!p.mine ? '<button class="btn sm ghost" data-report="post" data-id="' + p.id + '">신고</button>' : ''}
        </div>
      </article>
      <section class="cmts"><h2>댓글 <span id="cn">${r.comments.filter((c) => !c.hidden).length}</span></h2>
        <ul id="cl">${r.comments
          .map((c) => `<li class="cmt${c.hidden ? ' hidden' : ''}"><div class="ch">${author(c.author, c.created)}<span class="sp"></span>${c.canDelete ? `<button class="tbtn" data-cdel="${c.id}">지우기</button>` : ''}${!c.mine && !c.hidden ? `<button class="tbtn" data-report="comment" data-id="${c.id}">신고</button>` : ''}</div><p>${c.hidden ? '<span class="muted">신고로 가려진 댓글이에요.</span>' + (c.body ? `<br><span class="muted">${rich(c.body)}</span>` : '') : rich(c.body)}</p></li>`)
          .join('') || '<li class="muted" style="padding:14px 0">첫 댓글을 남겨 보세요.</li>'}</ul>
        ${m.user
          ? `<form id="cf" class="cmt-form"><label class="sr" for="cb">댓글 쓰기</label><textarea class="ta" id="cb" maxlength="500" rows="3" placeholder="댓글을 남겨 주세요. 서로 존중하는 말로요."></textarea><div class="btn-row"><span class="muted" id="cc">0/500</span><button class="btn coral" type="submit">댓글 쓰기</button></div></form>`
          : `<p class="login-note"><a href="/login?next=${encodeURIComponent(location.pathname)}">로그인</a>하면 댓글을 쓸 수 있어요.</p>`}
      </section>
      <p style="margin-top:18px"><a class="btn" href="/community?board=${p.board}">목록으로</a></p>`;

    $('#like', root).onclick = async () => {
      if (!(await needLogin('좋아요를 누르려면 로그인이 필요해요.'))) return;
      const res = await api(`/api/community/posts/${id}/like`, { method: 'POST' });
      if (res.error) return toast(res.error);
      $('#likes', root).textContent = res.likes;
      $('#like', root).classList.toggle('on', res.liked);
      $('#like', root).setAttribute('aria-pressed', String(res.liked));
      showReward(res.reward);
    };
    const del = $('#del', root);
    if (del) {
      del.onclick = () => {
        const s = sheet(`<h2>이 글을 지울까요?</h2><p>지운 글은 되돌릴 수 없어요.</p><div class="btn-row" style="margin-top:14px"><button class="btn dark" data-y>지우기</button><button class="btn" data-x>취소</button></div>`);
        $('[data-x]', s.el).onclick = () => s.close();
        $('[data-y]', s.el).onclick = async () => {
          const res = await api(`/api/community/posts/${id}`, { method: 'DELETE' });
          if (res.error) return toast(res.error);
          location.href = `/community?board=${p.board}`;
        };
      };
    }
    const cf = $('#cf', root);
    if (cf) {
      $('#cb', root).oninput = (e) => ($('#cc', root).textContent = `${e.target.value.length}/500`);
      cf.onsubmit = async (e) => {
        e.preventDefault();
        const body = $('#cb', root).value.trim();
        if (!body) return toast('댓글 내용을 적어 주세요.');
        const res = await api(`/api/community/posts/${id}/comments`, { method: 'POST', body: { body } });
        if (res.error) return toast(res.error);
        showReward(res.reward);
        load();
      };
    }
  }
  root.addEventListener('click', async (e) => {
    const cd = e.target.closest('[data-cdel]');
    if (cd) {
      const res = await api(`/api/community/comments/${cd.dataset.cdel}`, { method: 'DELETE' });
      if (res.error) return toast(res.error);
      toast('댓글을 지웠어요.');
      return load();
    }
    const rp = e.target.closest('[data-report]');
    if (rp) {
      if (!(await needLogin('신고하려면 로그인이 필요해요.'))) return;
      const reasons = ['욕설·비방', '음란·선정', '광고·도배', '개인정보 노출', '과음·위험 행동 조장', '기타'];
      const s = sheet(`<h2>신고하기</h2><p>어떤 문제가 있나요? 운영자가 확인하고 조치해요.</p><div class="modes">${reasons.map((x) => `<button type="button" data-r="${x}"><b>${x}</b></button>`).join('')}</div><button class="btn" data-x style="margin-top:10px">취소</button>`);
      $('[data-x]', s.el).onclick = () => s.close();
      $$('[data-r]', s.el).forEach((b) => (b.onclick = async () => {
        const res = await api('/api/community/report', { method: 'POST', body: { kind: rp.dataset.report, id: Number(rp.dataset.id), reason: b.dataset.r } });
        s.close();
        toast(res.error || (res.dup ? '이미 신고한 글이에요.' : '신고를 접수했어요. 확인하고 조치할게요.'));
      }));
    }
  });
  load();
}

// ── 글쓰기 ──
export async function initWrite() {
  const root = $('#com-write');
  const m = await me();
  if (!m.user) return location.replace(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
  const p = q();
  const editId = Number(p.get('id')) || 0;
  let cur = { board: boardById[p.get('board')] ? p.get('board') : 'free', title: '', body: '', game: p.get('game') || '' };
  if (editId) {
    const r = await api(`/api/community/posts/${editId}`);
    if (r.error || !r.post.canEdit) {
      root.innerHTML = `<p class="muted">고칠 수 없는 글이에요.</p><a class="btn" href="/community">커뮤니티로</a>`;
      return;
    }
    cur = { board: r.post.board, title: r.post.title, body: r.post.body, game: r.post.game };
  }
  const staff = m.user.role !== 'user';
  const draftKey = 'pan.draft';
  if (!editId) {
    const d = (() => {
      try {
        return JSON.parse(sessionStorage.getItem(draftKey) || 'null');
      } catch {
        return null;
      }
    })();
    if (d && (d.title || d.body)) cur = { ...cur, title: d.title || '', body: d.body || '' };
  }
  const games = pageData().games || [];
  root.innerHTML = `
    <h1>${editId ? '글 고치기' : '글쓰기'}</h1>
    ${m.user.banned ? '<p class="form-err">지금은 글쓰기가 제한돼 있어요.</p>' : ''}
    <form class="form" id="wf" novalidate>
      <label><span>게시판</span><select class="inp" id="w-board">${BOARDS.filter((b) => !b.admin || staff).map((b) => `<option value="${b.id}"${b.id === cur.board ? ' selected' : ''}>${esc(b.name)} — ${esc(b.desc)}</option>`).join('')}</select></label>
      <label><span>제목</span><input class="inp" id="w-title" maxlength="60" value="${esc(cur.title)}" placeholder="제목을 적어 주세요"></label>
      <label><span>내용 <em id="w-cnt">0/3000</em></span><textarea class="ta" id="w-body" rows="12" maxlength="3000" placeholder="어디서 무엇을 먹었는지, 맛과 식감, 가격, 줄은 얼마나 섰는지… 편하게 적어 주세요.">${esc(cur.body)}</textarea></label>
      <label><span>관련 순위 항목 <em>선택</em></span><select class="inp" id="w-game"><option value="">고르지 않음</option>${games.map(([s, n]) => `<option value="${s}"${s === cur.game ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      <ul class="write-rules"><li>전화번호·이메일 같은 연락처는 올릴 수 없어요.</li><li>대가를 받고 쓴 글은 그 사실을 밝혀 주세요. 근거 없이 가게를 깎아내리는 글은 가려질 수 있어요.</li><li>사진은 올릴 수 없고, 글자만 쓸 수 있어요.</li></ul>
      <p class="form-err" id="w-msg" hidden></p>
      <div class="btn-row"><button class="btn coral big" type="submit">${editId ? '고친 글 올리기' : '올리기'}</button><a class="btn big" href="${editId ? `/community/${editId}` : '/community'}">취소</a></div>
    </form>`;
  const cnt = () => ($('#w-cnt', root).textContent = `${$('#w-body', root).value.length}/3000`);
  cnt();
  const saveDraft = () => !editId && sessionStorage.setItem(draftKey, JSON.stringify({ title: $('#w-title', root).value, body: $('#w-body', root).value }));
  $('#w-body', root).oninput = () => {
    cnt();
    saveDraft();
  };
  $('#w-title', root).oninput = saveDraft;
  $('#wf', root).onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', root);
    btn.disabled = true;
    const body = { board: $('#w-board', root).value, title: $('#w-title', root).value, body: $('#w-body', root).value, game: $('#w-game', root).value };
    const r = await api(editId ? `/api/community/posts/${editId}` : '/api/community/posts', { method: 'POST', body });
    btn.disabled = false;
    if (r.error) {
      $('#w-msg', root).hidden = false;
      $('#w-msg', root).textContent = r.error;
      return;
    }
    sessionStorage.removeItem(draftKey);
    if (r.reward && (r.reward.gained || (r.reward.badges || []).length)) sessionStorage.setItem('pan.postReward', JSON.stringify(r.reward));
    location.href = `/community/${r.id}`;
  };
}

// 글을 올린 직후 넘어온 화면에서 포인트 알림
export function flushPostReward() {
  try {
    const r = JSON.parse(sessionStorage.getItem('pan.postReward') || 'null');
    if (r) {
      sessionStorage.removeItem('pan.postReward');
      showReward(r);
    }
  } catch {}
}

// 첫 화면·게임 상세에 최근 글 몇 개 붙이기
export async function mountRecent(el, game = '') {
  if (!el) return;
  const r = await api(`/api/community/recent${game ? `?game=${game}` : ''}`);
  if (r.error || !r.posts.length) {
    el.innerHTML = game ? `<p class="muted">아직 이 항목 후기가 없어요. <a href="/community/write?board=review&game=${game}">첫 후기 남기기 ›</a></p>` : `<p class="muted">아직 글이 없어요. <a href="/community/write">첫 글 남기기 ›</a></p>`;
    return;
  }
  el.innerHTML = `<ul class="post-list compact">${r.posts.map((x) => postRow(x, !game)).join('')}</ul>`;
}
