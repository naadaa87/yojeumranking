// 요즘랭킹 놀이터 — 유행 월드컵, 민감도 테스트, 내 순위 만들기, 유행어 퀴즈, 유행 빙고, 1위 맞히기, 오늘 뭐 먹지
import { $, $$, esc, store, toast, shuffle, rand, pick } from './util.js';
import { api, me, showReward, reportPlay, reportSolo, needLogin } from './api.js';
import { vid, mountPoll } from './yozm.js';
import { TEST, WORDQUIZ, BINGO } from '../../content/play.mjs';

let itemsP = null;
const items = () => (itemsP = itemsP || api('/api/items'));
const root = () => $('#play');

async function shareText(text, url = location.href.split('#')[0]) {
  try {
    if (navigator.share) return await navigator.share({ title: text, url });
    await navigator.clipboard.writeText(`${text} ${url}`);
    toast('복사했어요. 친구에게 붙여 넣어 보세요.');
  } catch {}
}

// ── 유행 월드컵
async function worldcup() {
  const el = root();
  const d = await items();
  if (d.error) return (el.innerHTML = `<p class="muted">${esc(d.error)}</p>`);
  const pool = d.rankings.filter((r) => r.items.length >= 8 && r.kind !== 'forecast');
  const start = (r) => {
    const size = r.items.length >= 16 ? 16 : 8;
    let round = shuffle(r.items.slice(0, size));
    let next = [];
    let i = 0;
    const draw = () => {
      if (i >= round.length) {
        if (next.length === 1) return finish(r, next[0]);
        round = next;
        next = [];
        i = 0;
      }
      const a = round[i];
      const b = round[i + 1];
      const label = round.length === 2 ? '결승' : `${round.length}강 ${i / 2 + 1}/${round.length / 2}`;
      el.innerHTML = `<p class="eyebrow">${esc(r.title)} · ${label}</p><h2>둘 중 하나만!</h2><div class="cup">${[a, b].map((x, k) => `<button type="button" class="cup-opt" data-k="${k}"><b>${esc(x.n)}</b><small>${esc(x.l)}</small><em>지금 ${x.r}위</em></button>`).join('<span class="vs">VS</span>')}</div>`;
      $$('[data-k]', el).forEach((btn) => (btn.onclick = () => {
        next.push(btn.dataset.k === '0' ? a : b);
        i += 2;
        draw();
      }));
    };
    draw();
  };
  const finish = async (r, w) => {
    el.innerHTML = `<div class="done-box"><p class="eyebrow">${esc(r.title)} 월드컵 우승</p><h2>${esc(w.n)}</h2><p>${esc(w.l)}</p><p class="muted">실제 순위는 지금 ${w.r}위예요.</p><div class="btns"><a class="btn red" href="/item/${w.s}">항목 보기</a><a class="btn" href="${r.path}">순위에 한 표 주기</a><button class="btn" id="cup-share">결과 공유</button><button class="btn ghost" id="cup-again">다시 하기</button></div></div>`;
    $('#cup-again').onclick = () => worldcup();
    $('#cup-share').onclick = () => shareText(`내 ${r.title} 월드컵 우승은 ‘${w.n}’`);
    const x = await api('/api/cup', { method: 'POST', body: { item: w.s, vid: vid() } });
    showReward(x.reward);
  };
  el.innerHTML = `<h2>어떤 순위로 월드컵을 할까요?</h2><div class="pick-grid">${pool.map((r) => `<button type="button" class="pick-card" data-r="${r.slug}"><b>${esc(r.title)}</b><small>${r.items.length >= 16 ? 16 : 8}강</small></button>`).join('')}</div>`;
  $$('[data-r]', el).forEach((b) => (b.onclick = () => start(pool.find((r) => r.slug === b.dataset.r))));
}

// ── 유행 민감도 테스트
function test() {
  const el = root();
  const score = {};
  let i = 0;
  const draw = () => {
    if (i >= TEST.questions.length) return result();
    const q = TEST.questions[i];
    el.innerHTML = `<p class="eyebrow">${i + 1} / ${TEST.questions.length}</p><div class="tbar"><i style="width:${(i / TEST.questions.length) * 100}%"></i></div><h2>${esc(q.q)}</h2><div class="ans">${q.a.map(([t], k) => `<button type="button" class="ans-opt" data-k="${k}">${esc(t)}</button>`).join('')}</div>`;
    $$('[data-k]', el).forEach((b) => (b.onclick = () => {
      const t = q.a[Number(b.dataset.k)][1];
      score[t] = (score[t] || 0) + 1;
      i++;
      draw();
    }));
  };
  const result = () => {
    const top = Object.entries(score).sort((a, b) => b[1] - a[1])[0][0];
    const t = TEST.types[top];
    store.set('yz.type', top);
    el.innerHTML = `<div class="done-box"><p class="eyebrow">나의 유행 유형</p><h2>${esc(t.name)}</h2><p class="lead">${esc(t.line)}</p><p>${esc(t.desc)}</p><div class="btns"><a class="btn red" href="${t.go}">추천 코너로</a><button class="btn" id="t-share">결과 공유</button><button class="btn ghost" id="t-again">다시 하기</button></div><ul class="type-all">${Object.entries(TEST.types).map(([k, x]) => `<li class="${k === top ? 'on' : ''}"><b>${esc(x.name)}</b><small>${esc(x.line)}</small></li>`).join('')}</ul></div>`;
    $('#t-again').onclick = test;
    $('#t-share').onclick = () => shareText(`나는 ‘${t.name}’ — ${t.line}`);
    reportPlay('test');
  };
  draw();
}

// ── 내 순위 만들기
async function myrank() {
  const el = root();
  const q = new URLSearchParams(location.search);
  const d = await items();
  if (d.error) return (el.innerHTML = `<p class="muted">${esc(d.error)}</p>`);
  const all = {};
  d.rankings.forEach((r) => r.items.forEach((x) => (all[x.s] = x)));
  if (q.get('o')) {
    const order = q.get('o').split(',').filter((s) => all[s]).slice(0, 10);
    const title = (q.get('t') || '내 순위').slice(0, 30);
    el.innerHTML = `<div class="my-card"><p class="eyebrow">누군가 만든 순위</p><h2>${esc(title)}</h2><ol class="my-list">${order.map((s, k) => `<li><span class="rk-num n${k + 1}">${k + 1}</span><a href="/item/${s}">${esc(all[s].n)}</a><small>실제 ${all[s].r}위</small></li>`).join('')}</ol><div class="btns"><a class="btn red" href="/play/myrank">나도 만들기</a></div></div>`;
    return;
  }
  const pool = d.rankings.filter((r) => r.kind !== 'forecast');
  const build = (r) => {
    let list = r.items.slice(0, 10).map((x) => x.s);
    let title = `내가 뽑은 ${r.title}`;
    const draw = () => {
      el.innerHTML = `<label class="lbl"><span>제목</span><input class="in" id="my-t" maxlength="30" value="${esc(title)}"></label><p class="muted small">위아래 버튼으로 내 마음대로 줄 세워 보세요. 실제 순위와 비교해 보여 줘요.</p>
<ol class="my-list edit">${list.map((s, k) => `<li><span class="rk-num n${k + 1}">${k + 1}</span><b>${esc(all[s].n)}</b><small>실제 ${all[s].r}위</small><span class="mv"><button type="button" data-up="${k}" aria-label="위로"${k ? '' : ' disabled'}>▲</button><button type="button" data-dn="${k}" aria-label="아래로"${k === list.length - 1 ? ' disabled' : ''}>▼</button></span></li>`).join('')}</ol>
<div class="btns"><button class="btn red" id="my-done">완성하고 공유</button><button class="btn ghost" id="my-back">다른 순위 고르기</button></div>`;
      $('#my-t').oninput = (e) => (title = e.target.value);
      $$('[data-up]', el).forEach((b) => (b.onclick = () => {
        const k = Number(b.dataset.up);
        [list[k - 1], list[k]] = [list[k], list[k - 1]];
        draw();
      }));
      $$('[data-dn]', el).forEach((b) => (b.onclick = () => {
        const k = Number(b.dataset.dn);
        [list[k + 1], list[k]] = [list[k], list[k + 1]];
        draw();
      }));
      $('#my-back').onclick = myrank;
      $('#my-done').onclick = () => {
        const url = `${location.origin}/play/myrank?t=${encodeURIComponent(title)}&o=${list.join(',')}`;
        reportPlay('myrank');
        shareText(`${title} — 1위는 ${all[list[0]].n}`, url);
        history.replaceState(null, '', url);
        toast('내 순위를 만들었어요.');
      };
    };
    draw();
  };
  el.innerHTML = `<h2>어떤 순위를 내 맘대로 바꿔 볼까요?</h2><div class="pick-grid">${pool.map((r) => `<button type="button" class="pick-card" data-r="${r.slug}"><b>${esc(r.title)}</b><small>${r.items.length}개</small></button>`).join('')}</div>`;
  $$('[data-r]', el).forEach((b) => (b.onclick = () => build(pool.find((r) => r.slug === b.dataset.r))));
}

// ── 유행어 퀴즈(기록 남음)
function quiz() {
  const el = root();
  const qs = shuffle(WORDQUIZ).slice(0, 10);
  let i = 0;
  let ok = 0;
  const draw = () => {
    if (i >= qs.length) return result();
    const q = qs[i];
    const opts = shuffle(q.a.map((t, k) => ({ t, right: k === 0 })));
    el.innerHTML = `<p class="eyebrow">${i + 1} / ${qs.length} · 맞힌 개수 ${ok}</p><h2>‘${esc(q.w)}’의 뜻은?</h2><div class="ans">${opts.map((o, k) => `<button type="button" class="ans-opt" data-k="${k}">${esc(o.t)}</button>`).join('')}</div>`;
    $$('[data-k]', el).forEach((b) => (b.onclick = () => {
      const o = opts[Number(b.dataset.k)];
      if (o.right) ok++;
      $$('[data-k]', el).forEach((x) => {
        x.disabled = true;
        if (opts[Number(x.dataset.k)].right) x.classList.add('right');
      });
      if (!o.right) b.classList.add('wrong');
      setTimeout(() => {
        i++;
        draw();
      }, 700);
    }));
  };
  const result = async () => {
    const score = ok * 10;
    el.innerHTML = `<div class="done-box"><p class="eyebrow">유행어 퀴즈 결과</p><h2>${score}점</h2><p>${score >= 90 ? '유행어 마스터! 밈 순위도 한번 볼까요?' : score >= 60 ? '꽤 아는 편이에요.' : '요즘 말, 같이 알아 가요.'}</p><div class="btns"><a class="btn red" href="/rank/trend">트렌드·밈 순위</a><button class="btn" id="q-again">다시 풀기</button></div><p class="muted small" id="q-rec"></p></div>`;
    $('#q-again').onclick = quiz;
    const r = await reportSolo('wordquiz', score);
    $('#q-rec').textContent = r.guest ? '로그인하면 기록이 회원 랭킹에 올라가요.' : r.isBest ? '내 최고 기록이에요!' : r.best != null ? `내 최고 기록 ${r.best}점` : '';
  };
  draw();
}

// ── 이번 달 유행 빙고
function bingo() {
  const el = root();
  const key = `yz.bingo.${BINGO.month}`;
  const on = new Set(store.get(key, [12]));
  const lines = () => {
    const L = [];
    for (let r = 0; r < 5; r++) L.push([0, 1, 2, 3, 4].map((c) => r * 5 + c));
    for (let c = 0; c < 5; c++) L.push([0, 1, 2, 3, 4].map((r) => r * 5 + c));
    L.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
    return L.filter((l) => l.every((x) => on.has(x))).length;
  };
  const draw = () => {
    const n = lines();
    el.innerHTML = `<p class="eyebrow">${esc(BINGO.month)} 유행 빙고</p><h2>${n ? `${n}줄 빙고!` : '해 본 것을 눌러 보세요'}</h2><div class="bingo">${BINGO.cells.map((t, k) => `<button type="button" class="bg-cell${on.has(k) ? ' on' : ''}" data-k="${k}"${k === 12 ? ' disabled' : ''}>${esc(t)}</button>`).join('')}</div><div class="btns"><button class="btn" id="bg-share">빙고판 공유</button><button class="btn ghost" id="bg-reset">처음부터</button></div><p class="muted small">이 기기에만 저장돼요.</p>`;
    $$('[data-k]', el).forEach((b) => (b.onclick = () => {
      const k = Number(b.dataset.k);
      on.has(k) ? on.delete(k) : on.add(k);
      store.set(key, [...on]);
      const before = n;
      draw();
      if (lines() > before) toast(`${lines()}줄 빙고!`);
      if (lines() >= 1) reportPlay('bingo');
    }));
    $('#bg-share').onclick = () => shareText(`12월 유행 빙고 ${n}줄 달성 (${on.size}/25칸)`);
    $('#bg-reset').onclick = () => {
      on.clear();
      on.add(12);
      store.set(key, [12]);
      draw();
    };
  };
  draw();
}

// ── 다음 주 1위 맞히기
async function predict() {
  const el = root();
  const [d, st, m] = await Promise.all([items(), api('/api/predict'), me()]);
  if (d.error || st.error) return (el.innerHTML = `<p class="muted">${esc(d.error || st.error)}</p>`);
  const rs = d.rankings.filter((r) => st.rankings.includes(r.slug));
  const cnt = {};
  st.counts.forEach((c) => ((cnt[c.rank] = cnt[c.rank] || {}), (cnt[c.rank][c.item] = c.n)));
  const wk = st.week.slice(5).replace('-', '월 ') + '일';
  el.innerHTML = `<div class="answer"><b>${wk}(월) 아침판 1위를 맞혀 보세요</b><p>일요일 밤까지 순위마다 한 번 고를 수 있고 바꿀 수도 있어요. 맞히면 선구안 점수 +50점과 ‘족집게’ 뱃지를 드려요.${m.user ? '' : ' 참여하려면 로그인이 필요해요.'}</p></div>
${rs.map((r) => {
    const tot = Object.values(cnt[r.slug] || {}).reduce((a, b) => a + b, 0);
    return `<section class="pred" id="${r.slug}"><h3><a href="${r.path}">${esc(r.title)}</a></h3><div class="pred-opts">${r.items.slice(0, 6).map((x) => {
      const n = (cnt[r.slug] || {})[x.s] || 0;
      return `<button type="button" class="pred-opt${st.mine[r.slug] === x.s ? ' on' : ''}" data-r="${r.slug}" data-i="${x.s}"><span>지금 ${x.r}위</span><b>${esc(x.n)}</b><em>${tot ? Math.round((n / tot) * 100) : 0}%</em></button>`;
    }).join('')}</div></section>`;
  }).join('')}
${st.last.length ? `<section class="sec"><h3>지난 예측</h3><ul class="plog">${st.last.map((x) => `<li><span>${esc(x.rank)}</span><small>${esc(x.item)}</small><b>${x.hit ? '적중' : '빗나감'}</b></li>`).join('')}</ul></section>` : ''}`;
  $$('[data-r]', el).forEach((b) => (b.onclick = async () => {
    if (!m.user) return needLogin('로그인하면 1위 맞히기에 참여할 수 있어요.');
    const r = await api('/api/predict', { method: 'POST', body: { rank: b.dataset.r, item: b.dataset.i } });
    if (r.error) return toast(r.error);
    $$(`[data-r="${b.dataset.r}"]`, el).forEach((x) => x.classList.toggle('on', x === b));
    toast('예측을 저장했어요. 월요일 아침판에서 확인해요.');
    showReward(r.reward);
  }));
  if (location.hash) {
    const t = document.getElementById(location.hash.slice(1));
    if (t) t.scrollIntoView({ block: 'start' });
  }
}

// ── 오늘 뭐 먹지·어디 가지
async function pickToday() {
  const el = root();
  const d = await items();
  if (d.error) return (el.innerHTML = `<p class="muted">${esc(d.error)}</p>`);
  const groups = [['food', '뭐 먹지', ['food', 'dessert']], ['cafe', '뭐 마시지', ['cafe']], ['hot', '어디 가지', ['hot', 'culture']]];
  const draw = (g) => {
    const pool = [];
    d.rankings.filter((r) => g[2].includes(r.cat) && r.kind !== 'forecast').forEach((r) => r.items.forEach((x) => {
      for (let k = 0; k < Math.max(1, 6 - Math.ceil(x.r / 2)); k++) pool.push({ ...x, rt: r.title });
    }));
    const x = pool[rand(pool.length)];
    el.innerHTML = `<div class="seg">${groups.map((gg) => `<button type="button" data-g="${gg[0]}" aria-pressed="${gg[0] === g[0]}">${gg[1]}</button>`).join('')}</div><div class="done-box pick-res"><p class="eyebrow">오늘의 ${esc(g[1].replace('뭐 ', ''))}</p><h2>${esc(x.n)}</h2><p>${esc(x.l)}</p><p class="muted small">${esc(x.rt)} ${x.r}위 · 순위가 높을수록 잘 나와요</p><div class="btns"><a class="btn red" href="/item/${x.s}">자세히 보기</a><button class="btn" id="pk-again">다시 뽑기</button></div></div>`;
    $('#pk-again').onclick = () => draw(g);
    $$('[data-g]', el).forEach((b) => (b.onclick = () => draw(groups.find((gg) => gg[0] === b.dataset.g))));
    reportPlay('pick');
  };
  draw(groups[0]);
}

export const PLAYERS = {
  'play-poll': () => mountPoll(root()),
  'play-worldcup': worldcup,
  'play-test': test,
  'play-myrank': myrank,
  'play-quiz': quiz,
  'play-bingo': bingo,
  'play-predict': predict,
  'play-pick': pickToday,
};
export { pick };
