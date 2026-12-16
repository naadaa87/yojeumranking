// 로그인·가입·내 정보·랭킹 화면
import { $, $$, esc, toast, sheet, seg, store } from './util.js';
import { api, me, refreshUser, avatar, lvTag, showReward, timeAgo } from './api.js';
import { LEVELS, BADGES, SOLO, soloById, fmtScore, AV_COLORS, RULES } from '../../content/levels.mjs';

const q = () => new URLSearchParams(location.search);
const safeNext = (n) => (typeof n === 'string' && /^\/[A-Za-z0-9\-_/?=&%.]*$/.test(n) && !n.startsWith('//') ? n : '/me');
const ERR = {
  provider: '이 로그인 방법은 아직 준비 중이에요.',
  cancel: '로그인을 취소했어요.',
  state: '로그인 시간이 지났어요. 다시 눌러 주세요.',
  oauth: '로그인 정보를 받아 오지 못했어요. 잠시 뒤에 다시 해 주세요.',
  gone: '탈퇴한 계정이에요.',
  closed: '지금은 새 가입을 받지 않고 있어요.',
  db: '저장소가 아직 준비되지 않았어요.',
};
const badgeIcon = (b, cls = '') => `<span class="badge t${b.tier} ${cls}"><svg class="ico"><use href="#i-${b.icon}"/></svg></span>`;

function busy(btn, on) {
  btn.disabled = on;
  btn.dataset.t = btn.dataset.t || btn.textContent;
  btn.textContent = on ? '잠시만요…' : btn.dataset.t;
}
const consentHtml = `
  <fieldset class="consent"><legend class="sr">동의</legend>
    <label class="check"><input type="checkbox" id="c-all"><span><b>모두 동의해요</b></span></label>
    <label class="check"><input type="checkbox" data-c="age14"><span>만 14세 이상이에요 <em>(필수)</em></span></label>
    <label class="check"><input type="checkbox" data-c="terms"><span><a href="/terms" target="_blank" rel="noopener">이용약관</a>에 동의해요 <em>(필수)</em></span></label>
    <label class="check"><input type="checkbox" data-c="privacy"><span><a href="/privacy" target="_blank" rel="noopener">개인정보 수집·이용</a>에 동의해요 <em>(필수)</em></span></label>
  </fieldset>`;
function bindConsent(root) {
  const boxes = $$('[data-c]', root);
  $('#c-all', root).onchange = (e) => boxes.forEach((b) => (b.checked = e.target.checked));
  boxes.forEach((b) => (b.onchange = () => ($('#c-all', root).checked = boxes.every((x) => x.checked))));
  return () => Object.fromEntries(boxes.map((b) => [b.dataset.c, b.checked]));
}
function socialButtons(providers, next, word) {
  const btns = [];
  if (providers.kakao) btns.push(`<a class="social-btn kakao" href="/auth/kakao?next=${encodeURIComponent(next)}">카카오로 ${word}</a>`);
  if (providers.google) btns.push(`<a class="social-btn google" href="/auth/google?next=${encodeURIComponent(next)}">Google로 ${word}</a>`);
  return btns.length ? `<div class="social">${btns.join('')}</div><div class="or"><span>또는 이메일로</span></div>` : '';
}

// ── 로그인 ──
export async function initLogin() {
  const root = $('#auth');
  const m = await me();
  const next = safeNext(q().get('next'));
  if (m.user) return location.replace(next);
  const err = ERR[q().get('err')] || '';
  root.innerHTML = `
    <h1>로그인</h1>
    <p class="muted">로그인하면 포인트와 뱃지가 쌓이고, 커뮤니티에 글을 쓸 수 있어요.</p>
    ${err ? `<p class="form-err" role="alert">${esc(err)}</p>` : ''}
    ${socialButtons(m.providers, next, '시작하기')}
    <form class="form" id="f" novalidate>
      <label><span>이메일</span><input class="inp" type="email" id="email" autocomplete="username" inputmode="email" required></label>
      <label><span>비밀번호</span><input class="inp" type="password" id="pw" autocomplete="current-password" required></label>
      <p class="form-err" id="msg" role="alert" hidden></p>
      <button class="btn coral big" type="submit">로그인</button>
    </form>
    <p class="auth-links"><a href="/join?next=${encodeURIComponent(next)}">회원가입</a><span>·</span><a href="/reset">비밀번호를 잊었어요</a></p>
    <p class="hint" style="text-align:center">도감과 순위는 로그인 없이도 모두 볼 수 있어요.</p>`;
  $('#f', root).onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', root);
    busy(btn, true);
    const r = await api('/api/auth/login', { method: 'POST', body: { email: $('#email', root).value, password: $('#pw', root).value } });
    busy(btn, false);
    if (r.error) {
      $('#msg', root).hidden = false;
      $('#msg', root).textContent = r.error;
      return;
    }
    location.replace(next);
  };
}

// ── 가입 ──
export async function initJoin() {
  const root = $('#auth');
  const m = await me();
  const next = safeNext(q().get('next'));
  if (m.user) return location.replace(next);
  const social = q().get('social');
  if (social) {
    const p = await api('/api/auth/pending');
    if (!p.provider) {
      root.innerHTML = `<h1>다시 시작해 주세요</h1><p class="muted">시간이 지나 가입 정보가 사라졌어요.</p><a class="btn coral big" href="/login">로그인 화면으로</a>`;
      return;
    }
    const label = p.provider === 'kakao' ? '카카오' : 'Google';
    root.innerHTML = `
      <h1>거의 다 됐어요</h1>
      <p class="muted">${label} 계정으로 가입해요. 요즘랭킹에서 쓸 닉네임만 정해 주세요.</p>
      <form class="form" id="f" novalidate>
        <label><span>닉네임 <em>한글·영문·숫자 2~10자</em></span><input class="inp" id="nick" maxlength="10" value="${esc(p.suggest)}" autocomplete="nickname" required></label>
        ${consentHtml}
        <p class="form-err" id="msg" role="alert" hidden></p>
        <button class="btn coral big" type="submit">가입 끝내기</button>
      </form>`;
    const consent = bindConsent(root);
    $('#f', root).onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('button[type=submit]', root);
      busy(btn, true);
      const r = await api('/api/auth/social-join', { method: 'POST', body: { nick: $('#nick', root).value, ...consent() } });
      busy(btn, false);
      if (r.error) {
        $('#msg', root).hidden = false;
        $('#msg', root).textContent = r.error;
        return;
      }
      store.set('pan.welcome', r.reward || null);
      location.replace('/me?welcome=1');
    };
    return;
  }
  if (!m.signup) {
    root.innerHTML = `<h1>회원가입</h1><p class="muted">지금은 새 가입을 받지 않고 있어요. 순위와 투표는 가입 없이도 이용할 수 있어요.</p><a class="btn coral big" href="/">처음으로</a>`;
    return;
  }
  root.innerHTML = `
    <h1>회원가입</h1>
    <p class="muted">가입하면 50점과 첫 뱃지를 드려요. 투표하고 한줄평을 남길수록 등급이 올라가요. 회원 표는 2표로 셉니다.</p>
    ${socialButtons(m.providers, next, '가입하기')}
    <form class="form" id="f" novalidate>
      <label><span>이메일</span><input class="inp" type="email" id="email" autocomplete="username" inputmode="email" required></label>
      <label><span>비밀번호 <em>글자와 숫자를 섞어 8자 이상</em></span><input class="inp" type="password" id="pw" autocomplete="new-password" minlength="8" required></label>
      <label><span>비밀번호 확인</span><input class="inp" type="password" id="pw2" autocomplete="new-password" required></label>
      <label><span>닉네임 <em>한글·영문·숫자 2~10자</em></span><input class="inp" id="nick" maxlength="10" autocomplete="nickname" required></label>
      ${consentHtml}
      <p class="form-err" id="msg" role="alert" hidden></p>
      <button class="btn coral big" type="submit">가입하기</button>
    </form>
    <p class="auth-links">이미 회원이라면 <a href="/login?next=${encodeURIComponent(next)}">로그인</a></p>`;
  const consent = bindConsent(root);
  $('#f', root).onsubmit = async (e) => {
    e.preventDefault();
    const msg = $('#msg', root);
    const show = (t) => {
      msg.hidden = false;
      msg.textContent = t;
    };
    if ($('#pw', root).value !== $('#pw2', root).value) return show('비밀번호 확인이 서로 달라요.');
    const btn = $('button[type=submit]', root);
    busy(btn, true);
    const r = await api('/api/auth/join', { method: 'POST', body: { email: $('#email', root).value, password: $('#pw', root).value, nick: $('#nick', root).value, ...consent() } });
    busy(btn, false);
    if (r.error) return show(r.error);
    store.set('pan.welcome', r.reward || null);
    location.replace('/me?welcome=1');
  };
}

// ── 비밀번호 찾기·다시 정하기 ──
export async function initReset() {
  const root = $('#auth');
  const token = q().get('token');
  const m = await me();
  if (token) {
    root.innerHTML = `
      <h1>새 비밀번호 정하기</h1>
      <form class="form" id="f" novalidate>
        <label><span>새 비밀번호 <em>글자와 숫자를 섞어 8자 이상</em></span><input class="inp" type="password" id="pw" autocomplete="new-password" required></label>
        <label><span>한 번 더</span><input class="inp" type="password" id="pw2" autocomplete="new-password" required></label>
        <p class="form-err" id="msg" role="alert" hidden></p>
        <button class="btn coral big" type="submit">비밀번호 바꾸기</button>
      </form>`;
    $('#f', root).onsubmit = async (e) => {
      e.preventDefault();
      const msg = $('#msg', root);
      msg.hidden = false;
      if ($('#pw', root).value !== $('#pw2', root).value) return (msg.textContent = '두 칸의 비밀번호가 서로 달라요.');
      const r = await api('/api/auth/reset', { method: 'POST', body: { token, password: $('#pw', root).value } });
      if (r.error) return (msg.textContent = r.error);
      root.innerHTML = `<h1>비밀번호를 바꿨어요</h1><p class="muted">새 비밀번호로 로그인해 주세요.</p><a class="btn coral big" href="/login">로그인</a>`;
    };
    return;
  }
  const email = root.dataset.email || '';
  if (!m.mail) {
    root.innerHTML = `<h1>비밀번호를 잊었어요</h1>
      <p class="muted">가입한 이메일 주소를 적어 아래 주소로 보내 주시면, 확인한 뒤 비밀번호를 다시 정할 수 있는 링크를 보내 드려요.</p>
      <a class="btn coral big" href="mailto:${esc(email)}?subject=${encodeURIComponent('[요즘랭킹] 비밀번호 재설정 요청')}">${esc(email)}</a>
      <p class="hint" style="text-align:center">카카오나 Google로 가입했다면 비밀번호가 없어요. 로그인 화면에서 같은 버튼을 눌러 주세요.</p>
      <p class="auth-links"><a href="/login">로그인으로 돌아가기</a></p>`;
    return;
  }
  root.innerHTML = `<h1>비밀번호를 잊었어요</h1>
    <p class="muted">가입한 이메일로 비밀번호를 다시 정하는 링크를 보내 드려요.</p>
    <form class="form" id="f" novalidate>
      <label><span>이메일</span><input class="inp" type="email" id="email" autocomplete="username" required></label>
      <p class="form-err" id="msg" role="alert" hidden></p>
      <button class="btn coral big" type="submit">링크 받기</button>
    </form><p class="auth-links"><a href="/login">로그인으로 돌아가기</a></p>`;
  $('#f', root).onsubmit = async (e) => {
    e.preventDefault();
    const r = await api('/api/auth/forgot', { method: 'POST', body: { email: $('#email', root).value } });
    if (r.error) {
      $('#msg', root).hidden = false;
      $('#msg', root).textContent = r.error;
      return;
    }
    root.innerHTML = `<h1>메일을 확인해 주세요</h1><p class="muted">가입된 주소라면 몇 분 안에 메일이 도착해요. 링크는 한 시간 동안 쓸 수 있어요.</p><a class="btn big" href="/login">로그인으로</a>`;
  };
}

// ── 내 정보 ──
function levelBar(u) {
  const l = u.level;
  if (!l.next) return `<div class="lvbar"><div class="lvbar-top"><b>${lvTag(l.lv, l.name)}</b><span>최고 등급이에요</span></div><div class="bar"><i style="width:100%"></i></div></div>`;
  const pct = Math.max(3, Math.min(100, Math.round(((u.points - l.min) / (l.next.min - l.min)) * 100)));
  return `<div class="lvbar"><div class="lvbar-top"><b>${lvTag(l.lv, l.name)}</b><span>다음 등급 <b>${esc(l.next.name)}</b>까지 ${(l.next.min - u.points).toLocaleString()}점</span></div><div class="bar"><i style="width:${pct}%"></i></div></div>`;
}

let meBound = false;
export async function initMe() {
  const root = $('#me');
  if (!meBound) {
    meBound = true;
    let t = 0;
    // 출석·뱃지로 포인트가 바뀌면 화면을 다시 그린다
    document.addEventListener('pan:points', () => {
      clearTimeout(t);
      t = setTimeout(() => !document.querySelector('.sheet-bg form') && initMe(), 400);
    });
  }
  const r = await api('/api/me/full');
  if (r.error) return location.replace('/login?next=/me');
  const u = r.user;
  const p = r.profile;
  const owned = new Set(p.badges);
  const groups = [...new Set(BADGES.map((b) => b.group))];
  const best = Object.fromEntries(p.scores.map((s) => [s.game, s]));
  root.innerHTML = `
    <section class="me-head">
      ${avatar(u, 64)}
      <div class="me-id"><h1>${esc(u.nick)}</h1><p>${p.bio ? esc(p.bio) : '<span class="muted">한 줄 소개를 적으면 뱃지를 받아요.</span>'}</p></div>
      <button class="btn sm" id="edit">프로필 고치기</button>
    </section>
    ${u.banned ? '<p class="form-err">운영 정책에 따라 지금은 커뮤니티 글쓰기가 제한돼 있어요.</p>' : ''}
    ${levelBar(u)}
    <div class="stat-grid">
      <div><small>모은 점수</small><b>${u.points.toLocaleString()}점</b></div>
      <div><small>이번 주</small><b>${p.weekPoints.toLocaleString()}점</b></div>
      <div><small>전체 순위</small><b>${p.rank ? `${p.rank}위` : '-'}</b></div>
      <div><small>연속 출석</small><b>${p.streak}일</b></div>
      <div><small>한줄평</small><b>${p.notes}개</b></div>
      <div><small>뱃지</small><b>${p.badges.length}/${BADGES.length}</b></div>
    </div>

    <section class="panel"><div class="panel-h"><h2>오늘의 미션</h2><span class="muted">하나에 ${RULES.mission.pts}점 · 다 하면 +${RULES.mission_all.pts}점</span></div>
      <ul class="missions">${p.missions
        .map((ms) => `<li class="${ms.done ? 'done' : ''}"><span class="mk">${ms.done ? '✓' : ''}</span><span class="mt">${esc(ms.label)}<small>${ms.have}/${ms.need}</small></span>${!ms.done && ms.href ? `<a class="btn sm" href="${ms.href}">하러 가기</a>` : ''}</li>`)
        .join('')}</ul>
    </section>

    <section class="panel"><div class="panel-h"><h2>뱃지</h2><a href="/level#badges">전체 보기 ›</a></div>
      ${groups
        .map((g) => `<h3 class="bg-h">${g}</h3><div class="badge-grid">${BADGES.filter((b) => b.group === g)
          .map((b) => `<button type="button" class="badge-cell ${owned.has(b.id) ? 'on' : ''}" data-b="${b.id}">${badgeIcon(b)}<span>${esc(b.name)}</span></button>`)
          .join('')}</div>`)
        .join('')}
    </section>

    <section class="panel"><div class="panel-h"><h2>저장한 항목</h2><span class="muted">${p.saves.length}개</span></div>
      ${p.saves.length ? `<div class="chips">${p.saves.map((s) => `<a class="chip" href="/item/${esc(s)}" data-iname="${esc(s)}">${esc(s)}</a>`).join('')}</div>` : '<p class="muted">순위 항목에서 ‘저장’을 누르면 여기에 모여요.</p>'}
    </section>
    <section class="panel"><div class="panel-h"><h2>선구안 기록</h2><a href="/play/predict">1위 맞히기 ›</a></div>
      ${p.preds.length ? `<ul class="plog">${p.preds.map((x) => `<li><span>${esc(x.week)} 판정 · ${esc(x.rank)}</span><small>${esc(x.item)}</small><b>${x.hit === 1 ? '적중' : x.hit === 0 ? '빗나감' : '판정 전'}</b></li>`).join('')}</ul>` : '<p class="muted">아직 예측한 순위가 없어요.</p>'}
      ${p.subs.length ? `<h3 class="bg-h">내 제보</h3><ul class="plog">${p.subs.map((x) => `<li><span>${esc(x.title)}</span><small>${esc(x.code)}</small><b>${esc({ wait_mail: '확인 전', open: '접수', review: '검토 중', adopted: '채택', rejected: '반려', done: '완료' }[x.status] || x.status)}</b></li>`).join('')}</ul>` : ''}
      <p class="muted small">퀴즈 최고 기록: ${SOLO.map((s) => `${esc(s.name)} ${best[s.id] ? esc(fmtScore(s.id, best[s.id].best)) : '-'}`).join(' · ')}</p>
    </section>

    <section class="panel"><div class="panel-h"><h2>최근 점수</h2><a href="/level">점수 받는 법 ›</a></div>
      ${p.log.length ? `<ul class="plog">${p.log.map((l) => `<li><span>${esc(l.label)}</span><small>${timeAgo(l.t)}</small><b class="${l.pts < 0 ? 'neg' : ''}">${l.pts > 0 ? '+' : ''}${l.pts}점</b></li>`).join('')}</ul>` : '<p class="muted">아직 기록이 없어요.</p>'}
    </section>

    <section class="panel"><h2>내 활동</h2>
      <div class="btn-row" style="margin-top:10px"><a class="btn" href="/community?user=${u.id}">내가 쓴 글 ${p.posts}개</a><a class="btn" href="/members">회원 랭킹</a>${u.role !== 'user' ? '<a class="btn dark" href="/admin">관리 화면</a>' : ''}</div>
    </section>

    <section class="panel"><h2>계정</h2>
      <dl class="acct"><div><dt>로그인 방법</dt><dd>${[p.email ? `이메일 (${esc(p.email)})` : '', ...p.providers.map((x) => (x === 'kakao' ? '카카오' : 'Google'))].filter(Boolean).join(', ')}</dd></div><div><dt>가입한 날</dt><dd>${new Date(p.created).toLocaleDateString('ko-KR')}</dd></div></dl>
      <div class="btn-row">${p.hasPassword ? '<button class="btn" id="pwbtn">비밀번호 바꾸기</button>' : ''}<button class="btn" id="logout">로그아웃</button><button class="btn ghost" id="leave">탈퇴하기</button></div>
    </section>`;

  // 가입 직후 환영
  if (q().get('welcome')) {
    const w = store.get('pan.welcome');
    store.set('pan.welcome', null);
    history.replaceState(null, '', '/me');
    if (w) showReward(w);
  }
  $$('[data-b]', root).forEach((el) => {
    el.onclick = () => {
      const b = BADGES.find((x) => x.id === el.dataset.b);
      const s = sheet(`<div class="pop">${badgeIcon(b, `big ${owned.has(b.id) ? '' : 'off'}`)}<small>${owned.has(b.id) ? '받은 뱃지' : '아직 못 받은 뱃지'}</small><h2>${esc(b.name)}</h2><p>${esc(b.desc)}</p><p class="muted">받으면 +${b.pts}점</p></div><button class="btn big" data-x style="margin-top:14px">닫기</button>`);
      s.el.classList.add('pop-sheet');
      $('[data-x]', s.el).onclick = () => s.close();
    };
  });
  $('#edit', root).onclick = () => {
    let av = u.av;
    const s = sheet(`<h2>프로필 고치기</h2>
      <form class="form" id="pf" novalidate>
        <label><span>닉네임 <em>한 달에 두 번까지 바꿀 수 있어요</em></span><input class="inp" id="p-nick" maxlength="10" value="${esc(u.nick)}"></label>
        <label><span>한 줄 소개</span><input class="inp" id="p-bio" maxlength="60" value="${esc(p.bio)}" placeholder="예: 겨울엔 딸기, 여름엔 복숭아"></label>
        <div><span class="lbl2">프로필 색</span><div class="av-pick">${AV_COLORS.map((c, i) => `<button type="button" data-av="${i}" style="background:${c}" aria-label="색 ${i + 1}" aria-pressed="${i === av}"></button>`).join('')}</div></div>
        <p class="form-err" id="p-msg" hidden></p>
        <div class="btn-row"><button class="btn coral" type="submit">저장</button><button class="btn" type="button" data-x>취소</button></div>
      </form>`);
    $$('[data-av]', s.el).forEach((b) => (b.onclick = () => {
      av = Number(b.dataset.av);
      $$('[data-av]', s.el).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    }));
    $('[data-x]', s.el).onclick = () => s.close();
    $('#pf', s.el).onsubmit = async (e) => {
      e.preventDefault();
      const res = await api('/api/me/profile', { method: 'POST', body: { nick: $('#p-nick', s.el).value, bio: $('#p-bio', s.el).value, av } });
      if (res.error) {
        $('#p-msg', s.el).hidden = false;
        $('#p-msg', s.el).textContent = res.error;
        return;
      }
      s.close();
      showReward(res.reward);
      await refreshUser();
      initMe();
    };
  };
  const pwbtn = $('#pwbtn', root);
  if (pwbtn) {
    pwbtn.onclick = () => {
      const s = sheet(`<h2>비밀번호 바꾸기</h2><form class="form" id="pwf" novalidate>
        <label><span>지금 비밀번호</span><input class="inp" type="password" id="cur" autocomplete="current-password"></label>
        <label><span>새 비밀번호 <em>글자와 숫자를 섞어 8자 이상</em></span><input class="inp" type="password" id="nw" autocomplete="new-password"></label>
        <p class="form-err" id="pw-msg" hidden></p>
        <div class="btn-row"><button class="btn coral" type="submit">바꾸기</button><button class="btn" type="button" data-x>취소</button></div></form>`);
      $('[data-x]', s.el).onclick = () => s.close();
      $('#pwf', s.el).onsubmit = async (e) => {
        e.preventDefault();
        const res = await api('/api/me/password', { method: 'POST', body: { current: $('#cur', s.el).value, password: $('#nw', s.el).value } });
        if (res.error) {
          $('#pw-msg', s.el).hidden = false;
          $('#pw-msg', s.el).textContent = res.error;
          return;
        }
        s.close();
        toast('비밀번호를 바꿨어요. 다른 기기는 로그아웃됐어요.');
      };
    };
  }
  $('#logout', root).onclick = async () => {
    await api('/api/auth/logout', { method: 'POST' });
    location.href = '/';
  };
  $('#leave', root).onclick = () => {
    const s = sheet(`<h2>정말 탈퇴할까요?</h2>
      <p>포인트, 등급, 뱃지, 기록이 모두 지워지고 되돌릴 수 없어요. 쓴 글과 댓글은 ‘탈퇴한 회원’ 이름으로 남으니, 지우고 싶은 글은 먼저 직접 지워 주세요.</p>
      <form class="form" id="lf" novalidate>
        ${p.hasPassword ? '<label><span>비밀번호</span><input class="inp" type="password" id="l-pw" autocomplete="current-password"></label>' : '<label><span>확인을 위해 ‘탈퇴’라고 적어 주세요</span><input class="inp" id="l-cf"></label>'}
        <p class="form-err" id="l-msg" hidden></p>
        <div class="btn-row"><button class="btn dark" type="submit">탈퇴하기</button><button class="btn" type="button" data-x>계속 쓸게요</button></div>
      </form>`);
    $('[data-x]', s.el).onclick = () => s.close();
    $('#lf', s.el).onsubmit = async (e) => {
      e.preventDefault();
      const body = p.hasPassword ? { password: $('#l-pw', s.el).value } : { confirm: $('#l-cf', s.el).value.trim() };
      const res = await api('/api/me/delete', { method: 'POST', body });
      if (res.error) {
        $('#l-msg', s.el).hidden = false;
        $('#l-msg', s.el).textContent = res.error;
        return;
      }
      location.href = '/';
    };
  };
}

// ── 랭킹 ──
export async function initRank() {
  const root = $('#rank');
  const st = { kind: ['week', 'month', 'total', 'scout', 'game'].includes(q().get('kind')) ? q().get('kind') : 'week', game: soloById[q().get('game')] ? q().get('game') : SOLO[0].id };
  root.innerHTML = `
    <div class="seg" id="rk">${[['week', '이번 주'], ['month', '최근 30일'], ['total', '누적'], ['scout', '선구안'], ['game', '퀴즈']].map(([k, l]) => `<button data-v="${k}" aria-pressed="${k === st.kind}">${l}</button>`).join('')}</div>
    <div class="chips rk-games" id="rg" hidden>${SOLO.map((s) => `<button class="chip" data-g="${s.id}" aria-pressed="${s.id === st.game}">${esc(s.name)}</button>`).join('')}</div>
    <p class="hint" id="rk-note"></p>
    <div id="rk-me"></div>
    <ol class="rank-list" id="rk-list"><li class="muted">불러오는 중이에요…</li></ol>`;
  const NOTE = { week: '월요일 0시부터 지금까지 모은 점수 순위예요. 매주 새로 시작해요.', month: '최근 30일 동안 모은 점수 순위예요.', total: '가입한 뒤로 모은 점수 전체 순위예요.', scout: '제보 채택, 제보 항목 TOP 10, 1위 예측 적중으로 받은 점수만 더한 ‘먼저 알아본 사람’ 순위예요.', game: '유행어 퀴즈 최고 기록 순위예요.' };
  async function load() {
    $('#rg', root).hidden = st.kind !== 'game';
    $('#rk-note', root).textContent = NOTE[st.kind];
    history.replaceState(null, '', `/members?kind=${st.kind}${st.kind === 'game' ? `&game=${st.game}` : ''}`);
    const r = await api(`/api/league?kind=${st.kind}&game=${st.game}`);
    const list = $('#rk-list', root);
    if (r.error) return (list.innerHTML = `<li class="muted">${esc(r.error)}</li>`);
    const val = (v) => (st.kind === 'game' ? fmtScore(st.game, v) : `${Number(v).toLocaleString()}점`);
    const m = await me();
    $('#rk-me', root).innerHTML = m.user
      ? `<div class="rank-me">${avatar(m.user, 34)}<span><b>${esc(m.user.nick)}</b><small>${r.me && r.me.rank ? `${r.me.rank}위` : r.me && r.me.value != null ? '50위 밖' : st.kind === 'game' ? '아직 기록이 없어요' : '아직 순위 밖'}</small></span><b>${r.me && r.me.value != null ? val(r.me.value) : st.kind === 'game' ? `<a class="btn sm coral" href="/play/${st.game}">도전하기</a>` : '-'}</b></div>`
      : `<div class="rank-me guest"><span>로그인하면 내 순위가 여기에 나와요.</span><a class="btn sm coral" href="/login?next=/members">로그인</a></div>`;
    list.innerHTML = r.rows.length
      ? r.rows.map((x, i) => `<li class="${i < 3 ? `top t${i + 1}` : ''}${m.user && m.user.id === x.id ? ' mine' : ''}"><span class="no">${i + 1}</span>${avatar(x, 34)}<span class="who"><b>${esc(x.nick)}</b><small>Lv.${x.lv} ${esc(x.lvName)}</small></span><b class="val">${val(x.value)}</b></li>`).join('')
      : `<li class="muted">아직 순위에 오른 사람이 없어요. 첫 주인공이 되어 보세요.</li>`;
  }
  seg($('#rk', root), (v) => {
    st.kind = v;
    load();
  });
  $('#rg', root).onclick = (e) => {
    const b = e.target.closest('[data-g]');
    if (!b) return;
    st.game = b.dataset.g;
    $$('[data-g]', root).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    load();
  };
  load();
}

// 등급 안내 페이지에서 내 등급 표시
export async function initLevel() {
  const m = await me();
  if (!m.user) return;
  const row = document.querySelector(`[data-lv="${m.user.level.lv}"]`);
  if (row) row.classList.add('mine');
  const el = $('#lv-me');
  if (el) el.innerHTML = `${avatar(m.user, 34)}<span><b>${esc(m.user.nick)}</b><small>지금 Lv.${m.user.level.lv} ${esc(m.user.level.name)}${m.user.level.next ? ` · 다음 등급까지 ${(m.user.level.next.min - m.user.points).toLocaleString()}점` : ''}</small></span><b>${m.user.points.toLocaleString()}점</b>`;
  void LEVELS;
}
