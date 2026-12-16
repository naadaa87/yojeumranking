// 관리 화면: KPI, 검토 대기함, 순위·항목, 자동 갱신, 투표, 제보·문의, 한줄평, 랭킹몰, 광고, 패밀리, 의견, 검색 노출
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (n) => (n == null ? '-' : Number(n).toLocaleString('ko-KR'));
const date = (t) => (t ? new Date(t).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) : '-');
const kst = (d = 0) => new Date(Date.now() + 9 * 3600000 + d * 86400000).toISOString().slice(0, 10);
const post = (api, path, body) => api(path, { method: 'POST', body: JSON.stringify(body) });
const ED = { am: '아침판', pm: '저녁판', night: '밤판', first: '첫판', manual: '수동', cleanup: '정리', bot: '봇 점검' };
const CAT = { trend: '트렌드·밈', culture: '문화', food: '먹거리', dessert: '디저트', cafe: '카페', hot: '핫플' };
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const SRC = { direct: '직접 방문·북마크', naver: '네이버', google: '구글', 'daum·kakao': '다음·카카오', bing: '빙', instagram: '인스타그램', facebook: '페이스북', youtube: '유튜브', x: 'X', threads: '스레드', tiktok: '틱톡', chatgpt: 'ChatGPT', perplexity: 'Perplexity', claude: 'Claude', gemini: 'Gemini', copilot: 'Copilot', family: '패밀리 사이트', other: '그 밖의 사이트' };
const srcName = (s) => (s.startsWith('utm:') ? `캠페인 · ${s.slice(4)}` : SRC[s] || s);
const DEV = { mobile: '휴대폰', tablet: '태블릿', desktop: 'PC' };
const LANG = { ko: '한국어', en: '영어', zh: '중국어', ja: '일본어' };
const EV = { vote: '순위 투표', poll: '양자택일', note: '한줄평', share: '공유', search: '사이트 검색', submit: '제보 접수', submit_ok: '제보 이메일 확인', submit_api: 'API 제보', adopt: '제보 채택', inquiry: '광고·협찬 문의', mall_click: '랭킹몰 클릭', ad_view: '광고 노출', ad_click: '광고 클릭', fam_click: '패밀리 클릭', play_worldcup: '월드컵' };
const delta = (a, b) => {
  if (!b) return a ? '<span class="kd up">새로 생김</span>' : '<span class="kd">-</span>';
  const p = Math.round(((a - b) / b) * 1000) / 10;
  return `<span class="kd ${p > 0 ? 'up' : p < 0 ? 'down' : ''}">${p > 0 ? '▲' : p < 0 ? '▼' : ''} ${Math.abs(p)}%</span>`;
};
function colChart(rows, key, label, unit = '') {
  const max = Math.max(1, ...rows.map((r) => r[key] || 0));
  return `<div class="kc" role="img" aria-label="${esc(label)}">${rows.map((r, i) => `<div class="kc-c" tabindex="0"><i style="height:${Math.max(r[key] ? 2 : 0, ((r[key] || 0) / max) * 100)}%"></i><span class="kc-tip"><b>${fmt(r[key])}${unit}</b>${esc(r.label)}</span>${rows.length <= 14 || i % Math.ceil(rows.length / 10) === 0 ? `<em>${esc(r.short)}</em>` : ''}</div>`).join('')}</div>`;
}
function hbars(rows, label, val, sub) {
  if (!rows.length) return '<p class="hint">아직 기록이 없어요.</p>';
  const max = Math.max(1, ...rows.map(val));
  return `<div class="kb">${rows.map((r) => `<div><span title="${esc(label(r))}">${esc(label(r))}</span><i><s style="width:${(val(r) / max) * 100}%"></s></i><b>${fmt(val(r))}${sub ? `<small>${esc(sub(r))}</small>` : ''}</b></div>`).join('')}</div>`;
}
const pct = (n, t) => (t ? `${Math.round((n / t) * 1000) / 10}%` : '0%');
function csv(name, rows) {
  const s = rows.map((r) => r.map((x) => `"${String(x == null ? '' : x).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([`\ufeff${s}`], { type: 'text/csv' }));
  a.download = name;
  a.click();
}

// ── KPI
let days = 7;
export async function kpiPane(pane, { api }) {
  const d = await api(`kpi?days=${days}`);
  const c = d.cur;
  const p = d.prev;
  const e = d.events;
  const ep = d.eventsPrev;
  const card = (label, a, b, hint = '') => `<div><small>${label}</small><b>${fmt(a)}</b>${delta(a || 0, b || 0)}${hint ? `<small class="kh">${hint}</small>` : ''}</div>`;
  const daily = d.daily.map((r) => ({ ...r, label: `${r.day} (${WD[new Date(`${r.day}T00:00:00Z`).getUTCDay()]})`, short: r.day.slice(5).replace('-', '/') }));
  const hours = Array.from({ length: 24 }, (_, h) => ({ n: (d.hours.find((x) => x.hour === h) || {}).pv || 0, label: `${h}시`, short: h % 3 ? '' : `${h}시` }));
  const totalSess = d.srcs.reduce((a, b) => a + b.sessions, 0);
  const subN = (f) => d.subs.filter(f).reduce((a, b) => a + b.n, 0);
  const received = subN((x) => x.kind !== 'ad');
  const verified = subN((x) => x.kind !== 'ad' && x.status !== 'wait_mail');
  const adopted = subN((x) => x.kind !== 'ad' && x.status === 'adopted');
  const inquiries = subN((x) => x.kind === 'ad');
  const ai = subN((x) => x.via === 'api');
  const botTotal = d.bots.reduce((a, b) => a + b.n, 0);
  const botBy = {};
  d.bots.forEach((b) => (botBy[b.bot] = (botBy[b.bot] || 0) + b.n));
  const pages = (s) => (s === '/' ? '홈' : s);
  pane.innerHTML = `
<div class="kpi-bar"><div class="seg">${[[1, '오늘'], [7, '7일'], [30, '30일'], [90, '90일']].map(([n, l]) => `<button type="button" data-d="${n}" aria-pressed="${n === days}">${l}</button>`).join('')}</div><span class="muted">${esc(d.from)} ~ ${esc(d.to)} · 앞 기간과 비교</span><button type="button" class="btn sm" id="k-csv">CSV 받기</button></div>
<h3 class="kh3">방문</h3>
<div class="adm-cards k6">${card('방문자', c.visitors, p.visitors)}${card('새 방문자', c.fresh, p.fresh)}${card('세션', c.sessions, p.sessions)}${card('페이지뷰', c.pv, p.pv)}${card('세션당 페이지', c.sessions ? Math.round((c.pv / c.sessions) * 10) / 10 : 0, p.sessions ? Math.round((p.pv / p.sessions) * 10) / 10 : 0)}${card('이탈률', c.sessions ? Math.round((c.bounce / c.sessions) * 100) : 0, p.sessions ? Math.round((p.bounce / p.sessions) * 100) : 0, '한 페이지만 보고 나간 세션 %')}</div>
<div class="panel"><h2>날짜별 방문자</h2>${colChart(daily, 'visitors', '방문자', '명')}</div>
<h3 class="kh3">참여</h3>
<div class="adm-cards k6">${card('순위 투표', e.vote, ep.vote)}${card('양자택일', e.poll, ep.poll)}${card('한줄평', e.note, ep.note)}${card('공유', e.share, ep.share)}${card('사이트 검색', e.search, ep.search)}${card('월드컵', e.play_worldcup, ep.play_worldcup)}</div>
<h3 class="kh3">회원·커뮤니티</h3>
<div class="adm-cards k6">${card('새 회원', c.joins, p.joins)}${card('가입 전환율', c.visitors ? Math.round((c.joins / c.fresh || 0) * 1000) / 10 : 0, null, '새 회원 ÷ 새 방문자 %')}${card('활동 회원', d.members.active, null)}${card('새 글', d.members.posts, null)}${card('새 댓글', d.members.comments, null)}</div>
<h3 class="kh3">신청·접수 (제보·광고 문의)</h3>
<div class="adm-cards k6">${card('제보 접수', received, null)}${card('이메일 확인', verified, null, received ? `확인율 ${pct(verified, received)}` : '')}${card('후보 채택', adopted, null, verified ? `채택률 ${pct(adopted, verified)}` : '')}${card('AI 대리 제보', ai, null)}${card('광고·협찬 문의', inquiries, ep.inquiry)}</div>
<h3 class="kh3">수익</h3>
<div class="adm-cards k6">${card('랭킹몰 클릭', e.mall_click, ep.mall_click)}${card('광고 노출', e.ad_view, ep.ad_view)}${card('광고 클릭', e.ad_click, ep.ad_click, e.ad_view ? `클릭률 ${pct(e.ad_click || 0, e.ad_view)}` : '')}${card('패밀리 이동', e.fam_click, ep.fam_click)}</div>
<div class="adm-grid">
  <div class="panel"><h2>유입 경로(세션)</h2>${hbars(d.srcs, (r) => srcName(r.src), (r) => r.sessions, (r) => pct(r.sessions, totalSess))}</div>
  <div class="panel"><h2>많이 본 페이지</h2>${hbars(d.pages.slice(0, 15), (r) => pages(r.path), (r) => r.pv, (r) => `${fmt(r.visitors)}명`)}</div>
  <div class="panel"><h2>기기</h2>${hbars(d.devs, (r) => DEV[r.dev] || r.dev, (r) => r.visitors)}</div>
  <div class="panel"><h2>언어 페이지</h2>${hbars(d.langs, (r) => LANG[r.lang] || r.lang, (r) => r.pv, (r) => `${fmt(r.visitors)}명`)}</div>
  <div class="panel"><h2>나라</h2>${hbars(d.countries, (r) => r.country, (r) => r.visitors)}</div>
  <div class="panel"><h2>시간대(페이지뷰)</h2>${colChart(hours, 'n', '시간대')}</div>
  <div class="panel"><h2>검색·AI 봇 방문 <small class="muted">${fmt(botTotal)}회</small></h2>${hbars(Object.entries(botBy).map(([bot, n]) => ({ bot, n })).sort((a, b) => b.n - a.n), (r) => r.bot, (r) => r.n)}<p class="hint">page=페이지, md=마크다운·llms.txt, api=공개 API, meta=사이트맵·robots</p></div>
  <div class="panel"><h2>랭킹몰 많이 누른 상품</h2>${hbars(d.mallTop.filter((x) => x.clicks), (r) => r.title, (r) => r.clicks)}</div>
  <div class="panel wide"><h2>광고 성과</h2>${d.adStats.length ? `<table class="adm-table"><tr><th>자리</th><th>광고</th><th>노출</th><th>클릭</th><th>클릭률</th></tr>${d.adStats.map((a) => `<tr><td>${esc(a.slot)}</td><td>${esc(a.title)}</td><td>${fmt(a.views)}</td><td>${fmt(a.clicks)}</td><td>${pct(a.clicks, a.views)}</td></tr>`).join('')}</table>` : '<p class="hint">이 기간에 나간 광고가 없어요.</p>'}</div>
</div>
<p class="hint">방문 기록은 브라우저마다 무작위 번호로만 구분하고, 봇·관리 화면·추적 거부(DNT/GPC) 방문은 빼요. 400일이 지나면 자동으로 지워져요.</p>`;
  pane.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => ((days = Number(b.dataset.d)), kpiPane(pane, { api }))));
  pane.querySelector('#k-csv').onclick = () => csv(`yojeum-kpi-${d.from}_${d.to}.csv`, [['날짜', '방문자', '세션', '페이지뷰'], ...d.daily.map((r) => [r.day, r.visitors, r.sessions, r.pv]), [], ['이벤트', '횟수'], ...Object.entries(e).map(([k, n]) => [EV[k] || k, n]), [], ['유입', '세션'], ...d.srcs.map((r) => [srcName(r.src), r.sessions]), [], ['페이지', '페이지뷰', '방문자'], ...d.pages.map((r) => [r.path, r.pv, r.visitors])]);
}

// ── 대시보드(오늘 한눈에)
export async function homePane(pane, { api }) {
  const [k, q, jobs, subs] = await Promise.all([api('kpi?days=1'), api('queue'), api('rk/jobs'), api('subs?status=open')]);
  pane.innerHTML = `<div class="adm-cards k6"><div><small>오늘 방문자</small><b>${fmt(k.cur.visitors)}</b></div><div><small>오늘 투표</small><b>${fmt(k.events.vote)}</b></div><div><small>검토 대기</small><b>${fmt(q.rows.length)}</b></div><div><small>새 제보</small><b>${fmt(subs.rows.length)}</b></div><div><small>오늘 가입</small><b>${fmt(k.cur.joins)}</b></div><div><small>랭킹몰 클릭</small><b>${fmt(k.events.mall_click)}</b></div></div>
<div class="adm-grid"><div class="panel"><h2>최근 자동 갱신</h2><ul class="jobs">${jobs.rows.slice(0, 8).map((j) => `<li class="${j.ok ? '' : 'bad'}"><b>${ED[j.kind] || j.kind}</b> ${date(j.at)}<small>${esc(j.note)}</small></li>`).join('') || '<li class="muted">아직 기록이 없어요. ‘자동 갱신’ 탭에서 지금 갱신을 눌러 첫 판을 만들어 보세요.</li>'}</ul></div>
<div class="panel"><h2>연결 상태</h2><ul class="jobs"><li>네이버 데이터랩(검색 관심): ${jobs.naver ? '<b class="ok">연결됨</b>' : '<b class="no">아직 — 편집부 기준값 사용 중</b>'}</li><li>에디터 봇 키(BOT_KEY): ${jobs.bot ? '<b class="ok">있음</b>' : '<b class="no">없음</b>'}</li></ul><p class="hint">비밀 값은 Cloudflare → Workers & Pages → yojeumranking → Settings → Variables and Secrets 에 넣어요.</p></div></div>`;
}

// ── 검토 대기함
let qStatus = 'open';
export async function queuePane(pane, ctx) {
  const { api } = ctx;
  const d = await api(`queue?status=${qStatus}`);
  const rk = await api('rk');
  pane.innerHTML = `<div class="kpi-bar"><div class="seg">${[['open', '대기'], ['ok', '승인'], ['no', '반려']].map(([k, l]) => `<button type="button" data-s="${k}" aria-pressed="${k === qStatus}">${l}</button>`).join('')}</div><span class="hint">에디터 봇(Claude 정기 점검)과 제보 채택으로 올라온 제안이에요. 승인해야 사이트에 반영돼요. 순위 숫자는 계산으로만 바뀌어요.</span></div>
${d.rows.length ? d.rows.map((r) => `<div class="panel q-card" data-id="${r.id}"><div class="kv"><b>#${r.id} ${esc(d.kinds[r.kind] || r.kind)}</b><span class="muted">${esc(r.by)} · ${date(r.created)}</span></div>${r.note ? `<p class="hint">${esc(r.note)}</p>` : ''}<textarea class="ta mono" rows="${Math.min(16, JSON.stringify(r.payload, null, 2).split('\n').length + 1)}" ${r.status === 'open' ? '' : 'readonly'}>${esc(JSON.stringify(r.payload, null, 2))}</textarea>${r.status === 'open' ? `<div class="btn-row"><button class="btn coral sm" data-ok>승인하고 반영</button><button class="btn sm" data-no>반려</button><span class="err"></span></div>` : ''}</div>`).join('') : '<p class="muted">비어 있어요.</p>'}
<details class="panel"><summary><b>새 항목 직접 올리기</b></summary><p class="hint">형식: {"slug":"영문-주소","name":"이름","cat":"dessert","line":"한 줄 설명","body":["설명 문단"],"tags":["태그"],"since":"2026-12","base":50,"kw":"검색어","rankings":["dessert-now"],"i18n":{"en":["Name","Line"]}}</p><textarea class="ta mono" id="q-new" rows="8"></textarea><div class="btn-row"><button class="btn sm" id="q-add">대기함에 올리기</button></div><p class="hint">순위 slug: ${rk.rankings.map((r) => esc(r.slug)).join(', ')}</p></details>`;
  pane.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => ((qStatus = b.dataset.s), queuePane(pane, ctx))));
  pane.querySelectorAll('.q-card').forEach((cd) => {
    const id = cd.dataset.id;
    const err = cd.querySelector('.err');
    const ok = cd.querySelector('[data-ok]');
    if (!ok) return;
    ok.onclick = async () => {
      let payload;
      try {
        payload = JSON.parse(cd.querySelector('textarea').value);
      } catch {
        return (err.textContent = 'JSON 형식이 맞지 않아요.');
      }
      try {
        await post(api, `queue/${id}`, { action: 'ok', payload });
        queuePane(pane, ctx);
      } catch (e) {
        err.textContent = e.message;
      }
    };
    cd.querySelector('[data-no]').onclick = async () => {
      await post(api, `queue/${id}`, { action: 'no' });
      queuePane(pane, ctx);
    };
  });
  pane.querySelector('#q-add').onclick = async () => {
    try {
      const payload = JSON.parse(pane.querySelector('#q-new').value);
      await post(api, 'queue', { kind: 'item_new', payload, note: '관리자가 직접 올림' });
      queuePane(pane, ctx);
    } catch (e) {
      alert(e.message || 'JSON 형식이 맞지 않아요.');
    }
  };
}

// ── 순위·항목
let rkOpen = '';
export async function rankPane(pane, ctx) {
  const { api } = ctx;
  const d = await api('rk');
  const items = Object.fromEntries(d.items.map((i) => [i.slug, i]));
  pane.innerHTML = `<p class="hint">순위 숫자(요즘지수)는 손으로 바꿀 수 없어요. 여기서는 순위에 들어갈 항목, 설명, 비중, 공개 여부만 고쳐요. 고친 내용은 다음 판에 반영돼요.</p>
<div class="rk-adm">${d.rankings.map((r) => `<div class="panel"><div class="kv"><b>${esc(r.title)}</b><span class="muted">${esc(CAT[r.cat])} · ${r.kind} · [${r.w.join('/')}] · ${r.status === 'live' ? '공개' : '<b class="no">숨김</b>'}</span></div>
<p class="hint">${r.round ? `${esc(r.round.day)} ${ED[r.round.edition] || r.round.edition} · 7일 표 ${fmt(r.round.meta.votes)} · 반응 ${fmt(r.round.meta.react)} · 검색 ${r.round.meta.search === 'datalab' ? '데이터랩' : '기준값'}` : '아직 판이 없어요'}</p>
<ol class="adm-ol">${(r.round ? r.round.rows : r.items.map((s, i) => ({ s, r: i + 1 }))).map((x) => `<li><b>${x.r}.</b> <a href="/item/${esc(x.s)}" target="_blank">${esc((items[x.s] || {}).name || x.s)}</a>${x.sc != null ? ` <small>${x.sc} · 표 ${x.v || 0} · 검${x.sn}/투${x.vn}/반${x.rn}</small>` : ''} <button class="tbtn" data-edit="${esc(x.s)}">고치기</button></li>`).join('')}</ol>
<div class="btn-row"><button class="btn sm" data-rk="${esc(r.slug)}">순위 설정 고치기</button><a class="btn sm" href="/rank/${r.cat}/${r.slug}" target="_blank">보기</a></div></div>`).join('')}</div>
<div class="btn-row"><button class="btn coral" id="rk-new">새 순위 만들기</button><button class="btn" id="it-new">새 항목 만들기</button></div>
<div id="rk-form"></div>`;
  const form = pane.querySelector('#rk-form');
  const itemForm = (it = {}) => {
    form.innerHTML = `<form class="form panel" id="if"><h2>${it.slug ? `항목 고치기 · ${esc(it.slug)}` : '새 항목'}</h2>
<label><span>주소 이름(slug, 영문)</span><input class="inp" name="slug" value="${esc(it.slug || '')}" ${it.slug ? 'readonly' : ''} required></label>
<label><span>이름</span><input class="inp" name="name" value="${esc(it.name || '')}" required></label>
<label><span>분야</span><select class="inp" name="cat">${Object.entries(CAT).map(([k, l]) => `<option value="${k}"${it.cat === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
<label><span>한 줄 설명</span><input class="inp" name="line" maxlength="120" value="${esc(it.line || '')}" required></label>
<label><span>설명 문단 <em>빈 줄로 문단 구분</em></span><textarea class="ta" name="body" rows="6">${esc((it.body || []).join('\n\n'))}</textarea></label>
<label><span>태그 <em>쉼표로 구분</em></span><input class="inp" name="tags" value="${esc((it.tags || []).join(', '))}"></label>
<label><span>화제 시작(YYYY-MM)</span><input class="inp" name="since" value="${esc(it.since || '')}"></label>
<label><span>편집부 기준 관심도(0~100) <em>데이터랩 키가 없을 때 검색 관심 대신 쓰는 값. 근거를 참고에 적어 주세요.</em></span><input class="inp" name="base" type="number" min="0" max="100" value="${esc(it.base || 0)}"></label>
<label><span>데이터랩 검색어</span><input class="inp" name="kw" value="${esc(it.kw || '')}"></label>
<label><span>참고(출처)</span><textarea class="ta" name="src" rows="2">${esc(it.src || '')}</textarea></label>
<label><span>영어 이름 | 한 줄</span><input class="inp" name="en" value="${esc((it.i18n && it.i18n.en || []).join(' | '))}"></label>
<label><span>중국어 이름 | 한 줄</span><input class="inp" name="zh" value="${esc((it.i18n && it.i18n.zh || []).join(' | '))}"></label>
<label><span>일본어 이름 | 한 줄</span><input class="inp" name="ja" value="${esc((it.i18n && it.i18n.ja || []).join(' | '))}"></label>
<label class="chk"><input type="checkbox" name="mall" ${it.mall ? 'checked' : ''}> 랭킹몰 상품을 붙일 수 있는 항목</label>
<p class="err"></p><div class="btn-row"><button class="btn coral">저장</button>${it.slug ? `<button type="button" class="btn ghost" id="it-hide">${it.status === 'hidden' ? '다시 보이기' : '숨기기'}</button>` : ''}</div></form>`;
    const f = form.querySelector('#if');
    f.scrollIntoView({ behavior: 'smooth' });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(f).entries());
      const i18n = {};
      ['en', 'zh', 'ja'].forEach((l) => v[l] && (i18n[l] = v[l].split('|').map((x) => x.trim())));
      try {
        await post(api, 'rk/item', { ...v, body: v.body.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean), tags: v.tags, mall: !!f.mall.checked, i18n });
        rankPane(pane, ctx);
      } catch (err) {
        f.querySelector('.err').textContent = err.message;
      }
    };
    const h = form.querySelector('#it-hide');
    if (h) h.onclick = async () => {
      await post(api, 'rk/item/status', { slug: it.slug, status: it.status === 'hidden' ? 'live' : 'hidden' });
      rankPane(pane, ctx);
    };
  };
  const rankForm = (r = {}) => {
    form.innerHTML = `<form class="form panel" id="rf"><h2>${r.slug ? `순위 설정 · ${esc(r.slug)}` : '새 순위'}</h2>
<label><span>주소 이름(slug)</span><input class="inp" name="slug" value="${esc(r.slug || '')}" ${r.slug ? 'readonly' : ''} required></label>
<label><span>분야</span><select class="inp" name="cat">${Object.entries(CAT).map(([k, l]) => `<option value="${k}"${r.cat === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
<label><span>제목</span><input class="inp" name="title" value="${esc(r.title || '')}" required></label>
<label><span>소개</span><textarea class="ta" name="intro" rows="3">${esc(r.intro || '')}</textarea></label>
<label><span>종류</span><select class="inp" name="kind">${[['mix', '종합(검색+투표+반응)'], ['vote', '투표 중심'], ['forecast', '예측 투표']].map(([k, l]) => `<option value="${k}"${(r.kind || 'mix') === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
<label><span>비중 검색/투표/반응 <em>합계 100</em></span><input class="inp" name="w" value="${esc((r.w || [40, 40, 20]).join('/'))}"></label>
<label><span>항목 slug <em>쉼표·줄바꿈으로 구분, 최대 30개. 순서는 판이 없을 때만 쓰여요.</em></span><textarea class="ta mono" name="items" rows="4">${esc((r.items || []).join(', '))}</textarea></label>
<label><span>패밀리 안내 <em>dangchungjeon, nolda, honplace, partyroom, fleamap 중 최대 2개</em></span><input class="inp" name="fam" value="${esc((r.fam || []).join(', '))}"></label>
<label><span>영어 / 중국어 / 일본어 제목</span><input class="inp" name="t_en" value="${esc((r.i18n || {}).en || '')}"><input class="inp" name="t_zh" value="${esc((r.i18n || {}).zh || '')}"><input class="inp" name="t_ja" value="${esc((r.i18n || {}).ja || '')}"></label>
<label><span>자주 묻는 질문 <em>JSON: [{"q":"…","a":"…"}]</em></span><textarea class="ta mono" name="faq" rows="4">${esc(JSON.stringify(r.faq || [], null, 1))}</textarea></label>
<label><span>정렬 순서</span><input class="inp" name="sort" type="number" value="${esc(r.sort || 99)}"></label>
<label class="chk"><input type="checkbox" name="mall" ${r.mall ? 'checked' : ''}> 랭킹몰에 이 순위 칸 만들기</label>
<label class="chk"><input type="checkbox" name="hidden" ${r.status === 'hidden' ? 'checked' : ''}> 숨기기</label>
<p class="err"></p><button class="btn coral">저장</button></form>`;
    const f = form.querySelector('#rf');
    f.scrollIntoView({ behavior: 'smooth' });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(f).entries());
      let faq = [];
      try {
        faq = JSON.parse(v.faq || '[]');
      } catch {
        return (f.querySelector('.err').textContent = '자주 묻는 질문 JSON 형식을 확인해 주세요.');
      }
      try {
        await post(api, 'rk/ranking', { ...v, w: v.w.split('/').map(Number), items: v.items.split(/[\s,]+/).filter(Boolean), fam: v.fam.split(/[\s,]+/).filter(Boolean), i18n: { en: v.t_en, zh: v.t_zh, ja: v.t_ja }, faq, mall: !!f.mall.checked, status: f.hidden.checked ? 'hidden' : 'live' });
        rankPane(pane, ctx);
      } catch (err) {
        f.querySelector('.err').textContent = err.message;
      }
    };
  };
  pane.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => itemForm(items[b.dataset.edit])));
  pane.querySelectorAll('[data-rk]').forEach((b) => (b.onclick = () => rankForm(d.rankings.find((r) => r.slug === b.dataset.rk))));
  pane.querySelector('#rk-new').onclick = () => rankForm();
  pane.querySelector('#it-new').onclick = () => itemForm();
  if (rkOpen) rkOpen = '';
}

// ── 자동 갱신
export async function jobsPane(pane, ctx) {
  const { api } = ctx;
  const d = await api('rk/jobs');
  pane.innerHTML = `<div class="panel"><h2>하루 세 번 자동 갱신</h2><p>아침판 07:00 · 저녁판 18:00 · 밤판 23:00 (한국 시간). 새벽 3시에는 오래된 기록을 정리해요. 아침판에서 네이버 데이터랩 검색 관심을 받아 오고(키가 있을 때), 월요일 아침판에서는 1위 맞히기를 채점해요.</p>
<div class="btn-row"><button class="btn coral" id="run">지금 갱신</button><span class="muted" id="run-out"></span></div>
<p class="hint">데이터랩: ${d.naver ? '연결됨' : '키 없음(편집부 기준값 사용)'} · 에디터 봇 키: ${d.bot ? '있음' : '없음'}</p></div>
<div class="panel"><h2>기록</h2><ul class="jobs">${d.rows.map((j) => `<li class="${j.ok ? '' : 'bad'}"><b>${ED[j.kind] || j.kind}</b> ${date(j.at)}<small>${esc(j.note)}</small></li>`).join('') || '<li class="muted">아직 없어요.</li>'}</ul></div>`;
  pane.querySelector('#run').onclick = async (e) => {
    e.target.disabled = true;
    pane.querySelector('#run-out').textContent = '계산하는 중이에요…';
    try {
      const r = await post(api, 'rk/run', {});
      pane.querySelector('#run-out').textContent = `${ED[r.edition]} ${r.rankings}개 순위를 다시 계산했어요.`;
      setTimeout(() => jobsPane(pane, ctx), 1200);
    } catch (err) {
      pane.querySelector('#run-out').textContent = err.message;
    }
  };
}

// ── 투표
export async function votesPane(pane, ctx) {
  const { api } = ctx;
  const d = await api('votes');
  const daily = d.daily.map((r) => ({ ...r, label: r.day, short: r.day.slice(5).replace('-', '/') }));
  pane.innerHTML = `<div class="adm-grid"><div class="panel"><h2>날짜별 순위 투표(14일)</h2>${colChart(daily, 'n', '투표', '표')}<p class="hint">회원 표 ${fmt(d.daily.reduce((a, b) => a + b.members, 0))} · 보류 ${fmt(d.daily.reduce((a, b) => a + b.held, 0))}</p></div>
<div class="panel"><h2>순위별 표(7일)</h2>${hbars(d.byRank, (r) => r.rank, (r) => r.n, (r) => (r.held ? `보류 ${r.held}` : ''))}</div>
<div class="panel wide"><h2>보류된 표</h2><p class="hint">같은 곳(같은 인터넷 주소)에서 한 순위에 하루 5표를 넘긴 비회원 표는 계산에서 빼 두었어요. 학교·회사처럼 한 주소를 여럿이 쓰는 경우라면 반영해 주세요.</p>${d.held.length ? `<table class="adm-table"><tr><th>날짜</th><th>순위</th><th>주소 해시</th><th>표</th><th></th></tr>${d.held.map((h) => `<tr><td>${esc(h.day)}</td><td>${esc(h.rank)}</td><td class="mono">${esc(h.ip)}</td><td>${h.n}</td><td><button class="tbtn" data-rel='${esc(JSON.stringify(h))}'>반영</button> <button class="tbtn" data-del='${esc(JSON.stringify(h))}'>삭제</button></td></tr>`).join('')}</table>` : '<p class="muted">보류된 표가 없어요.</p>'}</div>
<div class="panel"><h2>양자택일 참여</h2>${hbars(Object.values(d.polls.reduce((a, p) => ((a[p.day] = a[p.day] || { day: p.day, n: 0 }), (a[p.day].n += p.n), a), {})), (r) => r.day, (r) => r.n)}</div></div>`;
  pane.querySelectorAll('[data-rel],[data-del]').forEach((b) => (b.onclick = async () => {
    const h = JSON.parse(b.dataset.rel || b.dataset.del);
    await post(api, 'votes/held', { ...h, action: b.dataset.rel ? 'release' : 'delete' });
    votesPane(pane, ctx);
  }));
}

// ── 제보·문의
let sub = { status: '', kind: '' };
export async function subsPane(pane, ctx) {
  const { api } = ctx;
  const d = await api(`subs?status=${sub.status}&kind=${sub.kind}`);
  pane.innerHTML = `<div class="kpi-bar"><select class="inp" id="sf-s"><option value="">상태 전체</option>${Object.entries(d.statuses).map(([k, l]) => `<option value="${k}"${sub.status === k ? ' selected' : ''}>${l}</option>`).join('')}</select><select class="inp" id="sf-k"><option value="">종류 전체</option>${Object.entries(d.kinds).map(([k, v]) => `<option value="${k}"${sub.kind === k ? ' selected' : ''}>${v.name}</option>`).join('')}</select><span class="hint">‘후보로 올리기’를 누르면 검토 대기함에 새 항목 초안이 생겨요.</span></div>
${d.rows.length ? d.rows.map((s) => `<div class="panel sub-card" data-id="${s.id}"><div class="kv"><b>${esc(s.code)} · ${esc(d.kinds[s.kind].name)}${s.owner ? ' · 본인 홍보' : ''}${s.via === 'api' ? ` · AI(${esc(s.agent)})` : ''}</b><span class="muted">${date(s.created)} · ${esc(d.statuses[s.status])}${s.public ? ' · 공개' : ''}${s.pinned_until > Date.now() ? ' · 상단 고정(광고)' : ''}</span></div>
<p><b>${esc(s.title)}</b> <small class="muted">${esc(CAT[s.cat] || '')}</small></p><p style="white-space:pre-wrap">${esc(s.body)}</p>${s.url ? `<p><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.url)}</a></p>` : ''}<p class="hint">${esc([s.company, s.name, s.email].filter(Boolean).join(' · '))}</p>
<div class="btn-row"><select class="inp sm" data-st>${Object.entries(d.statuses).map(([k, l]) => `<option value="${k}"${s.status === k ? ' selected' : ''}>${l}</option>`).join('')}</select><input class="inp sm" data-memo placeholder="안내 메모(메일·조회 화면에 보임)" value="${esc(s.memo)}"><label class="chk"><input type="checkbox" data-pub ${s.public ? 'checked' : ''}> 공개</label><label class="chk"><input type="checkbox" data-notify> 메일 알림</label><button class="btn sm" data-save>저장</button>${s.kind !== 'ad' ? '<button class="btn sm coral" data-cand>후보로 올리기</button>' : ''}${s.public ? '<button class="btn sm ghost" data-pin>14일 상단 고정(유료)</button>' : ''}</div></div>`).join('') : '<p class="muted">비어 있어요.</p>'}`;
  pane.querySelector('#sf-s').onchange = (e) => ((sub.status = e.target.value), subsPane(pane, ctx));
  pane.querySelector('#sf-k').onchange = (e) => ((sub.kind = e.target.value), subsPane(pane, ctx));
  pane.querySelectorAll('.sub-card').forEach((cd) => {
    const id = cd.dataset.id;
    const val = () => ({ status: cd.querySelector('[data-st]').value, memo: cd.querySelector('[data-memo]').value, public: cd.querySelector('[data-pub]').checked, notify: cd.querySelector('[data-notify]').checked });
    cd.querySelector('[data-save]').onclick = async () => {
      await post(api, `subs/${id}`, val());
      subsPane(pane, ctx);
    };
    const c = cd.querySelector('[data-cand]');
    if (c) c.onclick = async () => {
      await post(api, `subs/${id}`, { ...val(), candidate: true });
      alert('검토 대기함에 초안을 올렸어요. slug·한 줄 설명·넣을 순위를 채운 뒤 승인해 주세요.');
      subsPane(pane, ctx);
    };
    const p = cd.querySelector('[data-pin]');
    if (p) p.onclick = async () => {
      if (!confirm('광고 계약이 된 제보만 상단에 고정해 주세요. ‘광고’ 표시가 붙어요. 14일 고정할까요?')) return;
      await post(api, `subs/${id}`, { pin_days: 14 });
      subsPane(pane, ctx);
    };
  });
}

// ── 한줄평 관리
export async function notesPane(pane, ctx) {
  const { api } = ctx;
  const d = await api('notes');
  pane.innerHTML = `<p class="hint">신고가 있거나 가려진 한줄평이에요. 서로 다른 회원 5명이 신고하면 자동으로 가려져요.</p>${d.rows.length ? `<table class="adm-table"><tr><th>항목</th><th>내용</th><th>작성자</th><th>공감</th><th>신고</th><th>상태</th><th></th></tr>${d.rows.map((n) => `<tr><td><a href="/item/${esc(n.item)}" target="_blank">${esc(n.item)}</a></td><td>${esc(n.body)}</td><td>${esc(n.nick)} #${n.uid}</td><td>${n.likes}</td><td>${n.reports}</td><td>${n.status === 'hidden' ? '가림' : '보임'}</td><td><button class="tbtn" data-a="show" data-id="${n.id}">보이기</button> <button class="tbtn" data-a="hide" data-id="${n.id}">가리기</button> <button class="tbtn" data-a="delete" data-id="${n.id}">지우기</button></td></tr>`).join('')}</table>` : '<p class="muted">처리할 한줄평이 없어요.</p>'}`;
  pane.querySelectorAll('[data-a]').forEach((b) => (b.onclick = async () => {
    await post(api, `notes/${b.dataset.id}`, { action: b.dataset.a });
    notesPane(pane, ctx);
  }));
}

// ── 랭킹몰
export async function mallPane(pane, ctx) {
  const { api } = ctx;
  const [d, rk] = await Promise.all([api('mall'), api('rk')]);
  const names = Object.fromEntries(rk.items.map((i) => [i.slug, i.name]));
  const mallItems = rk.items.filter((i) => i.mall);
  pane.innerHTML = `<div class="panel"><h2>상품 등록</h2><p class="hint">쿠팡 파트너스에서 만든 링크를 넣어 주세요. 가격은 적지 않아요(바뀌기 때문). 순위표 안에는 나오지 않고 /mall 에만 나와요. 순위 순서대로 정렬돼요.</p>
<form class="form" id="mf"><input type="hidden" name="id"><label><span>순위 항목</span><select class="inp" name="item">${mallItems.map((i) => `<option value="${i.slug}">${esc(i.name)}</option>`).join('')}<option disabled>── 그 밖의 항목 ──</option>${rk.items.filter((i) => !i.mall).map((i) => `<option value="${i.slug}">${esc(i.name)}</option>`).join('')}</select></label>
<label><span>상품 이름</span><input class="inp" name="title" maxlength="100" required></label><label><span>쿠팡 파트너스 링크</span><input class="inp" name="url" type="url" required placeholder="https://link.coupang.com/…"></label>
<label><span>이미지 주소 <em>선택</em></span><input class="inp" name="img" type="url"></label><label><span>짧은 메모 <em>선택</em></span><input class="inp" name="note" maxlength="120"></label><label><span>순서</span><input class="inp" name="sort" type="number" value="0"></label>
<p class="err"></p><div class="btn-row"><button class="btn coral">저장</button><button type="button" class="btn ghost" id="mf-clear">새로 쓰기</button></div></form></div>
<div class="panel"><h2>등록된 상품 ${d.rows.length}개</h2>${d.rows.length ? `<table class="adm-table"><tr><th>항목</th><th>상품</th><th>클릭</th><th>상태</th><th></th></tr>${d.rows.map((m) => `<tr><td>${esc(names[m.item] || m.item)}</td><td><a href="${esc(m.url)}" target="_blank" rel="noopener">${esc(m.title)}</a></td><td>${fmt(m.clicks)}</td><td>${m.status === 'on' ? '보임' : '숨김'}</td><td><button class="tbtn" data-ed='${esc(JSON.stringify(m))}'>고치기</button> <button class="tbtn" data-del="${m.id}">지우기</button></td></tr>`).join('')}</table>` : '<p class="muted">아직 없어요.</p>'}</div>`;
  const f = pane.querySelector('#mf');
  f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await post(api, 'mall', Object.fromEntries(new FormData(f).entries()));
      mallPane(pane, ctx);
    } catch (err) {
      f.querySelector('.err').textContent = err.message;
    }
  };
  pane.querySelector('#mf-clear').onclick = () => f.reset();
  pane.querySelectorAll('[data-ed]').forEach((b) => (b.onclick = () => {
    const m = JSON.parse(b.dataset.ed);
    ['id', 'item', 'title', 'url', 'img', 'note', 'sort'].forEach((k) => (f[k].value = m[k] == null ? '' : m[k]));
    f.scrollIntoView({ behavior: 'smooth' });
  }));
  pane.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    if (!confirm('이 상품을 지울까요?')) return;
    await api(`mall/${b.dataset.del}`, { method: 'DELETE' });
    mallPane(pane, ctx);
  }));
}

// ── 광고
export async function adsPane(pane, ctx) {
  const { api } = ctx;
  const d = await api('ads');
  pane.innerHTML = `<div class="panel"><h2>광고 등록</h2><p class="hint">광고는 정해진 자리에만 ‘광고’ 표시와 함께 나와요. 순위표 안에는 절대 들어가지 않아요.</p>
<form class="form" id="af"><input type="hidden" name="id"><label><span>자리</span><select class="inp" name="slot">${Object.entries(d.slots).map(([k, l]) => `<option value="${k}">${k} ${esc(l)}</option>`).join('')}</select></label>
<label><span>광고 문구</span><input class="inp" name="title" maxlength="60" required></label><label><span>보조 문구</span><input class="inp" name="sub" maxlength="100"></label><label><span>연결 주소</span><input class="inp" name="url" type="url" required></label><label><span>이미지 주소</span><input class="inp" name="img" type="url"></label><label><span>광고주</span><input class="inp" name="advertiser" maxlength="60"></label>
<label><span>시작일</span><input class="inp" name="start_day" type="date" value="${kst(0)}"></label><label><span>종료일</span><input class="inp" name="end_day" type="date" value="${kst(30)}"></label><label><span>상태</span><select class="inp" name="status"><option value="on">켜기</option><option value="off">끄기</option></select></label>
<p class="err"></p><div class="btn-row"><button class="btn coral">저장</button><button type="button" class="btn ghost" id="af-clear">새로 쓰기</button></div></form></div>
<div class="panel"><h2>광고 ${d.rows.length}개</h2>${d.rows.length ? `<table class="adm-table"><tr><th>자리</th><th>문구</th><th>광고주</th><th>기간</th><th>노출</th><th>클릭</th><th></th></tr>${d.rows.map((a) => `<tr><td>${esc(a.slot)}</td><td>${esc(a.title)}</td><td>${esc(a.advertiser)}</td><td>${esc(a.start_day)}~${esc(a.end_day)} ${a.status === 'on' ? '' : '(꺼짐)'}</td><td>${fmt(a.views)}</td><td>${fmt(a.clicks)}</td><td><button class="tbtn" data-ed='${esc(JSON.stringify(a))}'>고치기</button> <button class="tbtn" data-del="${a.id}">지우기</button></td></tr>`).join('')}</table>` : '<p class="muted">아직 없어요.</p>'}</div>`;
  const f = pane.querySelector('#af');
  f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await post(api, 'ads', Object.fromEntries(new FormData(f).entries()));
      adsPane(pane, ctx);
    } catch (err) {
      f.querySelector('.err').textContent = err.message;
    }
  };
  pane.querySelector('#af-clear').onclick = () => f.reset();
  pane.querySelectorAll('[data-ed]').forEach((b) => (b.onclick = () => {
    const a = JSON.parse(b.dataset.ed);
    ['id', 'slot', 'title', 'sub', 'url', 'img', 'advertiser', 'start_day', 'end_day', 'status'].forEach((k) => (f[k].value = a[k] == null ? '' : a[k]));
    f.scrollIntoView({ behavior: 'smooth' });
  }));
  pane.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    if (!confirm('이 광고를 지울까요?')) return;
    await api(`ads/${b.dataset.del}`, { method: 'DELETE' });
    adsPane(pane, ctx);
  }));
}

// ── 패밀리
export async function familyPane(pane, { api }) {
  const d = await api('family');
  const clicks = Object.fromEntries(d.clicks.map((c) => [c.k.slice(4), c.n]));
  pane.innerHTML = `<div class="panel"><h2>지금 보이는 패밀리 서비스</h2><table class="adm-table"><tr><th>서비스</th><th>주소</th><th>분야</th><th>30일 클릭</th></tr>${d.live.map((f) => `<tr><td><b>${esc(f.name)}</b><br><small>${esc(f.line)}</small></td><td><a href="${esc(f.url)}" target="_blank">${esc(f.url)}</a></td><td>${esc((f.cats || []).map((c) => CAT[c]).join(', '))}</td><td>${fmt(clicks[f.id] || 0)}</td></tr>`).join('')}</table>
<p class="hint">주소가 없는 서비스(오늘의파티룸·플리맵 등)는 보이지 않아요. 주소를 넣거나 끄려면 ‘설정’ 탭의 패밀리 JSON에 {"partyroom":{"url":"https://…"}} 처럼 적어 주세요. 직영 매장(쏘플파티룸·플레이션·밍글)은 이해관계가 있어 순위와 패밀리 안내에서 모두 빼 두었어요.</p></div>`;
}

// ── 의견
export async function feedbackPane(pane, ctx) {
  const { rows } = await ctx.api('feedback');
  pane.innerHTML = rows.length ? `<div style="display:grid;gap:8px">${rows.map((r) => `<div class="panel"><div class="kv"><span class="muted">${date(r.created)} · ${esc(r.path)}${r.uid ? ` · 회원 #${r.uid}` : ''}</span>${r.status === 'open' ? `<button class="btn sm ghost" data-done="${r.id}">읽음</button>` : '<span class="muted">읽음</span>'}</div><p style="white-space:pre-wrap">${esc(r.body)}</p></div>`).join('')}</div>` : '<p class="muted">아직 의견이 없어요.</p>';
  pane.querySelectorAll('[data-done]').forEach((b) => (b.onclick = async () => {
    await post(ctx.api, `feedback/${b.dataset.done}`, {});
    feedbackPane(pane, ctx);
  }));
}

// ── 검색 노출·AI
export async function seoPane(pane, { api }) {
  const s = await api('seo');
  const v = s.verify || {};
  const ok = (b) => (b ? '<span class="tag green">완료</span>' : '<span class="tag red">해야 해요</span>');
  pane.innerHTML = `<div class="adm-grid">
<div class="panel"><h2>기본 상태</h2><table class="policy" style="width:100%">
<tr><td>대표 주소</td><td>${ok(s.fixed)} ${esc(s.url)}</td></tr><tr><td>구글 서치 콘솔</td><td>${ok(v.google)}</td></tr><tr><td>네이버 서치어드바이저</td><td>${ok(v.naver)}</td></tr><tr><td>빙 웹마스터</td><td>${ok(v.bing)}</td></tr><tr><td>다음(카카오) 웹마스터</td><td>${ok(v.daum)}</td></tr>
<tr><td>네이버 데이터랩 키</td><td>${ok(s.naver)}</td></tr><tr><td>에디터 봇 키(BOT_KEY)</td><td>${ok(s.bot)}</td></tr><tr><td>제보 메일(Resend)</td><td>${ok(s.mail)}</td></tr><tr><td>자동 입력 방지(Turnstile)</td><td>${ok(s.turnstile)}</td></tr><tr><td>구글 로그인 / 카카오 로그인</td><td>${ok(s.google)} ${ok(s.kakao)}</td></tr>
</table><p class="hint">소유 확인 값은 GitHub의 site.config.mjs → verify 에 넣고 저장하면 자동으로 다시 배포돼요.</p></div>
<div class="panel"><h2>검색엔진에 알리기</h2><button type="button" class="btn coral" id="inow">IndexNow로 알리기</button><div id="inow-out" class="hint"></div>
<ul class="hint" style="padding-left:18px;display:grid;gap:4px;margin-top:10px"><li><a href="/sitemap.xml" target="_blank">/sitemap.xml</a> — 순위·항목·외국어 짝 포함</li><li><a href="/feed.xml" target="_blank">/feed.xml</a> — 판이 바뀔 때마다 새 글</li><li><a href="/robots.txt" target="_blank">/robots.txt</a> · <a href="/llms.txt" target="_blank">/llms.txt</a> · <a href="/llms-full.txt" target="_blank">/llms-full.txt</a></li><li><a href="/api/v1/rankings" target="_blank">/api/v1/rankings</a> · <a href="/openapi.json" target="_blank">/openapi.json</a> · 순위 주소 끝에 .md</li></ul></div>
<div class="panel wide"><h2>처음 한 번 할 일</h2><ol class="hint" style="padding-left:18px;display:grid;gap:6px">
<li><b>구글</b>: search.google.com/search-console → URL 접두어 → HTML 태그 값을 verify.google 에 → 사이트맵 제출</li>
<li><b>네이버</b>: searchadvisor.naver.com → 사이트 등록 → HTML 태그 값을 verify.naver 에 → 사이트맵·RSS 제출</li>
<li><b>빙</b>: bing.com/webmasters → 구글 서치 콘솔에서 가져오기(ChatGPT 검색이 빙 색인을 함께 씀) 또는 msvalidate 값을 verify.bing 에</li>
<li><b>다음</b>: webmaster.daum.net → 인증 값을 verify.daum 에</li>
<li><b>Cloudflare</b>: 대시보드 → AI Crawl Control/Markdown for Agents 켜기(선택, 이미 .md 주소가 있어 필수는 아님), Bot Fight Mode가 AI 검색 봇을 막지 않는지 확인</li>
</ol></div></div>`;
  pane.querySelector('#inow').onclick = async () => {
    const o = pane.querySelector('#inow-out');
    o.textContent = '보내는 중이에요…';
    try {
      const r = await api('indexnow', { method: 'POST', body: '{}' });
      o.textContent = `주소 ${fmt(r.count)}개를 보냈어요. 응답 ${r.status} (200·202면 정상)`;
    } catch (e) {
      o.textContent = e.message;
    }
  };
}
