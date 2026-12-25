// 요즘랭킹 화면 기능 — 방문 기록, 투표, 공유, 저장, 한줄평, 광고 자리, 양자택일, 제보센터, 검색, 의견 보내기
import { $, $$, esc, store, toast, pageData, sheet } from './util.js';
import { api, me, showReward, timeAgo, avatar, needLogin } from './api.js';

// 브라우저마다 무작위 번호(개인을 알아볼 수 없는 값). 투표·양자택일·방문 기록에 쓴다.
export function vid() {
  let v = store.get('yz.vid');
  if (!v || !/^[a-z0-9]{12,40}$/.test(v)) {
    v = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('') + Date.now().toString(36);
    store.set('yz.vid', v);
    store.set('yz.fresh', 1);
  }
  return v;
}
function sid() {
  let s = null;
  try {
    s = sessionStorage.getItem('yz.sid');
    if (!s) {
      s = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join('');
      sessionStorage.setItem('yz.sid', s);
    }
  } catch {}
  return s || 'nosession0';
}

export function initTrack() {
  if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl || store.get('yz.notrack')) return;
  const fresh = !store.get('yz.vid');
  const v = vid();
  const q = new URLSearchParams(location.search);
  const body = { p: location.pathname, r: document.referrer, vid: v, sid: sid(), fresh: fresh ? 1 : 0, utm: q.get('utm_source') || q.get('src') || '' };
  const send = () => {
    try {
      const b = JSON.stringify(body);
      if (navigator.sendBeacon) navigator.sendBeacon('/api/hit', new Blob([b], { type: 'application/json' }));
      else fetch('/api/hit', { method: 'POST', body: b, headers: { 'content-type': 'application/json' }, keepalive: true });
    } catch {}
  };
  if (document.visibilityState === 'prerender') document.addEventListener('visibilitychange', send, { once: true });
  else send();
}

export function initFeedback() {
  $$('[data-feedback]').forEach((f) => {
    f.onsubmit = async (e) => {
      e.preventDefault();
      const ta = $('textarea', f);
      const r = await api('/api/feedback', { method: 'POST', body: { body: ta.value, path: location.pathname } });
      if (r.error) return toast(r.error);
      ta.value = '';
      toast('고마워요. 꼼꼼히 읽어 볼게요.');
    };
  });
}

// ── 공유
async function share(title) {
  const url = location.href.split('#')[0];
  const text = `${title} — 요즘랭킹`;
  try {
    if (navigator.share) {
      await navigator.share({ title: text, url });
      return true;
    }
  } catch {
    return false;
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    toast('주소를 복사했어요.');
    return true;
  } catch {
    sheet(`<h2>주소 복사</h2><input class="in" value="${esc(url)}" readonly onclick="this.select()"><button class="btn big" data-x style="margin-top:10px">닫기</button>`).el.querySelector('[data-x]').onclick = (e) => e.target.closest('.sheet-bg').remove();
    return false;
  }
}
function initShare() {
  $$('[data-share]').forEach((b) => {
    b.onclick = async () => {
      const ok = await share(b.dataset.share);
      const d = pageData();
      const item = d.item || (d.items && d.items[0] && d.items[0].s);
      if (ok && item) api('/api/react', { method: 'POST', body: { k: 'share', item, vid: vid() } });
    };
  });
}

// ── 광고 자리(광고가 있을 때만 보임, ‘광고’ 표시)
export async function initAds() {
  const slots = $$('[data-ad]');
  if (!slots.length) return;
  const r = await api(`/api/ads?slots=${slots.map((s) => s.dataset.ad).join(',')}`);
  if (r.error) return;
  slots.forEach((el) => {
    const ad = r[el.dataset.ad];
    if (!ad) return;
    el.innerHTML = `<a class="ad-card" href="${ad.href}" rel="sponsored noopener" target="_blank">${ad.img ? `<img src="${esc(ad.img)}" alt="" loading="lazy">` : ''}<span class="ad-t"><em class="ad-label">광고</em><b>${esc(ad.title)}</b>${ad.sub ? `<small>${esc(ad.sub)}</small>` : ''}${ad.advertiser ? `<small class="muted">${esc(ad.advertiser)}</small>` : ''}</span></a>`;
    el.hidden = false;
  });
}

// ── 투표(순위 페이지)
function paintVotes(list, counts, my) {
  $$('[data-vc]', list).forEach((em) => {
    const n = counts[em.dataset.vc] || 0;
    em.textContent = n ? n.toLocaleString() : '';
  });
  $$('.vote-btn', list).forEach((b) => {
    const on = my && b.dataset.vote === my;
    b.classList.toggle('on', !!on);
    b.disabled = !!my;
    $('span', b).textContent = on ? '투표함' : '한 표';
  });
  list.classList.toggle('voted', !!my);
  const g = $('#vote-guide');
  if (g && my) {
    const row = list.querySelector(`[data-item="${my}"] .rk-main b`);
    g.innerHTML = `<svg class="ico"><use href="#i-check"/></svg><span>오늘은 <b>${esc(row ? row.textContent : '')}</b>에 한 표 줬어요. 내일 다시 투표할 수 있어요. 결과는 다음 판(07·18·23시)에 반영돼요.</span>`;
    g.classList.add('done');
  }
}
async function initVote() {
  const list = $('.rk-list.can-vote');
  if (!list) return;
  const rank = list.dataset.rank;
  const v = vid();
  const st = await api(`/api/ranking/${rank}?vid=${v}`);
  if (!st.error) paintVotes(list, st.counts || {}, st.my);
  list.addEventListener('click', async (e) => {
    const b = e.target.closest('.vote-btn');
    if (!b || b.disabled) return;
    b.disabled = true;
    const r = await api('/api/vote', { method: 'POST', body: { rank, item: b.dataset.vote, vid: v } });
    if (r.error) {
      b.disabled = false;
      return toast(r.error);
    }
    paintVotes(list, r.counts || {}, r.my);
    if (r.already) toast('오늘은 이미 이 순위에 투표했어요.');
    else {
      toast(r.held ? '투표를 받았어요. 같은 곳에서 표가 많아 확인 뒤 반영돼요.' : '한 표 보탰어요!');
      showReward(r.reward);
      const m = await me();
      if (!m.user && !store.get('yz.joinhint')) {
        store.set('yz.joinhint', 1);
        setTimeout(() => toast('가입하면 내 표가 2표로 세어지고 점수가 쌓여요.', 3200), 2400);
      }
    }
  });
}

// ── 저장
async function initSave() {
  const b = $('[data-save]');
  if (!b) return;
  const slug = b.dataset.save;
  const local = new Set(store.get('yz.saves', []));
  const paint = (on) => {
    b.classList.toggle('on', on);
    $('span', b).textContent = on ? '저장함' : '저장';
  };
  paint(local.has(slug));
  b.onclick = async () => {
    const on = !b.classList.contains('on');
    const m = await me();
    if (m.user) {
      const r = await api('/api/save', { method: 'POST', body: { item: slug, on } });
      if (r.error) return toast(r.error);
    }
    on ? local.add(slug) : local.delete(slug);
    store.set('yz.saves', [...local].slice(-200));
    paint(on);
    toast(on ? (m.user ? '저장했어요. 내 것에서 다시 볼 수 있어요.' : '이 기기에 저장했어요. 로그인하면 어디서나 볼 수 있어요.') : '저장을 풀었어요.');
  };
}

// ── 한줄평
async function initNotes() {
  const box = $('[data-notes]');
  if (!box) return;
  const item = box.dataset.notes;
  const ul = $('.note-list', box);
  const load = async () => {
    const r = await api(`/api/notes?item=${item}`);
    if (r.error) return (ul.innerHTML = `<li class="muted">${esc(r.error)}</li>`);
    ul.innerHTML = r.rows.length
      ? r.rows.map((n) => `<li data-id="${n.id}">${avatar(n, 28)}<div><p>${esc(n.body)}</p><small>${esc(n.nick)} · Lv.${n.lv} · ${timeAgo(n.t)}</small></div><span class="n-acts"><button type="button" class="lk${n.liked ? ' on' : ''}" data-act="like" aria-label="공감">♥ ${n.likes || ''}</button>${n.mine ? '<button type="button" data-act="delete">지우기</button>' : '<button type="button" data-act="report">신고</button>'}</span></li>`).join('')
      : '<li class="muted">아직 한줄평이 없어요. 첫 한마디를 남겨 주세요.</li>';
  };
  load();
  $('[data-note-form]', box).onsubmit = async (e) => {
    e.preventDefault();
    const m = await me();
    if (!m.user) return needLogin('로그인하면 한줄평을 남기고 점수를 받을 수 있어요.');
    const inp = $('input', e.target);
    const r = await api('/api/notes', { method: 'POST', body: { item, body: inp.value } });
    if (r.error) return toast(r.error);
    inp.value = '';
    showReward(r.reward);
    load();
  };
  ul.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const m = await me();
    if (!m.user) return needLogin();
    const id = b.closest('li').dataset.id;
    if (b.dataset.act === 'report' && !confirm('이 한줄평을 신고할까요?')) return;
    if (b.dataset.act === 'delete' && !confirm('이 한줄평을 지울까요?')) return;
    const r = await api(`/api/notes/${id}/${b.dataset.act}`, { method: 'POST' });
    if (r.error) return toast(r.error);
    if (b.dataset.act === 'report') toast('신고를 받았어요.');
    if (r.reward) showReward(r.reward);
    load();
  });
}

// ── 오늘의 양자택일(홈·놀이)
export async function mountPoll(el) {
  if (!el) return;
  const v = vid();
  const paint = (r) => {
    const tot = r.counts[0] + r.counts[1];
    const pct = (i) => (tot ? Math.round((r.counts[i] / tot) * 100) : 0);
    el.innerHTML = `<p class="eyebrow">오늘의 양자택일</p><h2>둘 중 하나만 고른다면?</h2>
<div class="poll${r.my != null ? ' done' : ''}">${[r.a, r.b].map((t, i) => `<button type="button" class="poll-opt${r.my === i ? ' on' : ''}" data-pick="${i}"${r.my != null ? ' disabled' : ''}><b>${esc(t)}</b>${r.my != null ? `<span class="pbar"><i style="width:${pct(i)}%"></i></span><em>${pct(i)}%</em>` : ''}</button>`).join('<span class="vs">VS</span>')}</div>
<p class="muted small">${r.my != null ? `${tot.toLocaleString()}명이 골랐어요. 내일 새 질문이 나와요.` : '가입 없이도 고를 수 있어요. 회원은 점수 +5'}</p>`;
    $$('[data-pick]', el).forEach((b) => {
      b.onclick = async () => {
        const x = await api('/api/poll', { method: 'POST', body: { pick: Number(b.dataset.pick), vid: v } });
        if (x.error) return toast(x.error);
        paint(x);
        showReward(x.reward);
      };
    });
  };
  const r = await api(`/api/poll?vid=${v}`);
  if (r.error) return (el.innerHTML = `<p class="muted">${esc(r.error)}</p>`);
  paint(r);
}

// 홈: 최근 신상 제보
async function subMini() {
  const ul = $('#sub-mini');
  if (!ul) return;
  const r = await api('/api/submit/board');
  if (r.error || !r.rows.length) return;
  ul.innerHTML = r.rows.slice(0, 3).map((x) => `<li><span class="k">${x.ad ? '광고' : esc(x.kind)}</span><a href="/submit/board">${esc(x.title)}</a><small>${timeAgo(x.t)}</small></li>`).join('');
}

// 항목 조회(사이트 반응) — 같은 브라우저는 하루 한 번만 센다
function reactView() {
  const d = pageData();
  if (d.item) setTimeout(() => api('/api/react', { method: 'POST', body: { k: 'view', item: d.item, vid: vid() } }), 1500);
}

// ── 제보센터
const KINDS = [
  ['trend', '유행 제보', '요즘 뜨는 밈·디저트·카페·팝업을 알려 주세요.'],
  ['new', '신상 제보', '새로 나온 제품·메뉴·전시를 알려 주세요. 직접 만든 제품도 괜찮아요.'],
  ['fix', '정정·이의', '순위나 설명에 틀린 내용이 있으면 알려 주세요.'],
  ['ad', '광고·협찬 문의', '광고 자리, 분야 스폰서, 브랜드 투표 문의'],
];
const CATS = [['trend', '트렌드·밈'], ['culture', '문화·콘텐츠'], ['food', '먹거리'], ['dessert', '디저트'], ['cafe', '카페'], ['hot', '핫플·팝업']];
export async function initSubmit() {
  const root = $('#submit-form');
  if (!root) return;
  const q = new URLSearchParams(location.search);
  const m = await me();
  const cfg = await api('/api/config');
  let kind = KINDS.some((k) => k[0] === q.get('kind')) ? q.get('kind') : 'trend';
  const draw = () => {
    const ad = kind === 'ad';
    root.innerHTML = `<div class="seg kinds" role="tablist">${KINDS.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${k === kind}">${l}</button>`).join('')}</div>
<p class="muted">${esc(KINDS.find((k) => k[0] === kind)[2])}</p>
<form class="sub-form" novalidate>
${ad ? `<label><span>회사·브랜드</span><input class="in" name="company" maxlength="60" required></label><label><span>담당자 이름</span><input class="in" name="name" maxlength="40" required></label>` : `<label><span>분야</span><select class="in" name="cat">${CATS.map(([c, l]) => `<option value="${c}"${q.get('cat') === c ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`}
<label><span>${ad ? '문의 제목' : kind === 'fix' ? '고칠 항목·순위' : '이름(무엇인가요?)'}</span><input class="in" name="title" maxlength="80" required value="${esc(q.get('item') ? `${q.get('item')} 정정` : '')}" placeholder="${ad ? '예) 디저트 분야 스폰서 문의' : '예) 머랭롤'}"></label>
<label><span>설명</span><textarea class="ta" name="body" rows="5" maxlength="1500" required placeholder="${ad ? '원하시는 광고 자리, 기간, 예산을 적어 주세요.' : '무엇인지, 왜 뜨는지, 언제부터, 어디서 볼 수 있는지 적어 주세요. 기사나 SNS 링크가 있으면 검토가 빨라요.'}"></textarea></label>
<label><span>참고 링크 <em>선택</em></span><input class="in" name="url" type="url" maxlength="400" placeholder="https://"></label>
${!ad && kind !== 'fix' ? '<label class="chk"><input type="checkbox" name="owner"> <span>내가 만든·판매하는 제품이에요 (‘본인 홍보’로 표시돼요)</span></label>' : ''}
<label><span>이메일 ${m.user && !ad ? '<em>선택</em>' : ''}</span><input class="in" name="email" type="email" maxlength="200" placeholder="결과를 알려 드릴 주소" ${m.user && !ad ? '' : 'required'}></label>
<label class="chk"><input type="checkbox" name="agree" required> <span>개인정보 수집·이용에 동의해요. (이메일·이름: 접수 확인과 결과 안내 목적, 1년 보관 후 삭제)</span></label>
${cfg.turnstile ? `<div class="cf-turnstile" data-sitekey="${esc(cfg.turnstile)}"></div>` : ''}
<p class="form-err" hidden></p>
<button class="btn red big" type="submit">${ad ? '문의 보내기' : '제보 보내기'}</button>
<p class="muted small">${ad ? '광고는 정해진 자리에 ‘광고’로 표시해 보여 드리고, 순위에는 영향을 주지 않아요.' : '제보는 무료예요. 운영자가 확인한 뒤 순위 후보로 올리며, 순위를 보장하지는 않아요. 회원이 보낸 제보가 채택되면 +100점.'}</p>
</form>`;
    if (cfg.turnstile && !document.querySelector('script[src*="turnstile"]')) {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
      s.async = true;
      document.head.appendChild(s);
    } else if (cfg.turnstile && window.turnstile) window.turnstile.render($('.cf-turnstile', root));
    $$('[data-k]', root).forEach((b) => (b.onclick = () => ((kind = b.dataset.k), draw())));
    $('form', root).onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      const fd = new FormData(f);
      const body = Object.fromEntries(fd.entries());
      body.kind = kind;
      body.agree = !!f.agree.checked;
      body.owner = !!(f.owner && f.owner.checked);
      body.ts = fd.get('cf-turnstile-response') || '';
      const err = $('.form-err', f);
      const btn = $('button[type=submit]', f);
      btn.disabled = true;
      const r = await api('/api/submit', { method: 'POST', body });
      btn.disabled = false;
      if (r.error) {
        err.textContent = r.error;
        err.hidden = false;
        return;
      }
      showReward(r.reward);
      root.innerHTML = `<div class="done-box"><h2>${kind === 'ad' ? '문의를 받았어요' : '제보를 받았어요'}</h2><p>접수번호 <b class="code">${esc(r.code)}</b></p><p>${r.needMail ? `${esc(body.email)} 로 확인 메일을 보냈어요. 메일의 링크를 눌러야 검토가 시작돼요.` : r.mailed === false && !m.user ? '운영자가 확인한 뒤 적어 주신 이메일로 결과를 알려 드려요.' : '운영자가 확인한 뒤 결과를 알려 드려요.'}</p><div class="btns"><a class="btn" href="/submit/board">신상 제보함 보기</a><a class="btn" href="/submit">하나 더 제보하기</a></div></div>`;
    };
  };
  draw();
  const ck = $('#check-form');
  if (ck) {
    ck.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(ck);
      const r = await api(`/api/submit/check?code=${encodeURIComponent(fd.get('code'))}&email=${encodeURIComponent(fd.get('email'))}`);
      $('#check-out').innerHTML = r.error ? `<p class="form-err">${esc(r.error)}</p>` : `<div class="check-res"><b>${esc(r.title)}</b><span>${esc(r.kind)} · ${esc(r.status)}</span>${r.memo ? `<p>${esc(r.memo)}</p>` : ''}<small>${new Date(r.created).toLocaleDateString('ko-KR')} 접수</small></div>`;
    };
  }
}
export async function initSubBoard() {
  const root = $('#sub-board');
  if (!root) return;
  const st = { cat: '', page: 1 };
  const load = async () => {
    const r = await api(`/api/submit/board?cat=${st.cat}&page=${st.page}`);
    if (r.error) return (root.innerHTML = `<p class="muted">${esc(r.error)}</p>`);
    $('#sb-list').innerHTML = r.rows.length
      ? r.rows.map((x) => `<li class="sb-row${x.ad ? ' ad' : ''}"><div class="sb-tags">${x.ad ? '<em class="ad-label">광고</em>' : ''}<span class="k">${esc(x.kind)}</span>${x.owner ? '<span class="k own">본인 홍보</span>' : ''}${x.ai ? '<span class="k ai">AI 대리 제보</span>' : ''}${x.adopted ? '<span class="k ok">후보 채택</span>' : ''}<small>${timeAgo(x.t)}</small></div><b>${esc(x.title)}</b><p>${esc(x.body)}</p>${x.url ? `<a href="${esc(x.url)}" rel="nofollow ugc noopener" target="_blank" class="small">참고 링크 ↗</a>` : ''}</li>`).join('')
      : '<li class="muted">아직 공개된 제보가 없어요.</li>';
    $('#sb-more').hidden = !r.more;
  };
  root.innerHTML = `<div class="chips">${[['', '전체'], ...CATS].map(([c, l]) => `<button class="chip" data-c="${c}" aria-pressed="${c === st.cat}">${l}</button>`).join('')}</div><ul class="sb-list" id="sb-list"><li class="muted">불러오는 중이에요…</li></ul><button class="btn" id="sb-more" hidden>더 보기</button>`;
  $$('[data-c]', root).forEach((b) => (b.onclick = () => {
    st.cat = b.dataset.c;
    st.page = 1;
    $$('[data-c]', root).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    load();
  }));
  $('#sb-more').onclick = () => {
    st.page++;
    load();
  };
  load();
}
export async function initVerify() {
  const root = $('#verify');
  if (!root) return;
  const t = new URLSearchParams(location.search).get('t');
  const r = await api('/api/submit/verify', { method: 'POST', body: { t } });
  root.innerHTML = r.error ? `<h1>확인하지 못했어요</h1><p class="muted">${esc(r.error)}</p><a class="btn" href="/submit">제보센터로</a>` : `<h1>이메일을 확인했어요</h1><p>${esc(r.kind)} <b>${esc(r.code)}</b> 검토를 시작할게요. 결과는 메일로 알려 드려요.</p><div class="btns"><a class="btn red" href="/submit/board">신상 제보함 보기</a><a class="btn" href="/">홈으로</a></div>`;
}

// ── 사이트 검색
export async function initSearch() {
  const f = $('#search-form');
  if (!f) return;
  const out = $('#search-out');
  const inp = $('input', f);
  const run = async () => {
    const qv = inp.value.trim();
    history.replaceState(null, '', qv ? `/search?q=${encodeURIComponent(qv)}` : '/search');
    if (!qv) return (out.innerHTML = '');
    const r = await api(`/api/search?q=${encodeURIComponent(qv)}`);
    if (r.error) return (out.innerHTML = `<p class="muted">${esc(r.error)}</p>`);
    out.innerHTML = `${r.rankings.length ? `<h2>순위</h2><div class="chips">${r.rankings.map((x) => `<a class="chip" href="/rank/${x.cat}/${x.slug}">${esc(x.title)}</a>`).join('')}</div>` : ''}
<h2>항목 ${r.items.length}개</h2>${r.items.length ? `<ul class="s-list">${r.items.map((x) => `<li><a href="/item/${x.slug}"><b>${esc(x.name)}</b><small>${esc(x.line)}</small></a></li>`).join('')}</ul>` : `<p class="muted">찾는 게 없나요? <a href="/submit?kind=trend">제보해 주세요</a>.</p>`}`;
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    run();
  };
  const q0 = new URLSearchParams(location.search).get('q');
  if (q0) {
    inp.value = q0;
    run();
  }
}

// 내 것 화면: 저장한 항목 이름 붙이기
export async function initMeExtra() {
  const chips = $$('[data-iname]');
  if (!chips.length) return;
  const r = await api('/api/items');
  if (r.error) return;
  const names = {};
  r.rankings.forEach((x) => x.items.forEach((i) => (names[i.s] = i.n)));
  chips.forEach((c) => names[c.dataset.iname] && (c.textContent = names[c.dataset.iname]));
}


// ── 한눈에 랭킹: 주제 거르기, 아는 것 체크, 공유
function initListsIndex() {
  const btns = $$('.ls-filter [data-f]');
  btns.forEach((b) => {
    b.onclick = () => {
      btns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      $$('[data-list] .ls-card').forEach((c) => { c.hidden = !!b.dataset.f && c.dataset.cat !== b.dataset.f; });
    };
  });
}
function initListPage() {
  const doc = $('.ls-doc');
  if (!doc) return;
  const slug = doc.dataset.slug;
  const n = Number(doc.dataset.n);
  const key = `ls:${slug}`;
  const tally = $('[data-tally]');
  let on = new Set(store.get(key, []));
  const cells = $$('.lc-b', doc);
  const paint = () => {
    cells.forEach((b, i) => b.setAttribute('aria-pressed', String(on.has(i))));
    if (on.size) tally.innerHTML = `${n}개 중 <em>${on.size}개</em> 알고 있어요`;
    else tally.textContent = doc.dataset.check;
  };
  cells.forEach((b, i) => {
    b.onclick = () => {
      if (on.has(i)) on.delete(i);
      else on.add(i);
      store.set(key, [...on]);
      paint();
    };
  });
  paint();
  const url = location.origin + location.pathname;
  const text = () => (on.size ? `${doc.dataset.title} — 나는 ${n}개 중 ${on.size}개 알았어요. 너는?` : `${doc.dataset.title} — 몇 개나 알아요?`);
  const log = (how) => {
    api('/api/ev', { method: 'POST', body: { k: `list_${how}` } }).catch(() => {});
    api('/api/ev', { method: 'POST', body: { k: `ls:${slug}` } }).catch(() => {});
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${text()} ${url}`);
      toast('링크를 복사했어요. 단톡방에 붙여 넣어 보세요.');
    } catch {
      sheet(`<h2>링크 복사</h2><input class="in" value="${esc(url)}" readonly onclick="this.select()"><button class="btn big" data-x style="margin-top:10px">닫기</button>`).el.querySelector('[data-x]').onclick = (e) => e.target.closest('.sheet-bg').remove();
    }
  };
  const sb = $('[data-ls-share]');
  if (sb) sb.onclick = async () => {
    log('native');
    if (navigator.share) {
      try { await navigator.share({ title: doc.dataset.title, text: text(), url }); } catch {}
      return;
    }
    copy();
  };
  const cb = $('[data-ls-copy]');
  if (cb) cb.onclick = () => { log('copy'); copy(); };
  const xb = $('[data-ls-x]');
  if (xb) xb.onclick = () => { log('x'); xb.href = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text())}&url=${encodeURIComponent(url)}`; };
  const fb = $('[data-ls-fb]');
  if (fb) fb.onclick = () => log('fb');
  const ib = $('[data-ls-img]');
  if (ib) ib.onclick = () => log('img');
}

export function initSitePage(app) {
  initShare();
  initAds();
  if (app === 'home') {
    mountPoll($('[data-poll]'));
    subMini();
  }
  if (app === 'rank') initVote();
  if (app === 'item') {
    initSave();
    initNotes();
    reactView();
  }
  if (app === 'submit') initSubmit();
  if (app === 'subboard') initSubBoard();
  if (app === 'verify') initVerify();
  if (app === 'search') initSearch();
  if (app === 'lists') initListsIndex();
  if (app === 'list') initListPage();
  if (app === 'me') setTimeout(initMeExtra, 600);
}
