// 관리 화면 2부: 요약, 회원, 게시판, 신고, 기록, 설정, 관리 기록
import { PLAYS } from '../content/levels.mjs';
import { BOARDS, boardById, SOLO, fmtScore, LEVELS } from '../content/levels.mjs';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const date = (t) => (t ? new Date(t).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) : '-');
const day = (t) => (t ? new Date(t).toLocaleDateString('ko-KR') : '-');
const gname = (slug) => (PLAYS[slug] || {}).name || slug;
const post = (api, path, body) => api(path, { method: 'POST', body: JSON.stringify(body) });
const ROLE = { user: '회원', mod: '운영진', admin: '관리자' };
const statusTag = (u) => (u.status === 'banned' ? `<span class="tag red">글쓰기 제한${u.ban_until ? ` ~${day(u.ban_until)}` : ''}</span>` : '');
const ACT_LABEL = { attend: '출석', play: '놀이 참여', vote: '순위 투표', poll: '양자택일', note: '한줄평', predict: '1위 맞히기', submit: '제보', post: '글', comment: '댓글', like: '공감 누름', liked: '공감 받음', mission: '미션 달성', mission_all: '미션 올클리어', badge: '뱃지', join: '가입 축하', streak7: '7일 연속 출석' };
const bars = (rows, label, val) => {
  const max = Math.max(1, ...rows.map(val));
  return rows.length ? `<div class="adm-bars">${rows.map((r) => `<div><span>${esc(label(r))}</span><i style="width:${(val(r) / max) * 100}%"></i><b>${val(r)}</b></div>`).join('')}</div>` : '<p class="muted">아직 기록이 없어요.</p>';
};
function modal(html) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" style="max-width:640px">${html}</div>`;
  bg.addEventListener('click', (e) => e.target === bg && bg.remove());
  document.body.appendChild(bg);
  return { el: bg.firstElementChild, close: () => bg.remove() };
}

// ── 요약 ──
async function dash(pane, { api }) {
  const d = await api('dash');
  const days = [];
  for (let i = 13; i >= 0; i--) days.push(new Date(Date.now() + 9 * 3600000 - i * 86400000).toISOString().slice(0, 10));
  const jm = Object.fromEntries(d.joins.map((x) => [x.day, x.n]));
  const am = Object.fromEntries(d.acts.map((x) => [x.day, x.n]));
  const col = (m, color) => {
    const max = Math.max(1, ...days.map((x) => m[x] || 0));
    return `<div style="display:flex;align-items:flex-end;gap:3px;height:110px;margin-top:10px">${days.map((x) => `<div title="${x} · ${m[x] || 0}" style="flex:1;background:${color};border-radius:4px 4px 0 0;height:${Math.max(2, ((m[x] || 0) / max) * 100)}%"></div>`).join('')}</div><p class="hint">${days[0].slice(5)} ~ ${days[13].slice(5)} · 가장 많은 날 ${max}</p>`;
  };
  pane.innerHTML = `
    <div class="adm-cards">
      <div><small>전체 회원</small><b>${d.members.toLocaleString()}</b></div>
      <div><small>오늘 가입</small><b>${d.joinToday}</b></div>
      <div><small>최근 7일 가입</small><b>${d.join7}</b></div>
      <div><small>최근 7일 접속 회원</small><b>${d.active7}</b></div>
      <div><small>글 / 댓글</small><b>${d.posts} / ${d.comments}</b></div>
      <div><small>오늘 새 글</small><b>${d.postsToday}</b></div>
      <div class="${d.openReports ? 'warn' : ''}"><small>처리할 신고</small><b>${d.openReports}</b></div>
      <div class="${d.hidden ? 'warn' : ''}"><small>가려진 글·댓글</small><b>${d.hidden}</b></div>
      <div><small>글쓰기 제한 회원</small><b>${d.banned}</b></div>
      <div><small>가입 방법</small><b style="font-size:14px">이메일 ${d.providers.email || 0} · 카카오 ${d.providers.kakao || 0} · 구글 ${d.providers.google || 0}</b></div>
    </div>
    <div class="adm-grid">
      <div class="panel"><h2>날짜별 가입(14일)</h2>${col(jm, 'var(--coral)')}</div>
      <div class="panel"><h2>날짜별 활동 회원(14일)</h2>${col(am, '#2d6cdf')}</div>
      <div class="panel"><h2>최근 7일 활동</h2>${bars(d.kinds, (r) => ACT_LABEL[r.kind] || r.kind, (r) => r.n)}</div>
      <div class="panel"><h2>회원이 많이 한 놀이</h2>${bars(d.games, (r) => gname(r.slug), (r) => r.users)}<p class="hint">해 본 회원 수 기준이에요. 비회원 이용까지 보려면 ‘이용 통계’ 탭을 보세요.</p></div>
      <div class="panel"><h2>등급 분포</h2>${bars(LEVELS.map((l) => ({ l, n: d.byLevel[l.lv] || 0 })), (r) => `Lv.${r.l.lv} ${r.l.name}`, (r) => r.n)}</div>
    </div>`;
}

// ── 회원 ──
const mst = { q: '', sort: 'new', filter: '', page: 1 };
async function members(pane, ctx) {
  const { api } = ctx;
  const u = new URLSearchParams(Object.entries(mst).filter(([, v]) => v));
  const d = await api(`members?${u}`);
  pane.innerHTML = `
    <form class="adm-tools" id="mf"><input class="inp" id="mq" placeholder="닉네임·이메일·회원 번호" value="${esc(mst.q)}">
      <select class="inp" id="msort"><option value="new">가입 순</option><option value="points">포인트 순</option><option value="seen">최근 접속 순</option></select>
      <select class="inp" id="mfilter"><option value="">전체</option><option value="banned">글쓰기 제한</option><option value="staff">운영진·관리자</option></select>
      <button class="btn sm coral">찾기</button><span class="muted">${d.total.toLocaleString()}명</span></form>
    <div class="adm-scroll"><table class="adm-table"><tr><th>번호</th><th>닉네임</th><th>이메일</th><th>등급·포인트</th><th>가입</th><th>최근 접속</th><th></th></tr>
    ${d.rows.map((m) => `<tr><td>${m.id}</td><td><b>${esc(m.nick)}</b> ${m.role !== 'user' ? `<span class="tag blue">${ROLE[m.role]}</span>` : ''} ${statusTag(m)}</td><td>${esc(m.email || '소셜 가입')}</td><td>Lv.${m.lv} ${esc(m.lvName)}<small>${m.points.toLocaleString()}P · 연속 ${m.streak}일</small></td><td>${day(m.created)}</td><td>${date(m.last_seen)}</td><td><button class="btn sm" data-m="${m.id}">자세히</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted">찾는 회원이 없어요.</td></tr>'}</table></div>
    <div class="pager">${mst.page > 1 ? '<button class="btn sm" data-p="-1">‹ 이전</button>' : ''}<span>${mst.page}쪽</span>${d.more ? '<button class="btn sm" data-p="1">다음 ›</button>' : ''}</div>`;
  pane.querySelector('#msort').value = mst.sort;
  pane.querySelector('#mfilter').value = mst.filter;
  pane.querySelector('#mf').onsubmit = (e) => {
    e.preventDefault();
    Object.assign(mst, { q: pane.querySelector('#mq').value.trim(), sort: pane.querySelector('#msort').value, filter: pane.querySelector('#mfilter').value, page: 1 });
    members(pane, ctx);
  };
  pane.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => {
    mst.page += Number(b.dataset.p);
    members(pane, ctx);
  }));
  pane.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => memberDetail(Number(b.dataset.m), ctx, () => members(pane, ctx))));
}
async function memberDetail(id, ctx, after) {
  const { api } = ctx;
  const d = await api(`members/${id}`);
  const u = d.user;
  const m = modal(`<div class="adm-detail">
    <h2>${esc(u.nick)} <small class="muted">#${u.id}</small> ${u.role !== 'user' ? `<span class="tag blue">${ROLE[u.role]}</span>` : ''} ${statusTag(u)}</h2>
    <dl><dt>이메일</dt><dd>${esc(u.email || '-')}</dd><dt>소셜 로그인</dt><dd>${d.idents.map((i) => `${i.provider === 'kakao' ? '카카오' : '구글'}${i.email ? ` (${esc(i.email)})` : ''}`).join(', ') || '-'}</dd>
      <dt>등급</dt><dd>Lv.${u.lv} ${esc(u.lvName)} · ${u.points.toLocaleString()}P</dd><dt>출석</dt><dd>연속 ${u.streak}일 · 최고 ${u.best_streak}일 · 마지막 ${esc(u.last_attend || '-')}</dd>
      <dt>가입 / 접속</dt><dd>${date(u.created)} / ${date(u.last_seen)}</dd><dt>소개</dt><dd>${esc(u.bio || '-')}</dd>
      <dt>활동</dt><dd>도장 ${d.games}개 · 댓글 ${d.comments}개 · 받은 신고 ${d.reported}건</dd>${u.ban_reason ? `<dt>제한 사유</dt><dd>${esc(u.ban_reason)}</dd>` : ''}</dl>
    <h3>뱃지 ${d.badges.length}개</h3><p class="mini">${d.badges.map((b) => esc(b.name)).join(' · ') || '없음'}</p>
    <h3>기록</h3><p class="mini">${d.scores.map((s) => `${esc((SOLO.find((x) => x.id === s.game) || {}).name || s.game)} ${esc(fmtScore(s.game, s.best))} (${s.tries}번)`).join(' · ') || '없음'}</p>
    <h3>최근 글</h3><div class="mini">${d.posts.map((p) => `<span>#${p.id} <a href="/community/${p.id}" target="_blank">${esc(p.title)}</a> ${p.status !== 'ok' ? `<span class="tag red">${p.status}</span>` : ''}</span>`).join('') || '없음'}</div>
    <h3>최근 포인트</h3><div class="mini">${d.log.map((l) => `<span>${date(l.created)} · ${l.kind === 'admin' ? `운영자 조정 (${esc(String(l.ref).split(':').slice(1).join(':'))})` : esc(ACT_LABEL[l.kind] || l.kind)} <b>${l.pts > 0 ? '+' : ''}${l.pts}P</b></span>`).join('') || '없음'}</div>
    <h3>관리</h3>
    <div class="adm-act"><b>포인트 주기·빼기</b><div class="row"><input class="inp" id="a-pts" type="number" placeholder="예: 100 또는 -50" style="max-width:150px"><input class="inp" id="a-why" placeholder="사유(회원 기록에 남아요)" maxlength="60"><button class="btn sm coral" data-a="points">적용</button></div></div>
    <div class="adm-act"><b>글쓰기 제한</b><div class="row">${u.status === 'banned' ? '<button class="btn sm coral" data-a="unban">제한 풀기</button>' : `<select class="inp" id="a-days" style="max-width:130px"><option value="1">1일</option><option value="7">7일</option><option value="30">30일</option><option value="0">기한 없음</option></select><input class="inp" id="a-reason" placeholder="사유" maxlength="100"><button class="btn sm dark" data-a="ban">제한하기</button>`}</div></div>
    ${ctx.role === 'admin' ? `<div class="adm-act"><b>역할</b><div class="row"><select class="inp" id="a-role" style="max-width:150px">${Object.entries(ROLE).map(([k, l]) => `<option value="${k}"${k === u.role ? ' selected' : ''}>${l}</option>`).join('')}</select><button class="btn sm" data-a="role">바꾸기</button><span class="muted" style="font-size:12.5px">운영진은 게시판·신고만 관리해요.</span></div></div>
    <div class="adm-act"><b>닉네임 바꾸기</b><div class="row"><input class="inp" id="a-nick" value="${esc(u.nick)}" maxlength="10"><button class="btn sm" data-a="nick">바꾸기</button></div></div>
    <div class="adm-act"><b>계정</b><div class="row"><button class="btn sm" data-a="reset">비밀번호 재설정 링크 만들기</button><button class="btn sm" data-a="logout">모든 기기 로그아웃</button><button class="btn sm ghost" data-a="delete">탈퇴 처리</button></div><p id="a-link" class="hint" style="word-break:break-all"></p></div>` : ''}
    <p class="form-err" id="a-err" hidden></p>
    <div class="btn-row" style="margin-top:12px"><button class="btn" data-x>닫기</button></div></div>`);
  const $ = (s) => m.el.querySelector(s);
  $('[data-x]').onclick = () => {
    m.close();
    after();
  };
  m.el.querySelectorAll('[data-a]').forEach((b) => (b.onclick = async () => {
    const a = b.dataset.a;
    const body = { action: a };
    if (a === 'points') Object.assign(body, { pts: Number($('#a-pts').value), reason: $('#a-why').value });
    if (a === 'ban') Object.assign(body, { days: Number($('#a-days').value), reason: $('#a-reason').value });
    if (a === 'role') body.role = $('#a-role').value;
    if (a === 'nick') body.nick = $('#a-nick').value;
    if (a === 'delete') {
      if (!confirm(`${u.nick} 회원을 탈퇴 처리할까요? 포인트·기록이 지워지고 되돌릴 수 없어요.`)) return;
      body.posts = confirm('이 회원이 쓴 글과 댓글도 함께 지울까요?\n[확인] 함께 지우기 / [취소] 글은 남기기');
    }
    try {
      const r = await post(api, `members/${id}`, body);
      if (a === 'reset') {
        $('#a-link').textContent = `${r.link} — 한 시간 동안 쓸 수 있어요. 본인 확인 뒤 회원에게 직접 전달해 주세요.`;
        return;
      }
      m.close();
      if (a === 'delete') return after();
      memberDetail(id, ctx, after);
    } catch (err) {
      $('#a-err').hidden = false;
      $('#a-err').textContent = err.message;
    }
  }));
}

// ── 게시판 ──
const pst = { status: '', board: '', q: '', page: 1, view: 'posts' };
async function posts(pane, ctx) {
  const { api } = ctx;
  const isPosts = pst.view === 'posts';
  const u = new URLSearchParams(Object.entries(pst).filter(([k, v]) => v && k !== 'view'));
  const d = await api(`${isPosts ? 'posts' : 'comments'}?${u}`);
  pane.innerHTML = `
    <div class="adm-tools"><div class="seg" id="pv" style="width:180px"><button data-v="posts" aria-pressed="${isPosts}">글</button><button data-v="comments" aria-pressed="${!isPosts}">댓글</button></div>
      <select class="inp" id="pstat"><option value="">지운 것 빼고 전체</option><option value="ok">보이는 것</option><option value="hidden">가려진 것</option>${isPosts ? '<option value="deleted">지운 것</option>' : ''}</select>
      ${isPosts ? `<select class="inp" id="pboard"><option value="">모든 게시판</option>${BOARDS.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select><form id="psf" style="display:flex;gap:6px;flex:1"><input class="inp" id="pq" placeholder="제목·내용·닉네임" value="${esc(pst.q)}"><button class="btn sm">찾기</button></form><button class="btn sm coral" id="notice">공지 쓰기</button>` : ''}</div>
    <div class="adm-scroll"><table class="adm-table"><tr><th>번호</th><th>${isPosts ? '제목·내용' : '댓글'}</th><th>글쓴이</th><th>${isPosts ? '반응' : '글'}</th><th>쓴 날</th><th></th></tr>
    ${d.rows.map((p) => `<tr class="${p.status !== 'ok' ? 'off' : ''}"><td>${p.id}</td><td>${isPosts ? `<span class="tag">${esc((boardById[p.board] || {}).name || p.board)}</span> ${p.pinned ? '<span class="tag blue">고정</span>' : ''} <a href="/community/${p.id}" target="_blank"><b>${esc(p.title)}</b></a><small>${esc(p.body)}</small>` : esc(p.body)} ${p.status === 'hidden' ? '<span class="tag red">가려짐</span>' : p.status === 'deleted' ? '<span class="tag red">지움</span>' : ''} ${p.reports ? `<span class="tag red">신고 ${p.reports}</span>` : ''}</td>
      <td>${esc(p.nick || '탈퇴')}<small>#${p.user_id}</small></td><td>${isPosts ? `조회 ${p.views} · ♥ ${p.likes} · 댓글 ${p.comments}` : `<a href="/community/${p.post_id}" target="_blank">글 #${p.post_id}</a>`}</td><td>${date(p.created)}</td>
      <td><div class="acts">${p.status === 'ok' ? `<button class="btn sm" data-act="hide" data-id="${p.id}">가리기</button>` : p.status === 'hidden' ? `<button class="btn sm" data-act="show" data-id="${p.id}">보이기</button>` : ''}${isPosts && p.status !== 'deleted' ? `<button class="btn sm" data-act="${p.pinned ? 'unpin' : 'pin'}" data-id="${p.id}">${p.pinned ? '고정 풀기' : '고정'}</button>` : ''}${p.status !== 'deleted' ? `<button class="btn sm ghost" data-act="delete" data-id="${p.id}">지우기</button>` : ''}</div></td></tr>`).join('') || '<tr><td colspan="6" class="muted">해당하는 글이 없어요.</td></tr>'}</table></div>
    <div class="pager">${pst.page > 1 ? '<button class="btn sm" data-p="-1">‹ 이전</button>' : ''}<span>${pst.page}쪽</span>${d.more ? '<button class="btn sm" data-p="1">다음 ›</button>' : ''}</div>`;
  const again = () => posts(pane, ctx);
  pane.querySelector('#pstat').value = pst.status;
  pane.querySelector('#pstat').onchange = (e) => {
    Object.assign(pst, { status: e.target.value, page: 1 });
    again();
  };
  pane.querySelectorAll('#pv [data-v]').forEach((b) => (b.onclick = () => {
    Object.assign(pst, { view: b.dataset.v, page: 1, status: '' });
    again();
  }));
  if (isPosts) {
    pane.querySelector('#pboard').value = pst.board;
    pane.querySelector('#pboard').onchange = (e) => {
      Object.assign(pst, { board: e.target.value, page: 1 });
      again();
    };
    pane.querySelector('#psf').onsubmit = (e) => {
      e.preventDefault();
      Object.assign(pst, { q: pane.querySelector('#pq').value.trim(), page: 1 });
      again();
    };
    pane.querySelector('#notice').onclick = () => {
      const m = modal(`<h2>공지 쓰기</h2><form class="form" id="nf" style="margin-top:10px"><label><span>제목</span><input class="inp" id="n-t" maxlength="60"></label><label><span>내용</span><textarea class="ta" id="n-b" rows="8" maxlength="3000"></textarea></label><label class="check"><input type="checkbox" id="n-p" checked><span>공지 게시판 맨 위에 고정</span></label><p class="form-err" id="n-e" hidden></p><div class="btn-row"><button class="btn coral">올리기</button><button class="btn" type="button" data-x>취소</button></div></form>`);
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('#nf').onsubmit = async (e) => {
        e.preventDefault();
        try {
          await post(api, 'notice', { title: m.el.querySelector('#n-t').value, body: m.el.querySelector('#n-b').value, pinned: m.el.querySelector('#n-p').checked });
          m.close();
          again();
        } catch (err) {
          m.el.querySelector('#n-e').hidden = false;
          m.el.querySelector('#n-e').textContent = err.message;
        }
      };
    };
  }
  pane.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => {
    pst.page += Number(b.dataset.p);
    again();
  }));
  pane.querySelectorAll('[data-act]').forEach((b) => (b.onclick = async () => {
    if (b.dataset.act === 'delete' && !confirm('지울까요? 지운 글은 30일 뒤 완전히 사라져요.')) return;
    await post(api, `${isPosts ? 'posts' : 'comments'}/${b.dataset.id}`, { action: b.dataset.act });
    again();
  }));
}

// ── 신고 ──
let rstat = 'open';
async function reports(pane, ctx) {
  const { api } = ctx;
  const d = await api(`reports?status=${rstat}`);
  pane.innerHTML = `<div class="adm-tools"><div class="seg" id="rs" style="width:220px"><button data-v="open" aria-pressed="${rstat === 'open'}">처리할 신고</button><button data-v="done" aria-pressed="${rstat === 'done'}">처리한 신고</button></div><span class="muted">같은 글에 서로 다른 회원 5명이 신고하면 자동으로 가려져요.</span></div>
    ${d.rows.map((r) => {
      const t = r.target;
      if (!t) return '';
      return `<div class="rep-card"><div><span class="tag ${r.kind === 'post' ? 'blue' : ''}">${r.kind === 'post' ? '글' : '댓글'} #${r.target_id}</span> <span class="tag red">신고 ${r.n}건</span> ${t.status === 'hidden' ? '<span class="tag red">가려짐</span>' : t.status === 'deleted' ? '<span class="tag">지움</span>' : ''} <span class="muted" style="font-size:13px">${esc(r.reasons)} · 마지막 ${date(r.last)}</span></div>
        <blockquote><b>${esc(t.text)}</b>${t.more ? `\n${esc(t.more)}` : ''}</blockquote>
        <div class="muted" style="font-size:13px">글쓴이 ${esc(t.nick || '탈퇴')} #${t.user_id} · <a href="/community/${t.post_id}" target="_blank">원문 보기</a></div>
        ${rstat === 'open' ? `<div class="btn-row"><button class="btn sm" data-r="dismiss" data-k="${r.kind}" data-id="${r.target_id}">문제없음(신고 기각)</button><button class="btn sm" data-r="hide" data-k="${r.kind}" data-id="${r.target_id}">가리기</button><button class="btn sm dark" data-r="delete" data-k="${r.kind}" data-id="${r.target_id}">지우기</button>${ctx.role === 'admin' ? `<button class="btn sm ghost" data-member="${t.user_id}">글쓴이 관리</button>` : ''}</div>` : ''}</div>`;
    }).join('') || '<p class="muted" style="padding:20px 0">신고가 없어요.</p>'}`;
  pane.querySelectorAll('#rs [data-v]').forEach((b) => (b.onclick = () => {
    rstat = b.dataset.v;
    reports(pane, ctx);
  }));
  pane.querySelectorAll('[data-r]').forEach((b) => (b.onclick = async () => {
    await post(api, 'reports', { kind: b.dataset.k, id: Number(b.dataset.id), action: b.dataset.r });
    reports(pane, ctx);
  }));
  pane.querySelectorAll('[data-member]').forEach((b) => (b.onclick = () => memberDetail(Number(b.dataset.member), ctx, () => reports(pane, ctx))));
}

// ── 기록 ──
let sgame = SOLO[0].id;
async function scores(pane, ctx) {
  const { api } = ctx;
  const d = await api(`scores?game=${sgame}`);
  pane.innerHTML = `<div class="adm-tools"><select class="inp" id="sg">${SOLO.map((s) => `<option value="${s.id}"${s.id === sgame ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select><span class="muted">사람이 내기 어려운 기록은 지울 수 있어요. 지워도 그 회원은 다시 도전할 수 있어요.</span></div>
    <div class="adm-scroll"><table class="adm-table"><tr><th>순위</th><th>회원</th><th>기록</th><th>도전 횟수</th><th>세운 날</th><th></th></tr>
    ${d.rows.map((r, i) => `<tr><td>${i + 1}</td><td><b>${esc(r.nick)}</b><small>#${r.user_id}${r.status !== 'active' ? ` · ${r.status}` : ''}</small></td><td><b>${esc(fmtScore(d.game, r.best))}</b></td><td>${r.tries}</td><td>${date(r.updated)}</td><td><button class="btn sm ghost" data-del="${r.user_id}">기록 지우기</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">아직 기록이 없어요.</td></tr>'}</table></div>`;
  pane.querySelector('#sg').onchange = (e) => {
    sgame = e.target.value;
    scores(pane, ctx);
  };
  pane.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    if (!confirm('이 기록을 지울까요?')) return;
    await api(`scores/${sgame}/${b.dataset.del}`, { method: 'DELETE' });
    scores(pane, ctx);
  }));
}

// ── 설정 ──
async function settings(pane, { api }) {
  const s = await api('settings');
  pane.innerHTML = `<form class="form panel" id="sf" style="max-width:640px">
    <h2>운영 설정</h2>
    <label><span>새 회원 가입</span><select class="inp" id="s-signup"><option value="on">받기</option><option value="off">잠시 받지 않기</option></select></label>
    <label><span>커뮤니티 글쓰기</span><select class="inp" id="s-com"><option value="on">열기</option><option value="off">잠시 닫기(운영진만 쓸 수 있음)</option></select></label>
    <label><span>공지 띠 <em>모든 페이지 맨 위에 한 줄로 보여요. 비우면 사라져요.</em></span><input class="inp" id="s-banner" maxlength="120" value="${esc(s.banner)}" placeholder="예: 12월 24일 새벽 2시~4시 점검이 있어요."></label>
    <label><span>제보 접수</span><select class="inp" id="s-submit"><option value="on">받기</option><option value="off">잠시 받지 않기</option></select></label>
    <label><span>편집부 한 줄 <em>홈 맨 위에 보여요. 비우면 사라져요.</em></span><input class="inp" id="s-note" maxlength="160" value="${esc(s.note)}" placeholder="예: 이번 주는 머랭롤이 디저트·편의점 순위에서 모두 강세예요."></label>
    <label><span>투표 반영 기준(표) <em>순위마다 최근 7일 표가 이 수를 넘으면 요즘지수에 투표가 들어가요.</em></span><input class="inp" id="s-vmin" type="number" min="0" max="1000" value="${esc(s.vote_min)}"></label>
    <label><span>사이트 반응 반영 기준 <em>조회·저장·한줄평·공유를 더한 값</em></span><input class="inp" id="s-rmin" type="number" min="0" max="5000" value="${esc(s.react_min)}"></label>
    <label><span>패밀리 서비스 덮어쓰기(JSON) <em>예: {"partyroom":{"url":"https://…"},"fleamap":{"off":true}}</em></span><textarea class="ta" id="s-family" rows="3">${esc(s.family)}</textarea></label>
    <label><span>추가 금칙어 <em>쉼표나 줄바꿈으로 구분. 글·댓글에 들어가면 올릴 수 없어요.</em></span><textarea class="ta" id="s-words" rows="4">${esc(s.words.split(',').filter(Boolean).join(', '))}</textarea></label>
    <p class="hint">기본 욕설·비하 표현은 이미 걸러지고 있어요. 여기에는 광고 문구처럼 우리 사이트에 맞는 낱말만 더하면 돼요.</p>
    <p class="form-err" id="s-err" hidden></p><div class="btn-row"><button class="btn coral">저장</button><span class="muted" id="s-ok"></span></div></form>
    <div class="panel" style="max-width:640px"><h2>바꿀 수 없는 것</h2><p class="hint">점수 규칙·등급 기준·뱃지는 content/levels.mjs, 첫 순위 자료는 content/rankings.mjs 에서 고쳐요. 순위 항목·설명은 ‘순위·항목’ 탭에서 바로 고칠 수 있어요. 소셜 로그인 키와 관리자 비밀번호는 Cloudflare 설정(Variables and Secrets)에 넣어요. 자세한 방법은 README에 있어요.</p></div>`;
  pane.querySelector('#s-signup').value = s.signup;
  pane.querySelector('#s-com').value = s.community;
  pane.querySelector('#s-submit').value = s.submit;
  pane.querySelector('#sf').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await post(api, 'settings', { signup: pane.querySelector('#s-signup').value, community: pane.querySelector('#s-com').value, banner: pane.querySelector('#s-banner').value, words: pane.querySelector('#s-words').value, submit: pane.querySelector('#s-submit').value, note: pane.querySelector('#s-note').value, vote_min: pane.querySelector('#s-vmin').value, react_min: pane.querySelector('#s-rmin').value, family: pane.querySelector('#s-family').value });
      pane.querySelector('#s-ok').textContent = '저장했어요.';
    } catch (err) {
      pane.querySelector('#s-err').hidden = false;
      pane.querySelector('#s-err').textContent = err.message;
    }
  };
}

// ── 관리 기록 ──
let lpage = 1;
async function log(pane, ctx) {
  const d = await ctx.api(`log?page=${lpage}`);
  pane.innerHTML = `<p class="hint">관리자와 운영진이 한 일이 자동으로 남아요. 지울 수 없고 2년 뒤 자동으로 사라져요.</p>
    <div class="adm-scroll"><table class="adm-table"><tr><th>언제</th><th>누가</th><th>무엇을</th><th>대상</th><th>내용</th></tr>${d.rows.map((r) => `<tr><td>${date(r.created)}</td><td>${esc(r.actor)}</td><td><b>${esc(r.action)}</b></td><td>${esc(r.target)}</td><td>${esc(r.detail)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">아직 기록이 없어요.</td></tr>'}</table></div>
    <div class="pager">${lpage > 1 ? '<button class="btn sm" data-p="-1">‹ 이전</button>' : ''}<span>${lpage}쪽</span>${d.more ? '<button class="btn sm" data-p="1">다음 ›</button>' : ''}</div>`;
  pane.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => {
    lpage += Number(b.dataset.p);
    log(pane, ctx);
  }));
}

export const PANES = { dash, members, posts, reports, scores, settings, log };
