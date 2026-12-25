// 한눈에 랭킹 판 검사
//   node scripts/lists/check.mjs                지난 발행 목록(중복 피하기용) 보기
//   node scripts/lists/check.mjs 2026-12-26-am  그 판 검사(오류가 있으면 1로 끝남)
import fs from 'node:fs';
import { LISTS, EDITIONS, LIST_CATS, TONES, LAYOUTS, fullTitle } from '../../content/lists-all.mjs';

const id = process.argv[2];
if (!id) {
  console.log(`전체 ${LISTS.length}편 · 판 ${EDITIONS.length}개\n\n[최근 판 테마·색]`);
  EDITIONS.slice(0, 40).forEach((e) => console.log(`${e.id}  ${e.tone}  ${e.theme}`));
  console.log('\n[지난 게시물: 슬러그 | 제목 | 분야 | 모양]');
  LISTS.forEach((l) => console.log(`${l.date}  ${l.slug} | ${fullTitle(l)} | ${l.cat} | ${l.layout || 'grid'}`));
  process.exit(0);
}
const err = []; const warn = [];
const ed = EDITIONS.find((e) => e.id === id);
if (!ed) { console.error(`content/editions/${id}.json 이 없습니다.`); process.exit(1); }
const len = (s) => [...String(s || '')].length;
const need = (o, k, a, b, w) => { const n = len(o[k]); if (n < a || n > b) err.push(`${w}.${k}: ${a}~${b}자여야 하는데 ${n}자`); };
need(ed, 'theme', 6, 34, '판'); need(ed, 'intro', 20, 120, '판');
if (!TONES[ed.tone]) err.push(`판.tone: ${Object.keys(TONES).join('·')} 중 하나`);
const prev = EDITIONS[EDITIONS.indexOf(ed) + 1];
if (prev && prev.tone === ed.tone) warn.push(`색이 바로 앞 판과 같음(${ed.tone})`);
if (ed.posts.length < 3 || ed.posts.length > 6) err.push(`게시물은 3~6편이어야 하는데 ${ed.posts.length}편`);
if (new Set(ed.posts.map((p) => p.cat)).size < 2) warn.push('분야가 하나뿐임 — 두 분야 이상 섞으면 좋음');
if (new Set(ed.posts.map((p) => p.layout || 'grid')).size < 2) warn.push('모양이 하나뿐임 — bars·timeline·grid 를 섞으면 좋음');

const norm = (s) => s.replace(/[^가-힣a-z0-9]/gi, '').toLowerCase();
const BAD = /충격|경악|발칵|난리났|미쳤|역대급|레전드|클릭|총망라|파헤쳐|알아보겠습니다|살펴보겠습니다|사망|별세|자살|성폭|마약|탄핵|시신|참사|열애|이혼|불륜|몸매/;
for (const p of ed.posts) {
  const w = p.slug || '(슬러그 없음)';
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug || '') || p.slug.length > 57) err.push(`${w}: 슬러그는 영문 소문자·숫자·하이픈 57자 안쪽`);
  if (LISTS.filter((x) => x.slug === p.slug).length > 1) err.push(`${w}: 이미 쓴 슬러그`);
  if (LISTS.some((x) => x !== p && x.slug !== p.slug && norm(fullTitle(x)) === norm(fullTitle(p)))) err.push(`${w}: 이미 쓴 제목`);
  if (!LIST_CATS.some((c) => c.id === p.cat)) err.push(`${w}: 없는 분야 ${p.cat}`);
  if (p.layout && !LAYOUTS.includes(p.layout)) err.push(`${w}: 없는 모양 ${p.layout}`);
  if (p.tone && !TONES[p.tone]) err.push(`${w}: 없는 색 ${p.tone}`);
  need(p, 'hook', 6, 26, w); need(p, 'title', 2, 18, w); need(p, 'accent', 2, 18, w); need(p, 'sub', 10, 60, w); need(p, 'foot', 30, 120, w); need(p, 'check', 6, 30, w);
  const n = (p.items || []).length;
  const max = { grid: 16, bars: 10, timeline: 10 }[p.layout || 'grid'];
  if (n < 5 || n > max) err.push(`${w}: ${p.layout || 'grid'} 항목은 5~${max}개인데 ${n}개`);
  (p.items || []).forEach((it, i) => {
    const at = `${w}[${i + 1}]`;
    if (!it[0]) err.push(`${at}: 이름 없음`);
    if (len(it[0]) > 22) warn.push(`${at}: 이름이 김(${len(it[0])}자)`);
    if (len(it[1]) > 18) warn.push(`${at}: 값이 김(${len(it[1])}자)`);
    if (len(it[2]) > 30) warn.push(`${at}: 설명이 김(${len(it[2])}자)`);
    if (p.layout === 'bars') {
      if (typeof it[4] !== 'number' || !(it[4] > 0)) err.push(`${at}: bars 는 다섯째 칸에 0보다 큰 숫자가 필요`);
      else if (i && it[4] > p.items[i - 1][4]) err.push(`${at}: bars 는 큰 값부터 — 앞 항목보다 큼`);
      if (!it[1]) err.push(`${at}: bars 는 값 글자가 필요`);
    }
    if (p.layout === 'timeline' && !it[1]) err.push(`${at}: timeline 은 둘째 칸에 때(연도·날짜)가 필요`);
  });
  if (new Set((p.items || []).map((x) => x[0])).size !== n) err.push(`${w}: 같은 이름의 항목이 있음`);
  if (!p.sources || !p.sources.length) err.push(`${w}: sources 가 없음`);
  else {
    p.sources.forEach((s) => { if (!s.n || !/^https:\/\//.test(s.u || '')) err.push(`${w}: 출처에 이름(n)과 https 주소(u)가 필요`); });
    if (new Set(p.sources.map((s) => s.u)).size < 2) warn.push(`${w}: 출처가 하나 — 공식 자료가 아니면 두 곳 이상에서 확인`);
  }
  const story = (p.story || []).join('');
  if (len(story) < 180) err.push(`${w}: story(해설)는 합쳐서 180자 이상(지금 ${len(story)}자)`);
  if (!p.faq || p.faq.length < 2) err.push(`${w}: faq 2개 이상`);
  if (!p.tags || p.tags.length < 2) err.push(`${w}: tags 2개 이상`);
  const all = JSON.stringify([p.hook, p.title, p.accent, p.sub, p.foot, p.items, p.story, p.faq]);
  const bad = all.match(BAD); if (bad) err.push(`${w}: 쓰지 않는 표현·소재 "${bad[0]}"`);
  for (const k of ['og', 'card']) if (!fs.existsSync(`public/img/lists/${p.slug}-${k}.png`)) err.push(`${w}: ${k} 이미지 없음 → python3 scripts/lists/cards.py`);
}
warn.forEach((x) => console.log('경고 ', x));
err.forEach((x) => console.log('오류 ', x));
console.log(err.length ? `\n오류 ${err.length}건 — 고친 뒤 다시 검사하세요.` : `\n통과: ${id} "${ed.theme}" ${ed.posts.length}편 (경고 ${warn.length}건)`);
process.exit(err.length ? 1 : 0);
