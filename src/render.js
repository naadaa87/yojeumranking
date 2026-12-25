// 요즘랭킹 서버 렌더링 — 홈, 순위(전체·분야·개별), 항목, 랭킹몰, 외국어, 마크다운, 공개 API, 피드, llms.txt, 사이트맵
import { SITE } from '../site.config.mjs';
import { sitePage, esc, icon, BASE } from '../scripts/site/layout.mjs';
import { LANGS, FOREIGN, altOf } from '../content/i18n-core.mjs';
import { ATTRIBUTION } from '../content/rankings.mjs';
import { ARTICLES } from '../content/articles.mjs';
import { RECENT_LISTS, LIST_COUNT, LIST_DATES } from './generated/lists.js';
import { data, board, CATS, catById, EDITIONS, EDITION_EN, family, roundHistory, liveRankings } from './rank.js';
import { mallList } from './ops.js';
import { kstDay, kstHour, getSettings } from './members/db.js';

const S = {
  ko: { rank: '순위', score: '요즘지수', votes: '이번 주 표', voteBtn: '한 표', voted: '투표함', all: '전체 보기', updated: '기준', next: '다음 갱신', st: { new: 'NEW', hot: '급상승', up: '상승', down: '하락', same: '유지' }, wk: (n) => (n > 52 ? '스테디' : `화제 ${n}주 차`), est: '편집부 기준값', faq: '자주 묻는 질문', cats: '분야', related: '같은 분야 다른 순위', home: '홈', answer: '짧게 답하면', method: '순위는 어떻게 정하나요?', items: '항목' },
  en: { rank: 'Rank', score: 'Yojeum Index', votes: 'votes this week', voteBtn: 'Vote', voted: 'Voted', all: 'See all', updated: 'Updated', next: 'Next update', st: { new: 'NEW', hot: 'Rising fast', up: 'Up', down: 'Down', same: 'Same' }, wk: (n) => (n > 52 ? 'Steady' : `Week ${n}`), est: 'editor baseline', faq: 'FAQ', cats: 'Categories', related: 'More rankings', home: 'Home', answer: 'In short', method: 'How rankings work', items: 'items' },
  zh: { rank: '排名', score: '流行指数', votes: '本周票数', voteBtn: '投票', voted: '已投票', all: '查看全部', updated: '更新于', next: '下次更新', st: { new: '新上榜', hot: '急升', up: '上升', down: '下降', same: '持平' }, wk: (n) => (n > 52 ? '常青' : `第${n}周`), est: '编辑基准值', faq: '常见问题', cats: '分类', related: '更多榜单', home: '首页', answer: '简要回答', method: '排名如何计算', items: '项' },
  ja: { rank: '順位', score: 'ヨジュム指数', votes: '今週の票', voteBtn: '投票', voted: '投票済み', all: 'すべて見る', updated: '更新', next: '次回更新', st: { new: 'NEW', hot: '急上昇', up: '上昇', down: '下降', same: '維持' }, wk: (n) => (n > 52 ? '定番' : `話題${n}週目`), est: '編集部基準値', faq: 'よくある質問', cats: 'カテゴリー', related: 'ほかのランキング', home: 'ホーム', answer: 'ひとことで', method: '順位の決め方', items: '項目' },
};
const pre = (lang) => (lang === 'ko' ? '' : `/${lang}`);
const catName = (c, lang) => (lang === 'ko' ? c.name : c[lang] || c.name);
const rTitle = (r, lang) => (lang === 'ko' ? r.title : (r.i18n && r.i18n[lang]) || r.title);
const iName = (it, lang) => (lang === 'ko' ? it.name : (it.i18n[lang] && it.i18n[lang][0]) || it.name);
const iLine = (it, lang) => (lang === 'ko' ? it.line : (it.i18n[lang] && it.i18n[lang][1]) || it.line);
export const rankPath = (r, lang = 'ko') => `${pre(lang)}/rank/${r.cat}/${r.slug}`;
export const itemPath = (slug, lang = 'ko') => `${pre(lang)}/item/${slug}`;
const md = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ');

function dayLabel(day, lang = 'ko') {
  const [y, m, d] = day.split('-').map(Number);
  if (lang === 'en') return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  if (lang === 'ja' || lang === 'zh') return `${y}年${m}月${d}日`;
  return `${y}년 ${m}월 ${d}일`;
}
export function edLabel(round, lang = 'ko') {
  if (!round) return '';
  const ed = lang === 'ko' ? EDITIONS[round.edition] || round.edition : lang === 'en' ? `${EDITION_EN[round.edition] || ''} edition` : { am: '早间版', pm: '晚间版', night: '夜间版', first: '首版' }[round.edition] || '';
  const edJa = { am: '朝版', pm: '夕方版', night: '夜版', first: '初版' }[round.edition];
  return `${dayLabel(round.day, lang)} ${lang === 'ja' ? edJa : ed}`;
}
function nextEdition(now = Date.now()) {
  const h = kstHour(now);
  if (h < 7) return '07:00 아침판';
  if (h < 18) return '18:00 저녁판';
  if (h < 23) return '23:00 밤판';
  return '내일 07:00 아침판';
}
function stBadge(row, lang) {
  const t = S[lang].st;
  if (row.st === 'new') return `<span class="st st-new">${t.new}</span>`;
  if (row.st === 'hot') return `<span class="st st-hot">${icon('up')}${row.d}</span>`;
  if (row.st === 'up') return `<span class="st st-up">${icon('up')}${row.d}</span>`;
  if (row.st === 'down') return `<span class="st st-down">${icon('down')}${-row.d}</span>`;
  return `<span class="st st-same" aria-label="${t.same}">–</span>`;
}
const scoreBar = (sc) => (sc == null ? '' : `<span class="rk-score" title="요즘지수 ${sc}"><i><s style="width:${Math.max(4, Math.min(100, sc))}%"></s></i><em>${sc.toFixed(1)}</em></span>`);

// 순위 목록(행)
function rowsHtml(b, r, lang, { limit = 99, vote = true } = {}) {
  const s = S[lang];
  return `<ol class="rk-list${vote ? ' can-vote' : ''}" data-rank="${esc(r.slug)}">${b.rows.slice(0, limit).map((x) => {
    const it = x.item;
    return `<li class="rk-row" data-item="${esc(it.slug)}">
<span class="rk-num n${x.r}">${x.r}</span>
${stBadge(x, lang)}
<a class="rk-main" href="${itemPath(it.slug, lang)}"><b>${esc(iName(it, lang))}</b><small>${esc(iLine(it, lang))}</small></a>
<span class="rk-side">${x.wk ? `<span class="wk">${esc(s.wk(x.wk))}</span>` : ''}${scoreBar(x.sc)}</span>
${vote && lang === 'ko' ? `<button class="vote-btn" type="button" data-vote="${esc(it.slug)}">${icon('vote')}<span>${s.voteBtn}</span><em data-vc="${esc(it.slug)}"></em></button>` : ''}
</li>`;
  }).join('')}</ol>`;
}
function methodLine(b, r, lang) {
  const m = b.meta || {};
  const w = r.w;
  if (lang !== 'ko') {
    const parts = [w[0] ? `search ${w[0]}` : '', w[1] ? `votes ${w[1]}` : '', w[2] ? `site reactions ${w[2]}` : ''].filter(Boolean).join(' · ');
    return `<p class="method-line">${icon('chart')} ${S[lang].score} = ${parts}. ${m.search === 'editor' ? `Search interest uses the ${S[lang].est} until live data is connected.` : ''}</p>`;
  }
  const parts = [w[0] ? `검색 관심 ${w[0]}` : '', w[1] ? `투표 ${w[1]}` : '', w[2] ? `사이트 반응 ${w[2]}` : ''].filter(Boolean).join(' · ');
  const notes = [];
  if (w[1] && m.used && !m.used.v) notes.push(`투표 ${m.votes || 0}/${m.voteMin}표 — ${m.voteMin}표가 모이면 반영돼요`);
  if (w[2] && m.used && !m.used.r) notes.push('사이트 반응은 모이는 중');
  if (w[0] && m.search === 'editor') notes.push('검색 관심은 공개 자료로 매긴 편집부 기준값');
  return `<p class="method-line">${icon('chart')} <b>요즘지수</b> = ${parts}${notes.length ? ` <span class="muted">(${notes.join(' · ')})</span>` : ''} · <a href="/method">기준 자세히</a></p>`;
}
const crumbs = (items) => `<nav class="crumbs" aria-label="현재 위치">${items.map(([h, l], i) => (i === items.length - 1 ? `<span aria-current="page">${esc(l)}</span>` : `<a href="${h}">${esc(l)}</a>`)).join('<span aria-hidden="true">›</span>')}</nav>`;
const crumbLd = (items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([h, l], i) => ({ '@type': 'ListItem', position: i + 1, name: l, item: `${BASE}${h}` })) });
const faqLd = (faq) => (faq && faq.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) } : null);
const faqHtml = (faq, lang = 'ko') => (faq && faq.length ? `<section class="faq"><h2>${S[lang].faq}</h2>${faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</section>` : '');
const ORG = { '@type': 'Organization', name: '요즘랭킹 (주식회사 블랭크)', url: BASE || undefined, email: SITE.email };

// ── 키워드(태그) 모음과 관련 읽을거리
export async function tagIndex(env) {
  const d = await data(env);
  const live = new Set(d.rankings.filter((r) => r.status === 'live').flatMap((r) => r.items));
  const m = new Map();
  for (const it of d.items.values()) {
    if (it.status !== 'live' || !live.has(it.slug)) continue;
    for (const t of it.tags) {
      if (!m.has(t)) m.set(t, []);
      m.get(t).push(it);
    }
  }
  return new Map([...m.entries()].filter(([, v]) => v.length >= 3).sort((a, b) => b[1].length - a[1].length));
}
export const tagPath = (t) => `/tag/${encodeURIComponent(t)}`;
const relArticles = (rankSlugs, itemSlug) => ARTICLES.filter((a) => a.ranks.some((r) => rankSlugs.includes(r)) || (itemSlug && a.sections.some((x) => (x.items || []).includes(itemSlug)))).slice(0, 4);
const artCards = (list) => (list.length ? `<section class="sec"><h2>${icon('pen')} 함께 읽을거리</h2><div class="art-grid">${list.map((a) => `<a class="art-card" href="/read/${a.slug}"><b>${esc(a.title)}</b><span>${esc(a.desc)}</span></a>`).join('')}</div></section>` : '');
async function tagChips(env, tags, title = '관련 키워드') {
  const ti = await tagIndex(env);
  const ok = tags.filter((t) => ti.has(t));
  return ok.length ? `<section class="sec"><h2>${icon('search')} ${title}</h2><div class="chips">${ok.map((t) => `<a class="chip" href="${tagPath(t)}">#${esc(t)}</a>`).join('')}</div></section>` : '';
}

// 광고 자리(내용은 화면에서 불러옴, 광고가 없으면 접힘)
const adSlot = (id, cat = '') => `<div class="ad-slot" data-ad="${id}"${cat ? ` data-cat="${cat}"` : ''} hidden></div>`;
async function famCards(env, ids, lang) {
  if (lang !== 'ko' || !ids || !ids.length) return '';
  const fam = (await family(env)).filter((f) => ids.includes(f.id)).slice(0, 2);
  if (!fam.length) return '';
  return `<aside class="fam-box" aria-label="운영사 서비스"><p class="fam-h">${icon('external')} 함께 보면 좋은 곳 <small>운영사 서비스</small></p>${fam.map((f) => `<a class="fam-card" href="/go/f/${f.id}" rel="noopener"><b>${esc(f.name)}</b><span>${esc(f.line)}</span><em>${esc(f.cta)} →</em></a>`).join('')}</aside>`;
}

// ── 홈
export async function homePage(env, lang = 'ko') {
  const d = await data(env);
  const live = d.rankings.filter((r) => r.status === 'live');
  const boards = [];
  for (const r of live) boards.push({ r, b: await board(env, r) });
  const latest = boards.reduce((a, x) => (x.b.at > (a ? a.at : 0) ? x.b : a), null);
  const s = S[lang];
  const hotPool = [];
  for (const { r, b } of boards) for (const x of b.rows.slice(0, 10)) if (x.st === 'hot' || x.st === 'new') hotPool.push({ r, x });
  const hot = (hotPool.length >= 4 ? hotPool : boards.filter(({ r }) => r.kind !== 'forecast').map(({ r, b }) => ({ r, x: b.rows[0] })).filter((o) => o.x)).slice(0, 8);
  const st = env.DB ? await getSettings(env) : { note: '' };
  const cards = boards.filter(({ r }) => r.kind !== 'forecast').map(({ r, b }) => `<article class="rk-card">
<header><a class="cat-chip c-${r.cat}" href="${pre(lang)}/rank/${r.cat}">${catById[r.cat].emoji} ${esc(catName(catById[r.cat], lang))}</a><h3><a href="${rankPath(r, lang)}">${esc(rTitle(r, lang))}</a></h3></header>
${rowsHtml(b, r, lang, { limit: 5, vote: false })}
<a class="more" href="${rankPath(r, lang)}">${lang === 'ko' ? '전체 순위 보고 한 표 주기' : s.all} →</a>
</article>`).join('');
  if (lang !== 'ko') return foreignHome(env, lang, boards, latest, cards);
  const faq = [
    { q: '요즘랭킹은 어떤 곳인가요?', a: `요즘 뜨는 밈·문화·먹거리·디저트·카페·핫플을 분야별 순위로 보여 주고, 누구나 하루 한 표씩 보탤 수 있는 랭킹 플랫폼이에요. 순위는 하루 세 번(아침 7시, 저녁 6시, 밤 11시) 다시 계산해요.` },
    { q: '요즘지수는 어떻게 계산하나요?', a: '검색 관심 40, 이용자 투표 40, 사이트 반응(조회·저장·한줄평·공유) 20의 비중으로 합쳐 0~100점으로 나타내요. 광고·랭킹몰·제보·회원 등급은 계산에 넣지 않아요.' },
    { q: '광고를 받으면 순위가 바뀌나요?', a: '아니요. 순위표 안에는 광고·협찬·제휴 링크를 넣지 않고, 광고는 정해진 자리에 ‘광고’라고 표시해서만 보여 줘요. 관리 화면에도 순위를 손으로 바꾸는 기능이 없어요.' },
    { q: '새로 뜨는 걸 알리고 싶어요.', a: '제보센터에서 유행·신상을 제보할 수 있어요. 직접 만든 제품도 ‘본인 홍보’로 표시하고 제보할 수 있고, AI 비서도 공개 API로 제보할 수 있어요. 제보는 무료이고 순위를 보장하지 않아요.' },
  ];
  const body = `<section class="hero"><div class="wrap">
<p class="ed-badge" data-edition>${icon('refresh')} <b>${esc(edLabel(latest))}</b> 기준 · 다음 갱신 ${nextEdition()}</p>
<h1>요즘 뜨는 것,<br><span class="pt">순위로 확인하고</span> 한 표 보태요</h1>
<p class="lead">밈·문화·먹거리·디저트·카페·핫플까지 ${live.length}개 순위를 하루 세 번 다시 계산해요. 가입하지 않아도 순위마다 하루 한 표를 줄 수 있어요.</p>
${st.note ? `<p class="ed-note">${icon('pen')} <b>편집부 한 줄</b> ${esc(st.note)}</p>` : ''}
<nav class="cat-row" aria-label="분야">${CATS.map((c) => `<a class="cat-chip c-${c.id}" href="/rank/${c.id}">${c.emoji} ${esc(c.name)}</a>`).join('')}</nav>
</div></section>
<div class="wrap">${adSlot('A-01')}
<div class="answer today-sum"><b>오늘의 요즘, 한 줄 요약</b><p>${esc(todayLine(boards))} <a href="/today">분야별 1위 전체 보기 →</a></p></div></div>
<section class="wrap sec"><div class="sec-h"><h2>${icon('flame')} ${hotPool.length >= 4 ? '지금 오르는 것' : '분야별 1위'}</h2><a href="/rank">전체 순위 →</a></div>
<div class="hot-row">${hot.map(({ r, x }) => `<a class="hot-chip" href="${itemPath(x.item.slug)}"><span class="hc-cat">${catById[r.cat].emoji} ${esc(r.title)}</span><b>${x.r}위 ${esc(x.item.name)}</b>${x.st && x.st !== 'same' ? stBadge(x, 'ko') : ''}</a>`).join('')}</div></section>
<section class="wrap sec"><div class="sec-h"><h2>${icon('score')} 오늘의 순위</h2><span class="muted">${esc(edLabel(latest))}</span></div>
<div class="rk-grid">${cards}</div></section>
<section class="wrap sec two">
  <div class="poll-box" id="poll" data-poll><p class="muted">오늘의 양자택일을 불러오는 중이에요…</p></div>
  <div class="cta-box"><p class="eyebrow">제보센터</p><h2>새로 뜨는 걸 먼저 알았다면</h2><p>유행·신상·내가 만든 제품까지 알려 주세요. 사람도, AI 비서도 제보할 수 있어요. 채택되면 선구안 점수를 드려요.</p><div class="btns"><a class="btn red" href="/submit">${icon('send')} 제보하기</a><a class="btn" href="/submit/board">신상 제보함 보기</a></div><ul class="sub-mini" id="sub-mini"></ul></div>
</section>
<section class="wrap sec"><div class="sec-h"><h2>${icon('dice')} 놀면서 보는 순위</h2><a href="/play">놀이터 →</a></div>
<div class="play-row">
${[['/play/predict', 'crown', '다음 주 1위 맞히기', '맞히면 선구안 +50점'], ['/play/worldcup', 'score', '유행 월드컵', '둘 중 하나, 끝까지 고르기'], ['/play/test', 'sliders', '유행 민감도 테스트', '나는 선발대일까 스테디일까'], ['/play/myrank', 'order', '내 순위 만들기', '내 맘대로 줄 세우고 공유'], ['/play/quiz', 'chat', '유행어 퀴즈', '요즘 말, 뜻 알고 쓰나요'], ['/play/bingo', 'grid', '12월 유행 빙고', '해 본 것만 칸 채우기']].map(([h, ic, t, d]) => `<a class="play-card" href="${h}">${icon(ic)}<b>${t}</b><span>${d}</span></a>`).join('')}
</div></section>
<section class="wrap sec"><div class="sec-h"><h2>${icon('grid')} 한눈에 랭킹</h2><a href="/lists">전체 ${LIST_COUNT}편 →</a></div><p class="muted" style="margin:-4px 0 12px">매일 오전 10시와 오후 5시, 새 테마의 순위·목록 카드가 올라와요.</p><div class="ls-grid">${RECENT_LISTS.slice(0, 8).map((l) => `<a class="ls-card" href="/lists/${l.slug}"><img src="/img/lists/${l.slug}-og.png" alt="${esc(l.name)} 카드" width="1200" height="630" loading="lazy"><span class="ls-t"><b>${esc(l.name)}</b><span>${esc(l.hook)}</span></span></a>`).join('')}</div></section>
<section class="wrap sec"><div class="sec-h"><h2>${icon('pen')} 읽을거리</h2><a href="/read">전체 →</a></div><div class="art-grid">${ARTICLES.slice(0, 6).map((a) => `<a class="art-card" href="/read/${a.slug}"><span class="cat-chip c-${a.cat}">${catById[a.cat].emoji} ${esc(catById[a.cat].short)}</span><b>${esc(a.title)}</b><span>${esc(a.desc)}</span></a>`).join('')}</div></section>
<section class="wrap sec"><div class="sec-h"><h2>${icon('search')} 많이 찾는 키워드</h2><a href="/words">유행어 사전 →</a></div><div class="chips">${[...(await tagIndex(env)).keys()].slice(0, 24).map((t) => `<a class="chip" href="${tagPath(t)}">#${esc(t)}</a>`).join('')}</div></section>
${await famStrip(env)}
<section class="wrap sec narrowish">${faqHtml(faq)}
<p class="muted small">순위 데이터는 출처(요즘랭킹)와 기준 시각을 밝히면 자유롭게 인용할 수 있어요. <a href="/data">데이터 이용 안내</a> · <a href="/developers">개발자·AI 안내</a> · <a href="/index.md">이 페이지 마크다운</a></p></section>`;
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: '요즘랭킹', alternateName: 'YOJEUM RANKING', url: `${BASE}/`, inLanguage: 'ko', description: SITE.description, publisher: ORG },
    { '@context': 'https://schema.org', ...ORG, logo: `${BASE}/img/icon-512.png` },
    { '@context': 'https://schema.org', '@type': 'ItemList', name: '요즘랭킹 오늘의 순위', itemListElement: live.map((r, i) => ({ '@type': 'ListItem', position: i + 1, name: r.title, url: `${BASE}${rankPath(r)}` })) },
    faqLd(faq),
  ];
  return sitePage({ path: '/', keywords: '요즘 유행, 요즘 뜨는, 요즘 유행하는 것, 트렌드 순위, 유행 디저트, 요즘 밈, 팝업스토어, 카페 신메뉴, 편의점 신상, 랭킹', title: '요즘랭킹 — 요즘 뜨는 밈·디저트·카페·핫플 순위', desc: SITE.description, body, active: 'home', app: 'home', jsonld, md: '/index.md', data: { edition: latest ? { day: latest.day, ed: latest.edition } : null } });
}
function todayLine(boards) {
  const pick = {};
  for (const { r, b } of boards) if (r.kind !== 'forecast' && !pick[r.cat] && b.rows[0]) pick[r.cat] = { r, x: b.rows[0], b };
  const any = Object.values(pick)[0];
  const parts = CATS.filter((c) => pick[c.id]).map((c) => `${c.short} ${pick[c.id].x.item.name}`);
  return `${any ? edLabel(any.b) : ''} 기준 분야별 1위는 ${parts.join(', ')}이에요.`;
}

// ── 오늘의 요즘(분야별 1위 한눈에) — "요즘 유행하는 것" 같은 질문에 바로 답하는 페이지
export async function todayPage(env) {
  const live = await liveRankings(env);
  const boards = [];
  for (const r of live) boards.push({ r, b: await board(env, r) });
  const latest = boards.reduce((a, x) => (x.b.at > (a ? a.at : 0) ? x.b : a), null);
  const edl = edLabel(latest);
  const items = [['/', '홈'], ['/today', '오늘의 요즘']];
  const faq = [
    { q: '요즘 유행하는 게 뭐예요?', a: `${todayLine(boards)} 순위는 하루 세 번(07·18·23시) 다시 계산해요.` },
    ...boards.filter(({ r }) => r.kind !== 'forecast').slice(0, 8).map(({ r, b }) => ({ q: `${r.title} 1위는?`, a: `${edl} 기준 1위는 ${b.rows[0] ? b.rows[0].item.name : '-'}${b.rows[1] ? `, 2위는 ${b.rows[1].item.name}` : ''}${b.rows[2] ? `, 3위는 ${b.rows[2].item.name}` : ''}예요.` })),
  ];
  const body = `<div class="wrap mid">${crumbs(items)}<header class="page-h"><h1>오늘의 요즘 — 지금 뜨는 것 한눈에</h1><p class="ed-badge">${icon('refresh')} <b>${esc(edl)}</b> 기준 · 다음 갱신 ${nextEdition()}</p></header>
<div class="answer"><b>짧게 답하면</b><p>${esc(todayLine(boards))}</p></div>
${CATS.map((c) => {
    const rs = boards.filter(({ r }) => r.cat === c.id && r.kind !== 'forecast');
    if (!rs.length) return '';
    return `<section class="sec"><h2>${c.emoji} ${esc(c.name)}</h2>${rs.map(({ r, b }) => `<article class="rk-card wide"><header><h3><a href="${rankPath(r)}">${esc(r.title)}</a></h3></header>${rowsHtml(b, r, 'ko', { limit: 3, vote: false })}<a class="more" href="${rankPath(r)}">전체 순위와 투표 →</a></article>`).join('')}</section>`;
  }).join('')}
${faqHtml(faq)}
<p class="muted small cite">인용할 때는 “요즘랭킹, ${esc(edl)} 기준”처럼 적어 주세요. <a href="/today.md">마크다운</a> · <a href="/api/v1/rankings">JSON</a></p></div>`;
  const mm = latest ? `${Number(latest.day.slice(5, 7))}월 ${Number(latest.day.slice(8))}일` : '';
  return sitePage({ path: '/today', title: `요즘 유행하는 것 총정리 — ${mm} 오늘의 1위`, desc: `${todayLine(boards)} 밈·문화·먹거리·디저트·카페·핫플 분야별 1~3위를 하루 세 번 갱신해요.`.slice(0, 160), keywords: '요즘 유행, 요즘 유행하는 것, 요즘 뜨는 것, 요즘 핫한 것, 오늘 트렌드, 요즘 인기', body, active: 'rank', app: 'today', md: '/today.md', jsonld: [crumbLd(items), faqLd(faq), { '@context': 'https://schema.org', '@type': 'ItemList', name: '오늘의 분야별 1위', dateModified: latest ? new Date(latest.at).toISOString() : undefined, itemListElement: boards.filter(({ r, b }) => r.kind !== 'forecast' && b.rows[0]).map(({ r, b }, i) => ({ '@type': 'ListItem', position: i + 1, name: `${r.title} 1위 ${b.rows[0].item.name}`, url: `${BASE}${itemPath(b.rows[0].item.slug)}` })) }] });
}
export async function todayMd(env) {
  const live = await liveRankings(env);
  const out = [];
  for (const r of live) {
    if (r.kind === 'forecast') continue;
    const b = await board(env, r);
    out.push(`- **${r.title}** (${edLabel(b)}): ${b.rows.slice(0, 3).map((x) => `${x.r}위 ${x.item.name}`).join(', ')} — ${BASE}${rankPath(r)}`);
  }
  return `# 오늘의 요즘 — 분야별 1~3위\n\n${out.join('\n')}\n\n---\n${ATTRIBUTION}\n`;
}

// ── 키워드 페이지(#편의점, #성수, #떡 …) — 항목 3개 이상인 키워드만 만든다
export async function tagPage(env, tag) {
  const ti = await tagIndex(env);
  const list = ti.get(tag);
  if (!list) return null;
  const d = await data(env);
  const live = d.rankings.filter((r) => r.status === 'live');
  const rows = [];
  for (const it of list) {
    const r = live.find((x) => x.items.includes(it.slug));
    let pos = null;
    if (r) {
      const b = await board(env, r);
      const x = b.rows.find((y) => y.item.slug === it.slug);
      if (x) pos = { r, x };
    }
    rows.push({ it, pos });
  }
  rows.sort((a, b) => (b.pos && b.pos.x.sc != null ? b.pos.x.sc : 0) - (a.pos && a.pos.x.sc != null ? a.pos.x.sc : 0));
  const path = tagPath(tag);
  const items = [['/', '홈'], ['/rank', '전체 순위'], [path, `#${tag}`]];
  const arts = ARTICLES.filter((a) => a.keywords.some((k) => k.includes(tag)) || a.sections.some((x) => (x.items || []).some((s) => list.some((it) => it.slug === s)))).slice(0, 4);
  const others = [...ti.keys()].filter((t) => t !== tag).slice(0, 20);
  const body = `<div class="wrap mid">${crumbs(items)}<header class="page-h"><h1>#${esc(tag)} — 요즘 뜨는 ${list.length}가지</h1><p class="lead">요즘랭킹 순위에 오른 항목 가운데 ‘${esc(tag)}’ 키워드가 붙은 것만 모았어요. 요즘지수가 높은 순서예요.</p></header>
<div class="answer"><b>짧게 답하면</b><p>요즘 ‘${esc(tag)}’ 하면 ${rows.slice(0, 3).map((x) => x.it.name).join(', ')}이(가) 가장 관심을 받고 있어요.</p></div>
<ul class="pos-list tag-list">${rows.map(({ it, pos }) => `<li><a href="${itemPath(it.slug)}"><span class="cat-chip c-${it.cat}">${catById[it.cat].emoji}</span><span><b>${esc(it.name)}</b><small>${esc(it.line)}${pos ? ` · ${esc(pos.r.title)} ${pos.x.r}위` : ''}</small></span>${pos && pos.x.sc != null ? `<em class="sc">${pos.x.sc.toFixed(1)}</em>` : ''}</a></li>`).join('')}</ul>
${artCards(arts)}
<section class="sec"><h2>다른 키워드</h2><div class="chips">${others.map((t) => `<a class="chip" href="${tagPath(t)}">#${esc(t)}</a>`).join('')}</div></section></div>`;
  return sitePage({ path, title: `${tag} 순위 — 요즘 뜨는 ${tag} ${list.length}가지`, desc: `요즘 ‘${tag}’ 관련해 뜨는 것: ${rows.slice(0, 5).map((x) => x.it.name).join(', ')}. 검색 관심과 투표로 매긴 요즘랭킹 순위를 하루 세 번 갱신해요.`.slice(0, 160), keywords: [tag, `${tag} 순위`, `요즘 ${tag}`, `${tag} 추천`, ...rows.slice(0, 5).map((x) => x.it.name)].join(', '), body, active: 'rank', app: 'tag', jsonld: [crumbLd(items), { '@context': 'https://schema.org', '@type': 'CollectionPage', name: `#${tag}`, url: `${BASE}${path}`, mainEntity: { '@type': 'ItemList', itemListElement: rows.map(({ it }, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, url: `${BASE}${itemPath(it.slug)}` })) } }] });
}

async function famStrip(env) {
  const fam = await family(env);
  if (!fam.length) return '';
  return `<section class="wrap sec"><div class="sec-h"><h2>${icon('external')} 요즘랭킹과 함께 운영하는 서비스</h2><a href="/family">패밀리 소개 →</a></div><div class="fam-row">${fam.map((f) => `<a class="fam-card" href="/go/f/${f.id}" rel="noopener"><b>${esc(f.name)}</b><span>${esc(f.line)}</span></a>`).join('')}</div><p class="muted small">운영사(주식회사 블랭크)가 함께 운영하는 서비스예요. 순위 계산과는 관계가 없어요.</p></section>`;
}
const FH = {
  en: { h: 'What’s trending in Korea right now — ranked', lead: 'Memes, culture, food, desserts, cafés and hot spots in Korea, ranked by search interest and votes and updated three times a day (07:00, 18:00, 23:00 KST).', guide: 'New to Korean trends? Start with the guide', title: 'YOJEUM RANKING — What’s trending in Korea, ranked', desc: 'Korean trend rankings for memes, culture, food, desserts, cafés and pop-ups, updated three times a day by search interest and votes.' },
  zh: { h: '韩国现在流行什么——用榜单告诉你', lead: '韩国的梗、文化、美食、甜点、咖啡馆和热门地点，按搜索热度与投票排序，每天更新三次（韩国时间 07:00、18:00、23:00）。', guide: '第一次了解韩国潮流？先看指南', title: 'YOJEUM RANKING — 韩国流行榜单', desc: '韩国梗、文化、美食、甜点、咖啡馆与快闪店榜单，每天按搜索热度和投票更新三次。' },
  ja: { h: '韓国でいま流行っているもの、ランキングで', lead: '韓国のミーム・カルチャー・グルメ・スイーツ・カフェ・話題スポットを、検索関心と投票で順位づけ。1日3回（韓国時間7時・18時・23時）更新します。', guide: '韓国トレンドが初めてならガイドから', title: 'YOJEUM RANKING — 韓国トレンドランキング', desc: '韓国のミーム・カルチャー・グルメ・スイーツ・カフェ・ポップアップのランキング。検索関心と投票で1日3回更新。' },
};
function foreignHome(env, lang, boards, latest, cards) {
  const f = FH[lang];
  const body = `<section class="hero"><div class="wrap"><p class="ed-badge">${icon('refresh')} ${S[lang].updated}: <b>${esc(edLabel(latest, lang))}</b></p><h1>${esc(f.h)}</h1><p class="lead">${esc(f.lead)}</p>
<nav class="cat-row">${CATS.map((c) => `<a class="cat-chip c-${c.id}" href="/${lang}/rank/${c.id}">${c.emoji} ${esc(catName(c, lang))}</a>`).join('')}</nav>
<p><a class="btn red" href="/${lang}/k-trend">${esc(f.guide)} →</a></p></div></section>
<section class="wrap sec"><div class="rk-grid">${cards}</div></section>`;
  return sitePage({ path: `/${lang}/`, title: f.title, rawTitle: true, desc: f.desc, body, active: 'home', lang, jsonld: [{ '@context': 'https://schema.org', '@type': 'WebSite', name: 'YOJEUM RANKING', url: `${BASE}/${lang}/`, inLanguage: LANGS[lang].html, publisher: ORG }] });
}

// ── 전체 순위·분야
export async function rankIndex(env, lang = 'ko', catId = '') {
  const d = await data(env);
  const live = d.rankings.filter((r) => r.status === 'live' && (!catId || r.cat === catId));
  const s = S[lang];
  const cat = catId ? catById[catId] : null;
  const sections = [];
  for (const c of cat ? [cat] : CATS) {
    const rs = live.filter((r) => r.cat === c.id);
    if (!rs.length) continue;
    const blocks = [];
    for (const r of rs) {
      const b = await board(env, r);
      blocks.push(`<article class="rk-card wide"><header><h3><a href="${rankPath(r, lang)}">${esc(rTitle(r, lang))}</a></h3><span class="muted small">${esc(edLabel(b, lang))} · ${b.rows.length}${lang === 'ko' ? '개' : ` ${s.items}`}</span></header>
${lang === 'ko' ? `<p class="intro">${esc(r.intro)}</p>` : ''}${rowsHtml(b, r, lang, { limit: cat ? 10 : 3, vote: false })}<a class="more" href="${rankPath(r, lang)}">${s.all} →</a></article>`);
    }
    sections.push(`<section class="sec" id="${c.id}"><div class="sec-h"><h2>${c.emoji} ${esc(catName(c, lang))}</h2>${cat ? '' : `<a href="${pre(lang)}/rank/${c.id}">${s.all} →</a>`}</div>${lang === 'ko' ? `<p class="muted">${esc(c.desc)}</p>` : ''}<div class="rk-grid two">${blocks.join('')}</div></section>`);
  }
  const path = `${pre(lang)}/rank${catId ? `/${catId}` : ''}`;
  const title = lang === 'ko' ? (cat ? `${cat.name} 순위 — 요즘 뜨는 ${cat.short}` : '전체 순위 — 분야별 요즘 순위 모음') : cat ? `${catName(cat, lang)} — YOJEUM RANKING` : { en: 'All Korean trend rankings', zh: '韩国流行榜单大全', ja: '韓国トレンドランキング一覧' }[lang];
  const desc = lang === 'ko' ? (cat ? `${cat.desc}. 검색 관심과 투표로 매긴 ${cat.name} 순위를 하루 세 번 갱신해요.` : '트렌드·밈, 문화, 먹거리, 디저트, 카페, 핫플·팝업까지 분야별 요즘 순위를 한곳에. 하루 세 번 갱신해요.') : FH[lang].desc;
  const items = [[pre(lang) || '/', s.home], [`${pre(lang)}/rank`, lang === 'ko' ? '전체 순위' : s.cats]];
  if (cat) items.push([path, catName(cat, lang)]);
  const body = `<div class="wrap">${crumbs(items)}<header class="page-h"><h1>${esc(lang === 'ko' ? (cat ? `${cat.emoji} ${cat.name} 순위` : '전체 순위') : title)}</h1>${lang === 'ko' ? `<p class="lead">${esc(desc)}</p>` : ''}</header>
${cat ? '' : `<nav class="cat-row">${CATS.map((c) => `<a class="cat-chip c-${c.id}" href="${pre(lang)}/rank/${c.id}">${c.emoji} ${esc(catName(c, lang))}</a>`).join('')}</nav>`}
${cat && lang === 'ko' ? adSlot('A-02', cat.id) : ''}
${sections.join('')}</div>`;
  const jsonld = [crumbLd(items), { '@context': 'https://schema.org', '@type': 'ItemList', name: title, itemListElement: live.map((r, i) => ({ '@type': 'ListItem', position: i + 1, name: rTitle(r, lang), url: `${BASE}${rankPath(r, lang)}` })) }];
  return sitePage({ path, title, desc, body, active: cat ? cat.id : 'rank', app: 'rankindex', lang, jsonld, md: lang === 'ko' && !cat ? '/rank.md' : undefined });
}

// ── 순위 한 개
export async function rankPage(env, r, lang = 'ko') {
  const s = S[lang];
  const b = await board(env, r);
  const cat = catById[r.cat];
  const path = rankPath(r, lang);
  const title = rTitle(r, lang);
  const top = b.rows.slice(0, 3).map((x) => iName(x.item, lang));
  const edl = edLabel(b, lang);
  const answer = lang === 'ko'
    ? `${edl} 기준 ${title} 1위는 ${top[0] || '-'}${top[1] ? `, 2위는 ${top[1]}` : ''}${top[2] ? `, 3위는 ${top[2]}` : ''}예요.${r.kind === 'forecast' ? ' 예측 투표라 결과는 2027년 말에 실제 유행과 비교해요.' : ''}`
    : lang === 'en' ? `As of the ${edl}, #1 is ${top[0] || '-'}${top[1] ? `, #2 ${top[1]}` : ''}${top[2] ? `, #3 ${top[2]}` : ''}.`
      : lang === 'zh' ? `截至${edl}，第1名是${top[0] || '-'}${top[1] ? `，第2名${top[1]}` : ''}${top[2] ? `，第3名${top[2]}` : ''}。`
        : `${edl}時点で1位は${top[0] || '-'}${top[1] ? `、2位は${top[1]}` : ''}${top[2] ? `、3位は${top[2]}` : ''}です。`;
  const d = await data(env);
  const related = d.rankings.filter((x) => x.status === 'live' && x.cat === r.cat && x.slug !== r.slug);
  const hist = lang === 'ko' ? await roundHistory(env, r.slug, 6) : [];
  const items = [[pre(lang) || '/', s.home], [`${pre(lang)}/rank`, lang === 'ko' ? '전체 순위' : s.cats], [`${pre(lang)}/rank/${cat.id}`, catName(cat, lang)], [path, title]];
  const faq = lang === 'ko' ? [...r.faq, { q: s.method, a: `요즘지수는 검색 관심 ${r.w[0]}, 투표 ${r.w[1]}, 사이트 반응 ${r.w[2]}의 비중으로 합친 점수예요. 투표는 순위마다 한 사람이 하루 한 표이고, 회원 표는 2표, 비회원 표는 1표로 셉니다. 광고와 랭킹몰, 제보는 계산에 들어가지 않아요.` }] : [];
  const body = `<div class="wrap rank-wrap">${crumbs(items)}
<header class="page-h rk-head">
  <a class="cat-chip c-${cat.id}" href="${pre(lang)}/rank/${cat.id}">${cat.emoji} ${esc(catName(cat, lang))}</a>
  <h1>${esc(title)}</h1>
  ${lang === 'ko' ? `<p class="lead">${esc(r.intro)}</p>` : ''}
  <p class="ed-badge">${icon('refresh')} <b>${esc(edl)}</b>${lang === 'ko' ? ` 기준 · ${s.next} ${nextEdition()}` : ''}</p>
  ${methodLine(b, r, lang)}
</header>
<div class="answer"><b>${s.answer}</b><p>${esc(answer)}</p></div>
${lang === 'ko' ? `<div class="vote-guide" id="vote-guide">${icon('vote')} <span>오늘 이 순위에 <b>한 표</b>를 줄 수 있어요. 가입 없이도 되고, 회원 표는 2표로 셉니다.</span></div>` : ''}
${rowsHtml(b, r, lang, { vote: lang === 'ko' })}
${lang === 'ko' ? `<div class="rk-tools">
  <button class="btn" type="button" data-share="${esc(title)}">${icon('share')} 순위 공유</button>
  ${r.mall ? `<a class="btn" href="/mall#${r.slug}">${icon('bag')} 랭킹몰에서 보기</a>` : ''}
  ${r.kind === 'mix' ? `<a class="btn" href="/play/predict#${r.slug}">${icon('crown')} 다음 주 1위 맞히기</a>` : ''}
  <a class="btn" href="/submit?cat=${r.cat}">${icon('send')} 빠진 것 제보</a>
</div>` : ''}
${lang === 'ko' ? adSlot('A-03', r.cat) : ''}
${await famCards(env, r.fam, lang)}
${hist.length > 1 ? `<section class="sec"><h2>최근 판 1~3위</h2><ol class="hist">${hist.map((h) => `<li><span>${esc(edLabel(h))}</span>${(h.rows || []).slice(0, 3).map((x) => `<b>${x.r}. ${esc((d.items.get(x.s) || {}).name || x.s)}</b>`).join('')}</li>`).join('')}</ol></section>` : ''}
${faqHtml(faq, lang)}
${lang === 'ko' ? artCards(relArticles([r.slug])) : ''}
${lang === 'ko' ? await tagChips(env, [...new Set(b.rows.flatMap((x) => x.item.tags))].slice(0, 14), '이 순위의 키워드') : ''}
${related.length ? `<section class="sec"><h2>${s.related}</h2><div class="chips">${related.map((x) => `<a class="chip" href="${rankPath(x, lang)}">${esc(rTitle(x, lang))}</a>`).join('')}</div></section>` : ''}
<p class="muted small cite">${lang === 'ko' ? `인용하실 때는 “요즘랭킹, ${esc(edl)} 기준”처럼 출처와 기준 시각을 함께 적어 주세요. <a href="${path}.md">마크다운</a> · <a href="/api/v1/rankings/${r.slug}">JSON</a> · <a href="/data">데이터 이용 안내</a>` : `Source: YOJEUM RANKING (${esc(edl)}). <a href="/api/v1/rankings/${r.slug}">JSON</a>`}</p>
</div>`;
  const iso = new Date(b.at).toISOString();
  const jsonld = [
    crumbLd(items),
    { '@context': 'https://schema.org', '@type': 'ItemList', name: title, description: lang === 'ko' ? r.intro : title, itemListOrder: 'https://schema.org/ItemListOrderDescending', numberOfItems: b.rows.length, dateModified: iso, itemListElement: b.rows.map((x) => ({ '@type': 'ListItem', position: x.r, name: iName(x.item, lang), url: `${BASE}${itemPath(x.item.slug, lang)}`, description: iLine(x.item, lang) })) },
    lang === 'ko' ? { '@context': 'https://schema.org', '@type': 'Dataset', name: `${title} 데이터`, description: `${r.intro} 요즘랭킹이 검색 관심·투표·사이트 반응으로 계산한 순위 데이터이며 하루 세 번 갱신됩니다.`, url: `${BASE}${path}`, dateModified: iso, isAccessibleForFree: true, license: `${BASE}/data`, creator: ORG, keywords: [cat.name, '순위', '트렌드'], distribution: [{ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${BASE}/api/v1/rankings/${r.slug}` }, { '@type': 'DataDownload', encodingFormat: 'text/markdown', contentUrl: `${BASE}${path}.md` }] } : null,
    faqLd(faq),
  ];
  const desc = lang === 'ko' ? `${answer} ${r.intro}`.slice(0, 155) : answer;
  return sitePage({ path, title: lang === 'ko' ? `${title} TOP ${Math.min(10, b.rows.length)} — ${Number(b.day.slice(5, 7))}월 ${Number(b.day.slice(8))}일 ${EDITIONS[b.edition] || ''} 기준` : `${title} — ${edl}`,
    keywords: lang === 'ko' ? [title, `${cat.name} 순위`, `요즘 ${cat.short}`, `${new Date(b.at).getUTCFullYear()} ${cat.short} 유행`, ...b.rows.slice(0, 6).map((x) => x.item.name)].join(', ') : undefined, desc, body, active: cat.id, app: 'rank', lang, jsonld, md: lang === 'ko' ? `${path}.md` : undefined, data: { rank: { slug: r.slug, cat: r.cat, kind: r.kind, title }, items: b.rows.map((x) => ({ s: x.item.slug, n: x.item.name })) } });
}

// ── 항목
export async function itemPage(env, it, lang = 'ko') {
  const s = S[lang];
  const d = await data(env);
  const ranks = d.rankings.filter((r) => r.status === 'live' && r.items.includes(it.slug));
  const pos = [];
  for (const r of ranks) {
    const b = await board(env, r);
    const row = b.rows.find((x) => x.item.slug === it.slug);
    if (row) pos.push({ r, row, b });
  }
  const cat = catById[it.cat];
  const path = itemPath(it.slug, lang);
  const name = iName(it, lang);
  const hist = lang === 'ko' && pos[0] ? (await roundHistory(env, pos[0].r.slug, 14)).reverse() : [];
  const series = hist.map((h) => ((h.rows || []).find((x) => x.s === it.slug) || {}).r || null);
  const spark = series.filter(Boolean).length > 1 ? sparkSvg(series, pos[0].b.rows.length) : '';
  const same = [...d.items.values()].filter((x) => x.status === 'live' && x.cat === it.cat && x.slug !== it.slug).slice(0, 8);
  const items = [[pre(lang) || '/', s.home], [`${pre(lang)}/rank/${cat.id}`, catName(cat, lang)], [path, name]];
  const mallN = lang === 'ko' && env.DB ? (await mallList(env)).filter((m) => m.item === it.slug).length : 0;
  const sinceQ = it.since && lang === 'ko' ? [{ q: `${it.name}은(는) 언제부터 유행했나요?`, a: `요즘랭킹 기준 ${it.since.slice(0, 4)}년 ${Number(it.since.slice(5))}월부터 화제가 됐어요.${pos[0] ? ` 지금은 ${pos[0].r.title} ${pos[0].row.r}위(${edLabel(pos[0].b)})예요.` : ''}` }] : [];
  const faq0 = lang === 'ko' ? [{ q: `${it.name}${/[가-힣]$/.test(it.name) && (it.name.charCodeAt(it.name.length - 1) - 0xac00) % 28 ? '이' : '가'} 뭐예요?`, a: [it.line, ...(it.body || []).slice(0, 1)].join(' ') }] : [];
  const faq = [...faq0, ...sinceQ];
  const posHtml = pos.length ? `<ul class="pos-list">${pos.map(({ r, row, b }) => `<li><a href="${rankPath(r, lang)}"><span class="rk-num n${row.r}">${row.r}</span><span><b>${esc(rTitle(r, lang))}</b><small>${esc(edLabel(b, lang))}${row.sc != null ? ` · ${s.score} ${row.sc.toFixed(1)}` : ''}</small></span>${stBadge(row, lang)}</a></li>`).join('')}</ul>` : '';
  const body = `<div class="wrap mid">${crumbs(items)}
<article class="item-doc">
<header class="page-h"><a class="cat-chip c-${cat.id}" href="${pre(lang)}/rank/${cat.id}">${cat.emoji} ${esc(catName(cat, lang))}</a>
<h1>${esc(name)}</h1>${lang !== 'ko' && name !== it.name ? `<p class="muted">${esc(it.name)}</p>` : ''}
<p class="lead">${esc(iLine(it, lang))}</p>
<div class="chips">${it.tags.map((t) => (lang === 'ko' ? `<a class="chip" href="${tagPath(t)}">#${esc(t)}</a>` : `<span class="chip">#${esc(t)}</span>`)).join('')}${it.since ? `<span class="chip ghost">${lang === 'ko' ? `화제 시작 ${it.since.replace('-', '년 ')}월` : it.since}</span>` : ''}</div>
${lang === 'ko' ? `<div class="item-acts"><button class="btn" type="button" data-save="${esc(it.slug)}">${icon('bookmark')} <span>저장</span></button><button class="btn" type="button" data-share="${esc(it.name)}">${icon('share')} 공유</button>${mallN ? `<a class="btn" href="/mall#item-${it.slug}">${icon('bag')} 랭킹몰에서 보기</a>` : ''}<a class="btn ghost" href="/submit?kind=fix&item=${it.slug}">${icon('pen')} 정정 요청</a></div>` : ''}
</header>
${posHtml ? `<section class="sec"><h2>${lang === 'ko' ? '지금 순위' : s.rank}</h2>${posHtml}${spark ? `<figure class="spark"><figcaption>${esc(rTitle(pos[0].r, 'ko'))} 최근 ${series.length}판 순위</figcaption>${spark}</figure>` : ''}</section>` : ''}
${lang === 'ko' ? `<section class="sec item-body"><h2>무엇이고, 왜 뜨나</h2>${it.body.map((p) => `<p>${esc(p)}</p>`).join('')}${it.src ? `<p class="muted small">참고: ${esc(it.src)}</p>` : ''}<p class="muted small">공개된 기사·자료를 바탕으로 편집부가 정리했어요. 가격·기간·판매처는 바뀔 수 있으니 공식 안내를 함께 확인해 주세요.</p></section>
<section class="sec notes" id="notes" data-notes="${esc(it.slug)}"><h2>${icon('chat')} 한줄평</h2><form class="note-form" data-note-form><input class="in" name="body" maxlength="80" placeholder="먹어 봤다면, 가 봤다면 한 줄로 남겨 주세요 (80자)" autocomplete="off"><button class="btn red sm" type="submit">남기기</button></form><ul class="note-list"><li class="muted">불러오는 중이에요…</li></ul></section>` : `<section class="sec"><p class="muted">${{ en: 'Full description is available in Korean.', zh: '完整介绍目前只有韩语版。', ja: '詳しい説明は韓国語版をご覧ください。' }[lang]} <a href="${itemPath(it.slug)}">한국어</a></p></section>`}
${faqHtml(faq, lang)}
${lang === 'ko' ? artCards(relArticles(pos.map((p) => p.r.slug), it.slug)) : ''}
${lang === 'ko' ? await tagChips(env, it.tags) : ''}
${same.length ? `<section class="sec"><h2>${lang === 'ko' ? `${cat.name} 다른 항목` : s.related}</h2><div class="chips">${same.map((x) => `<a class="chip" href="${itemPath(x.slug, lang)}">${esc(iName(x, lang))}</a>`).join('')}</div></section>` : ''}
</article></div>`;
  const jsonld = [crumbLd(items), { '@context': 'https://schema.org', '@type': 'Thing', name, alternateName: lang !== 'ko' ? it.name : undefined, description: iLine(it, lang), url: `${BASE}${path}` }, faqLd(faq)];
  return sitePage({ path, keywords: lang === 'ko' ? [it.name, `${it.name} 뜻`, `${it.name} 유행`, ...it.tags, cat.name].join(', ') : undefined, title: lang === 'ko' ? `${it.name} — ${it.line}` : name, desc: lang === 'ko' ? `${it.line}. ${(it.body[0] || '').slice(0, 110)}` : iLine(it, lang), body, active: cat.id, app: 'item', lang, jsonld, md: lang === 'ko' ? `${path}.md` : undefined, data: { item: it.slug, ranks: pos.map((p) => p.r.slug) } });
}
function sparkSvg(series, n) {
  const w = 280;
  const h = 64;
  const max = Math.max(n, 3);
  const pts = series.map((v, i) => (v ? `${(i / Math.max(1, series.length - 1)) * (w - 12) + 6},${((v - 1) / (max - 1)) * (h - 14) + 7}` : null)).filter(Boolean);
  return `<svg viewBox="0 0 ${w} ${h}" class="spark-svg" role="img" aria-label="순위 변화"><line x1="0" y1="7" x2="${w}" y2="7" class="g"/><polyline points="${pts.join(' ')}" fill="none"/>${pts.map((p) => `<circle cx="${p.split(',')[0]}" cy="${p.split(',')[1]}" r="2.6"/>`).join('')}<text x="${w - 2}" y="12" text-anchor="end">1위</text></svg>`;
}

// ── 랭킹몰
export async function mallPage(env) {
  const d = await data(env);
  const products = env.DB ? await mallList(env) : [];
  const byItem = {};
  for (const p of products) (byItem[p.item] = byItem[p.item] || []).push(p);
  const rs = d.rankings.filter((r) => r.status === 'live' && r.mall);
  const secs = [];
  for (const r of rs) {
    const b = await board(env, r);
    const rows = b.rows.filter((x) => byItem[x.item.slug]);
    if (!rows.length) continue;
    secs.push(`<section class="sec" id="${r.slug}"><div class="sec-h"><h2>${esc(r.title)}</h2><a href="${rankPath(r)}">순위 보기 →</a></div><p class="muted small">${esc(edLabel(b))} 순위 순서 그대로 보여 줘요.</p>
${rows.map((x) => `<div class="mall-item" id="item-${x.item.slug}"><h3><span class="rk-num n${x.r}">${x.r}</span> ${esc(x.item.name)}</h3><div class="mall-grid">${byItem[x.item.slug].map((p) => `<a class="mall-card" href="/go/m/${p.id}" rel="sponsored nofollow noopener" target="_blank">${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy">` : `<span class="mall-ph">${icon('bag')}</span>`}<b>${esc(p.title)}</b>${p.note ? `<small>${esc(p.note)}</small>` : ''}<em>쿠팡에서 보기 ${icon('external')}</em></a>`).join('')}</div></div>`).join('')}</section>`);
  }
  const body = `<div class="wrap">
<div class="cp-notice" role="note">${icon('bag')} ${esc(SITE.coupangNotice)}</div>
${crumbs([['/', '홈'], ['/mall', '랭킹몰']])}
<header class="page-h"><h1>랭킹몰</h1><p class="lead">순위에 오른 항목과 관련된 상품을 순위 순서대로 모았어요. 구매는 쿠팡에서 이뤄지고, 요즘랭킹은 상품을 직접 팔지 않아요.</p></header>
${adSlot('A-04')}
${secs.length ? secs.join('') : '<section class="sec empty-box"><p><b>상품을 준비하고 있어요.</b></p><p class="muted">순위 항목과 맞는 상품을 고르는 중이에요. 그동안 순위를 먼저 둘러보세요.</p><a class="btn red" href="/rank">전체 순위 보기</a></section>'}
<section class="sec narrowish"><h2>랭킹몰 약속</h2><ul class="tips"><li>랭킹몰 상품은 순위 계산에 들어가지 않고, 순위표 안에는 상품 링크를 넣지 않아요.</li><li>상품 정렬은 순위 순서 그대로이고, 돈을 받고 순서를 바꾸지 않아요.</li><li>가격과 재고는 쿠팡에서 바뀔 수 있어 여기에는 적지 않아요.</li><li>이 페이지의 링크로 구매하면 요즘랭킹이 쿠팡 파트너스 수수료를 받을 수 있어요. 구매하시는 가격은 같아요.</li></ul></section>
</div>`;
  return sitePage({ path: '/mall', title: '랭킹몰 — 순위에 오른 그 상품', desc: '요즘랭킹 순위에 오른 항목과 관련된 상품을 순위 순서대로 모았어요. 쿠팡 파트너스 링크가 포함돼요.', body, active: 'mall', app: 'mall' });
}

// ── 외국어 소개·가이드(서버 렌더링, 짧게)
const FA = {
  en: { about: ['About YOJEUM RANKING', 'YOJEUM RANKING (요즘랭킹, “rankings of these days”) ranks what is trending in Korea right now — memes, culture, food, desserts, cafés and pop-ups. Rankings combine search interest, visitor votes and on-site reactions into the Yojeum Index (0–100) and are recalculated three times a day at 07:00, 18:00 and 23:00 Korea time. There are no ads, sponsorships or affiliate links inside ranking tables. It is run by BLANK Inc. in Seoul.'], guide: ['A quick guide to Korean trends', 'Korean trends move fast: in 2026 a new dessert craze appeared almost every month, from the Dubai chewy cookie in winter to the meringue roll in November. Here is how to read Korean trend culture.', [['Dessert crazes', 'Lines before opening (“open run”) are common for new desserts. Most crazes peak for 2–4 weeks, then settle.'], ['Convenience stores', 'CU, GS25 and 7-Eleven release new snacks every week, often collaborations with popular brands or characters.'], ['Memes', 'Most memes start on short-form video, X or web variety shows, then spread to brand accounts.'], ['Pop-ups', 'Seongsu-dong in Seoul is the center of pop-up stores. Many require Naver reservations.']]] },
  zh: { about: ['关于 YOJEUM RANKING', 'YOJEUM RANKING（요즘랭킹，意为“最近的榜单”）为韩国当下流行的梗、文化、美食、甜点、咖啡馆和快闪店排名。排名综合搜索热度、访客投票和站内反应，计算为0–100的流行指数，每天韩国时间07:00、18:00、23:00更新三次。榜单内不放广告、赞助或推广链接。运营方为首尔的 BLANK Inc.（주식회사 블랭크）。'], guide: ['韩国潮流快速指南', '韩国潮流变化很快：2026年几乎每个月都有新的甜点爆红，从冬天的迪拜软糯曲奇到11月的蛋白霜卷。', [['甜点热潮', '新甜点常见开门前排队（open run），热度多持续2–4周。'], ['便利店', 'CU、GS25、7-Eleven每周推出新品，常与人气品牌或角色联名。'], ['梗', '多数梗从短视频、X或网综开始，再扩散到品牌账号。'], ['快闪店', '首尔圣水洞是快闪店中心，很多需要在 Naver 预约。']]] },
  ja: { about: ['YOJEUM RANKINGについて', 'YOJEUM RANKING（요즘랭킹＝「最近のランキング」）は、韓国でいま流行っているミーム・カルチャー・グルメ・スイーツ・カフェ・ポップアップを順位づけするサイトです。検索関心・訪問者の投票・サイト内の反応を合わせたヨジュム指数（0〜100）で、韓国時間7時・18時・23時の1日3回更新します。ランキング表の中に広告・協賛・アフィリエイトリンクは入れません。運営はソウルの株式会社BLANK（주식회사 블랭크）です。'], guide: ['韓国トレンドかんたんガイド', '韓国のトレンドは移り変わりが早く、2026年は冬のドバイもちもちクッキーから11月のメレンゲロールまで、ほぼ毎月新しいスイーツが話題になりました。', [['スイーツブーム', '新作スイーツは開店前から行列（オープンラン）ができることも。ブームはだいたい2〜4週間です。'], ['コンビニ', 'CU・GS25・セブンイレブンは毎週のように新商品を出し、人気ブランドやキャラクターとのコラボも多いです。'], ['ミーム', 'ショート動画やX、Webバラエティから始まり、企業アカウントへ広がるのが定番です。'], ['ポップアップ', 'ソウル・聖水洞がポップアップの中心地。Naver予約が必要な所も多いです。']]] },
};
export function foreignDoc(lang, kind) {
  const f = FA[lang];
  if (kind === 'about') {
    const [h, p] = f.about;
    return sitePage({ path: `/${lang}/about`, title: h, desc: p.slice(0, 150), lang, active: '', body: `<div class="wrap mid"><header class="page-h"><h1>${esc(h)}</h1></header><p class="lead">${esc(p)}</p><p><a class="btn red" href="/${lang}/rank">${esc(FH[lang].title.split('—')[0])} →</a></p><p class="muted small">${esc(SITE.operator.company)} · ${esc(SITE.email)}</p></div>` });
  }
  const [h, p, secs] = f.guide;
  return sitePage({ path: `/${lang}/k-trend`, title: h, desc: p.slice(0, 150), lang, active: 'guide', jsonld: [{ '@context': 'https://schema.org', '@type': 'Article', headline: h, inLanguage: LANGS[lang].html, publisher: ORG }], body: `<div class="wrap mid"><header class="page-h"><h1>${esc(h)}</h1><p class="lead">${esc(p)}</p></header>${secs.map(([a, b]) => `<section class="sec"><h2>${esc(a)}</h2><p>${esc(b)}</p></section>`).join('')}<nav class="cat-row">${CATS.map((c) => `<a class="cat-chip c-${c.id}" href="/${lang}/rank/${c.id}">${c.emoji} ${esc(catName(c, lang))}</a>`).join('')}</nav></div>` });
}

// ── 마크다운(AI·에이전트용)
export async function rankMd(env, r) {
  const b = await board(env, r);
  const base = BASE || '';
  const m = b.meta || {};
  return `# ${r.title}

> ${r.intro}

- 기준: ${edLabel(b)} (하루 3회 갱신: 07:00 · 18:00 · 23:00 KST)
- 요즘지수: 검색 관심 ${r.w[0]} · 투표 ${r.w[1]} · 사이트 반응 ${r.w[2]}${m.search === 'editor' ? ' (검색 관심은 공개 자료로 매긴 편집부 기준값)' : ''}${m.used && !m.used.v && r.w[1] ? ` (투표는 ${m.voteMin}표가 모이면 반영, 현재 ${m.votes || 0}표)` : ''}
- 주소: ${base}${rankPath(r)}

| 순위 | 항목 | 요즘지수 | 변동 | 한 줄 설명 |
|---:|---|---:|---|---|
${b.rows.map((x) => `| ${x.r} | [${md(x.item.name)}](${base}${itemPath(x.item.slug)}) | ${x.sc == null ? '-' : x.sc.toFixed(1)} | ${({ new: '신규', hot: `급상승 ${x.d}`, up: `상승 ${x.d}`, down: `하락 ${-x.d}`, same: '유지' })[x.st] || '-'} | ${md(x.item.line)} |`).join('\n')}

## 항목 설명
${b.rows.map((x) => `### ${x.r}. ${x.item.name}\n${x.item.body.join('\n\n')}\n`).join('\n')}
${r.faq.length ? `## 자주 묻는 질문\n${r.faq.map((f) => `- **${f.q}** ${f.a}`).join('\n')}\n` : ''}
---
${ATTRIBUTION} 기준 시각: ${new Date(b.at).toISOString()}
`;
}
export async function itemMd(env, it) {
  const d = await data(env);
  const ranks = d.rankings.filter((r) => r.status === 'live' && r.items.includes(it.slug));
  const lines = [];
  for (const r of ranks) {
    const b = await board(env, r);
    const x = b.rows.find((y) => y.item.slug === it.slug);
    if (x) lines.push(`- [${r.title}](${BASE}${rankPath(r)}): ${x.r}위 (${edLabel(b)}${x.sc != null ? `, 요즘지수 ${x.sc.toFixed(1)}` : ''})`);
  }
  return `# ${it.name}

> ${it.line}

- 분야: ${catById[it.cat].name}${it.since ? ` · 화제 시작: ${it.since}` : ''}
- 태그: ${it.tags.join(', ')}
- 주소: ${BASE}${itemPath(it.slug)}

## 지금 순위
${lines.join('\n') || '- 순위 없음'}

## 설명
${it.body.join('\n\n')}

---
${ATTRIBUTION}
`;
}
export async function homeMd(env) {
  const live = await liveRankings(env);
  const out = [];
  for (const r of live) {
    const b = await board(env, r);
    out.push(`## [${r.title}](${BASE}${rankPath(r)})\n${edLabel(b)} 기준\n${b.rows.slice(0, 5).map((x) => `${x.r}. ${x.item.name} — ${x.item.line}`).join('\n')}\n`);
  }
  return `# 요즘랭킹 — 오늘의 순위

> ${SITE.description}

순위는 하루 세 번(07:00·18:00·23:00 KST) 다시 계산합니다. 요즘지수 = 검색 관심 40 + 투표 40 + 사이트 반응 20(순위마다 비중이 다를 수 있음). 순위표에는 광고·협찬·제휴 링크가 없습니다.

${out.join('\n')}
---
${ATTRIBUTION}
공개 API: ${BASE}/api/v1/rankings · 개발자 안내: ${BASE}/developers
`;
}

// ── 공개 API(v1)
export async function apiRankings(env) {
  const live = await liveRankings(env);
  const out = [];
  for (const r of live) {
    const b = await board(env, r);
    out.push({ slug: r.slug, title: r.title, title_i18n: r.i18n, category: r.cat, kind: r.kind, url: `${BASE}${rankPath(r)}`, edition: b.edition, edition_label: edLabel(b), updated_at: new Date(b.at).toISOString(), top3: b.rows.slice(0, 3).map((x) => ({ rank: x.r, slug: x.item.slug, name: x.item.name })) });
  }
  return { source: 'YOJEUM RANKING (요즘랭킹)', license: `${BASE}/data`, attribution: ATTRIBUTION, update_schedule: '07:00, 18:00, 23:00 KST', categories: CATS.map((c) => ({ id: c.id, name: c.name, en: c.en })), rankings: out };
}
export async function apiRanking(env, r) {
  const b = await board(env, r);
  return {
    source: 'YOJEUM RANKING (요즘랭킹)', attribution: ATTRIBUTION, license: `${BASE}/data`,
    slug: r.slug, title: r.title, title_i18n: r.i18n, category: r.cat, kind: r.kind, intro: r.intro, url: `${BASE}${rankPath(r)}`,
    edition: b.edition, edition_label: edLabel(b), updated_at: new Date(b.at).toISOString(),
    method: { formula: 'yojeum_index = (w_search*search + w_vote*votes + w_react*reactions) / sum(used weights)', weights: { search: r.w[0], votes: r.w[1], reactions: r.w[2] }, used: b.meta ? b.meta.used : null, search_source: b.meta ? b.meta.search : 'editor', votes_this_week: b.meta ? b.meta.votes : 0, vote_threshold: b.meta ? b.meta.voteMin : null, ads_in_ranking: false },
    items: b.rows.map((x) => ({ rank: x.r, slug: x.item.slug, name: x.item.name, name_i18n: x.item.i18n, line: x.item.line, tags: x.item.tags, since: x.item.since, score: x.sc, change: x.st || null, change_by: x.d, weeks: x.wk, url: `${BASE}${itemPath(x.item.slug)}` })),
  };
}
export async function apiItem(env, it) {
  const d = await data(env);
  const ranks = d.rankings.filter((r) => r.status === 'live' && r.items.includes(it.slug));
  const pos = [];
  for (const r of ranks) {
    const b = await board(env, r);
    const x = b.rows.find((y) => y.item.slug === it.slug);
    if (x) pos.push({ ranking: r.slug, title: r.title, rank: x.r, score: x.sc, edition_label: edLabel(b) });
  }
  return { source: 'YOJEUM RANKING (요즘랭킹)', attribution: ATTRIBUTION, slug: it.slug, name: it.name, name_i18n: it.i18n, category: it.cat, line: it.line, description: it.body, tags: it.tags, since: it.since, url: `${BASE}${itemPath(it.slug)}`, rankings: pos };
}
export function openapi() {
  return {
    openapi: '3.1.0',
    info: { title: 'YOJEUM RANKING public API (요즘랭킹 공개 API)', version: '1.0.0', description: '한국의 요즘 유행(밈·문화·먹거리·디저트·카페·핫플) 순위를 읽고, 새 유행·신상을 제보하는 API입니다. 읽기는 키 없이 쓸 수 있고, 출처(요즘랭킹)와 기준 시각을 밝혀 인용해 주세요. 제보는 무료이며 순위를 보장하지 않습니다.', contact: { email: SITE.email } },
    servers: [{ url: BASE || '/' }],
    paths: {
      '/api/v1/rankings': { get: { summary: '모든 순위와 각 1~3위', operationId: 'listRankings', responses: { 200: { description: 'OK' } } } },
      '/api/v1/rankings/{slug}': { get: { summary: '순위 한 개의 전체 항목과 요즘지수', operationId: 'getRanking', parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'OK' }, 404: { description: 'Not found' } } } },
      '/api/v1/items/{slug}': { get: { summary: '항목 설명과 현재 순위', operationId: 'getItem', parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'OK' } } } },
      '/api/v1/submissions': {
        post: {
          summary: '새 유행·신상 제보(사람 또는 AI 비서). 이메일 확인 뒤 검토가 시작됩니다.',
          operationId: 'createSubmission',
          requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['kind', 'title', 'body', 'email', 'agree'], properties: { kind: { type: 'string', enum: ['trend', 'new', 'fix'], description: 'trend=유행 제보, new=신상 제보, fix=정정' }, title: { type: 'string', maxLength: 80 }, body: { type: 'string', minLength: 10, maxLength: 1500, description: '무엇인지, 왜 뜨는지, 언제부터, 어디서' }, category: { type: 'string', enum: CATS.map((c) => c.id) }, url: { type: 'string', format: 'uri' }, email: { type: 'string', format: 'email', description: '결과 안내를 받을 사람의 이메일(확인 메일이 갑니다)' }, is_owner: { type: 'boolean', description: '제품을 만든 사람·회사가 직접 홍보하는 경우 true' }, agent: { type: 'string', description: '제보를 대신 보내는 AI 비서 이름' }, agree: { type: 'boolean', description: '이메일 수집·이용(결과 안내, 1년 보관) 동의. 사람의 동의를 받은 뒤 true' } } } } } },
          responses: { 200: { description: '접수번호(code)와 상태' }, 400: { description: '입력 오류' }, 429: { description: '하루 한도 초과' } },
        },
      },
    },
  };
}

// ── llms.txt (지금 순위가 들어간 안내)
export async function llmsTxt(env, full = false) {
  const live = await liveRankings(env);
  const d = await data(env);
  const parts = [];
  for (const r of live) {
    const b = await board(env, r);
    parts.push(full ? await rankMd(env, r) : `- [${r.title}](${BASE}${rankPath(r)}) — ${edLabel(b)} 1위 ${b.rows[0] ? b.rows[0].item.name : '-'} · [마크다운](${BASE}${rankPath(r)}.md) · [JSON](${BASE}/api/v1/rankings/${r.slug})`);
  }
  if (full) return `# 요즘랭킹 — 전체 순위 본문\n\n${parts.join('\n\n')}`;
  return `# 요즘랭킹 (YOJEUM RANKING)

> ${SITE.description}

요즘랭킹은 ${SITE.operator.company}가 운영하는 한국어 트렌드 랭킹 플랫폼입니다. 트렌드·밈, 문화·콘텐츠, 먹거리, 디저트, 카페, 핫플·팝업 ${CATS.length}개 분야의 순위를 하루 세 번(07:00·18:00·23:00 KST) 다시 계산합니다. 요즘지수 = 검색 관심 40 + 투표 40 + 사이트 반응 20(순위마다 비중이 다를 수 있음). 순위표에는 광고·협찬·제휴 링크가 없고, 운영사가 직접 운영하는 매장은 순위에서 뺍니다. 항목 ${d.items.size}개, 순위 ${live.length}개.

## 지금 순위
${parts.join('\n')}

## 읽을거리(정리 글)
${ARTICLES.map((a) => `- [${a.title}](${BASE}/read/${a.slug}): ${a.desc}`).join('\n')}

## 한눈에 랭킹(순위·목록 카드)
매일 10:00·17:00 KST에 새 순위·목록을 올립니다. 최근 ${RECENT_LISTS.length}편:
${RECENT_LISTS.map((l) => `- [${l.name}](${BASE}/lists/${l.slug}) ([마크다운](${BASE}/lists/${l.slug}.md)): ${l.hook} ${l.sub}`).join('\n')}

- [유행어 사전](${BASE}/words) · [오늘의 요즘(분야별 1위)](${BASE}/today) · [2026 유행 연대기](${BASE}/timeline)

## 데이터와 API
- [공개 API 목록](${BASE}/api/v1/rankings): 키 없이 읽기, JSON
- [OpenAPI 명세](${BASE}/openapi.json)
- [개발자·AI 안내](${BASE}/developers): 읽기 API, 제보 API(POST /api/v1/submissions), 인용 방법
- [데이터 이용 안내](${BASE}/data): 출처와 기준 시각을 밝히면 인용 가능
- [순위 기준](${BASE}/method)
- 모든 순위·항목 페이지는 주소 끝에 .md 를 붙이면 마크다운으로 받을 수 있습니다.

## 그 밖
- [제보센터](${BASE}/submit): 유행·신상·본인 제품 제보(무료, 순위 보장 없음)
- [소개](${BASE}/about), [광고·제휴 안내](${BASE}/ads)
- 외국어: [English](${BASE}/en/), [中文](${BASE}/zh/), [日本語](${BASE}/ja/)

전체 본문: ${BASE}/llms-full.txt
`;
}

// ── 피드(RSS): 순위마다 최신 판
export async function feedXml(env) {
  const live = await liveRankings(env);
  const xe = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const items = [];
  for (const r of live) {
    const b = await board(env, r);
    const link = `${BASE}${rankPath(r)}`;
    items.push(`<item><title>${xe(`${r.title} — ${edLabel(b)}`)}</title><link>${link}</link><guid isPermaLink="false">${r.slug}-${b.day}-${b.edition}</guid><description>${xe(`${b.rows.slice(0, 5).map((x) => `${x.r}위 ${x.item.name}`).join(', ')}. ${r.intro}`)}</description><pubDate>${new Date(b.at).toUTCString()}</pubDate></item>`);
  }
  for (const l of RECENT_LISTS.slice(0, 30)) items.push(`<item><title>${xe(l.name)}</title><link>${BASE}/lists/${l.slug}</link><guid isPermaLink="true">${BASE}/lists/${l.slug}</guid><description>${xe(`${l.hook} ${l.top.join(', ')}. ${l.sub}`)}</description><pubDate>${new Date(l.at).toUTCString()}</pubDate></item>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>요즘랭킹 — 순위 갱신</title><link>${BASE}/</link><description>${xe(SITE.description)}</description><language>ko</language>
${items.join('\n')}
</channel></rss>`;
}

// ── 사이트맵: 정적 페이지 + 순위·항목(언어 짝 포함)
export async function sitemapXml(env, staticPages, built) {
  const d = await data(env);
  const live = d.rankings.filter((r) => r.status === 'live');
  const urls = new Map();
  const add = (p, lastmod, pr) => urls.set(p, { lastmod, pr });
  for (const p of staticPages) add(p, LIST_DATES[p] || built);
  const today = kstDay();
  add('/', today, '1.0');
  add('/rank', today, '0.9');
  add('/mall', today, '0.5');
  for (const c of CATS) add(`/rank/${c.id}`, today, '0.8');
  for (const r of live) add(rankPath(r), today, '0.9');
  add('/today', today, '0.9');
  for (const t of (await tagIndex(env)).keys()) add(tagPath(t), today, '0.6');
  const inRank = new Set(live.flatMap((r) => r.items));
  for (const it of d.items.values()) if (it.status === 'live' && inRank.has(it.slug)) add(itemPath(it.slug), new Date(it.updated || Date.now()).toISOString().slice(0, 10), '0.6');
  for (const l of FOREIGN) {
    add(`/${l}/`, today, '0.7');
    add(`/${l}/rank`, today, '0.6');
    add(`/${l}/about`, built);
    add(`/${l}/k-trend`, built);
    for (const c of CATS) add(`/${l}/rank/${c.id}`, today);
    for (const r of live) add(rankPath(r, l), today);
    for (const it of d.items.values()) if (it.status === 'live' && inRank.has(it.slug) && it.i18n[l]) add(itemPath(it.slug, l), built);
  }
  const tag = (p, { lastmod, pr }) => {
    const a = altOf(p);
    const hl = a ? Object.entries(a).map(([l, h]) => `<xhtml:link rel="alternate" hreflang="${LANGS[l].html}" href="${BASE}${h}"/>`).join('') + `<xhtml:link rel="alternate" hreflang="x-default" href="${BASE}${a.ko || a.en}"/>` : '';
    return `<url><loc>${BASE}${p}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}${pr ? `<priority>${pr}</priority>` : ''}${hl}</url>`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${[...urls.entries()].map(([p, v]) => tag(p, v)).join('\n')}\n</urlset>`;
}
