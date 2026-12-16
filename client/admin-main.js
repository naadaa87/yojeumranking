// 요즘랭킹 관리 화면(/admin) — 오늘, KPI, 검토 대기함, 순위·항목, 자동 갱신, 투표, 제보·문의, 한줄평, 랭킹몰, 광고, 패밀리, 회원, 게시판, 신고, 의견, 검색 노출, 설정, 관리 기록
import { PANES } from './admin-members.js';
import * as R from './admin-rank.js';
Object.assign(PANES, { home: R.homePane, kpi: R.kpiPane, queue: R.queuePane, rk: R.rankPane, jobs: R.jobsPane, votes: R.votesPane, subs: R.subsPane, notes: R.notesPane, mall: R.mallPane, ads: R.adsPane, family: R.familyPane, feedback: R.feedbackPane, seo: R.seoPane });

const root = document.getElementById('admin');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEY = 'yz.adminKey';
let key = sessionStorage.getItem(KEY) || '';
let tab = 'home';
let who = { name: '', role: 'admin' };

async function api(path, opt = {}) {
  const headers = { 'content-type': 'application/json', ...(opt.headers || {}) };
  if (key) headers['x-admin-key'] = key;
  const res = await fetch(`/api/admin/${path}`, { ...opt, credentials: 'same-origin', headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `오류 ${res.status}`);
  return data;
}
const date = (t) => new Date(t).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' });

function login(msg = '') {
  root.innerHTML = `<div class="panel" style="max-width:420px;margin:40px auto"><h2>관리자 로그인</h2>
    <p class="hint">Cloudflare에 넣어 둔 ADMIN_KEY 값을 입력하세요. 이 탭을 닫으면 다시 입력해야 해요.<br>관리자·운영진 역할을 받은 회원은 <a href="/login?next=/admin">요즘랭킹에 로그인</a>한 채로 이 화면을 열면 바로 들어와요.</p>
    <form id="lf" style="margin-top:12px;display:grid;gap:10px"><input class="inp" type="password" id="k" autocomplete="current-password" placeholder="관리자 비밀번호"><button class="btn coral big">들어가기</button><p class="err">${esc(msg)}</p></form></div>`;
  document.getElementById('lf').onsubmit = async (e) => {
    e.preventDefault();
    key = document.getElementById('k').value.trim();
    try {
      who = await api('whoami');
      sessionStorage.setItem(KEY, key);
      render();
    } catch (err) {
      login(err.message);
    }
  };
}

function tabs() {
  const ALL = [['home', '오늘'], ['kpi', 'KPI'], ['queue', '검토 대기함'], ['rk', '순위·항목'], ['jobs', '자동 갱신'], ['votes', '투표'], ['subs', '제보·문의'], ['mall', '랭킹몰'], ['ads', '광고'], ['family', '패밀리'], ['dash', '회원 요약'], ['members', '회원'], ['posts', '게시판'], ['notes', '한줄평'], ['reports', '신고'], ['scores', '퀴즈 기록'], ['feedback', '의견'], ['seo', '검색 노출·AI'], ['settings', '설정'], ['log', '관리 기록']];
  const T = who.role === 'admin' ? ALL : ALL.filter(([k]) => ['dash', 'posts', 'reports'].includes(k));
  if (!T.some(([k]) => k === tab)) tab = 'dash';
  return `<div class="adm-tools" style="justify-content:space-between"><span class="muted"><b>${esc(who.name)}</b> · ${who.role === 'admin' ? '관리자' : '운영진'}</span><a href="#" data-out class="tbtn">나가기</a></div><nav class="adm-tabs">${T.map(([k, l]) => `<button type="button" data-tab="${k}" aria-pressed="${k === tab}">${l}</button>`).join('')}</nav><div id="pane"></div>`;
}

async function render() {
  root.innerHTML = tabs();
  root.querySelectorAll('[data-tab]').forEach((a) => (a.onclick = (e) => {
    e.preventDefault();
    tab = a.dataset.tab;
    render();
  }));
  root.querySelector('[data-out]').onclick = (e) => {
    e.preventDefault();
    sessionStorage.removeItem(KEY);
    key = '';
    location.href = '/';
  };
  const pane = document.getElementById('pane');
  pane.innerHTML = '<p class="muted">불러오는 중이에요…</p>';
  try {
    await PANES[tab](pane, { api, role: who.role, render });
  } catch (err) {
    if (/비밀번호|권한이 필요/.test(err.message)) return login(err.message);
    pane.innerHTML = `<p class="err">${esc(err.message)}</p>`;
  }
}

// 키가 있거나, 관리자·운영진으로 로그인한 회원이면 바로 들어간다
api('whoami')
  .then((w) => {
    who = w;
    render();
  })
  .catch(() => login());
