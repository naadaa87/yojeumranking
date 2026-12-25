// 요즘랭킹 정적 페이지(빌드 때 public 에 HTML로 씀). 홈·순위·항목·랭킹몰은 Worker가 서버에서 그린다.
import { esc, icon, sitePage, BASE } from './layout.mjs';
import { SITE } from '../../site.config.mjs';
import { CATS, RANKINGS, ITEMS } from '../../content/rankings.mjs';
import { FAMILY } from '../../content/family.mjs';
import { BADGES } from '../../content/levels.mjs';
import { ARTICLES, WORDS } from '../../content/articles.mjs';
import { memberPages, memberIndexable } from './pages-member.mjs';
import { listPages, listIndexable } from './pages-lists.mjs';
import { crumbs, crumbLd, faqLd, faqHtml, answer } from './parts.mjs';

const O = SITE.operator;
const doc = (path, title, desc, inner, { active = '', app = '', jsonld = [], noindex = false, crumb = true } = {}) => {
  const items = [['/', '홈'], [path, title.split(' — ')[0]]];
  return { path, html: sitePage({ path, title, desc, active, app, noindex, jsonld: [crumb ? crumbLd(items) : null, ...jsonld], body: `<div class="wrap mid">${crumb ? crumbs(items) : ''}<article class="doc">${inner}</article></div>` }) };
};

// ── 놀이
const PLAYS = [
  ['predict', 'crown', '다음 주 1위 맞히기', '월요일 아침판 1위를 미리 골라요. 맞히면 선구안 +50점.'],
  ['worldcup', 'score', '유행 월드컵', '순위 항목 8강·16강, 둘 중 하나만 끝까지 골라요.'],
  ['test', 'sliders', '유행 민감도 테스트', '열 문항으로 알아보는 나의 유행 유형 네 가지.'],
  ['myrank', 'order', '내 순위 만들기', '실제 순위를 내 마음대로 줄 세우고 친구에게 공유해요.'],
  ['quiz', 'chat', '유행어 퀴즈', '딸깍, 럭키맥싱, 저장인류… 뜻 알고 쓰나요?'],
  ['bingo', 'grid', '12월 유행 빙고', '이번 달 해 본 것만 칸을 채워 줄을 만들어요.'],
  ['poll', 'vote', '오늘의 양자택일', '매일 바뀌는 둘 중 하나. 가입 없이도 골라요.'],
  ['pick', 'dice', '오늘 뭐 먹지·어디 가지', '순위가 높을수록 잘 나오는 오늘의 추천 뽑기.'],
];
function playPages() {
  const hub = { path: '/play', html: sitePage({ path: '/play', title: '놀이터 — 순위로 노는 여덟 가지', desc: '다음 주 1위 맞히기, 유행 월드컵, 유행 민감도 테스트, 내 순위 만들기, 유행어 퀴즈, 유행 빙고, 양자택일, 오늘 뭐 먹지.', active: 'play', app: 'play', jsonld: [crumbLd([['/', '홈'], ['/play', '놀이터']])], body: `<div class="wrap">${crumbs([['/', '홈'], ['/play', '놀이터']])}<header class="page-h"><h1>놀이터</h1><p class="lead">순위를 보기만 하면 심심하니까. 맞히고, 고르고, 줄 세우면서 놀아요. 로그인하면 점수와 뱃지가 쌓여요.</p></header><div class="play-row big">${PLAYS.map(([id, ic, t, d]) => `<a class="play-card" href="/play/${id}">${icon(ic)}<b>${t}</b><span>${d}</span></a>`).join('')}</div></div>` }) };
  const one = PLAYS.map(([id, , t, d]) => ({
    path: `/play/${id}`,
    html: sitePage({ path: `/play/${id}`, title: `${t} — 요즘랭킹 놀이터`, desc: d, active: 'play', app: `play-${id}`, jsonld: [crumbLd([['/', '홈'], ['/play', '놀이터'], [`/play/${id}`, t]])], body: `<div class="wrap narrow">${crumbs([['/', '홈'], ['/play', '놀이터'], [`/play/${id}`, t]])}<header class="page-h"><h1>${esc(t)}</h1><p class="muted">${esc(d)}</p></header><div class="play-box" id="play"><p class="muted">불러오는 중이에요…</p></div><p class="more-plays">${PLAYS.filter((p) => p[0] !== id).slice(0, 4).map((p) => `<a href="/play/${p[0]}">${esc(p[2])}</a>`).join(' · ')}</p></div>` }),
  }));
  return [hub, ...one];
}

// ── 제보센터
function submitPages() {
  const faq = [
    { q: '제보하면 순위에 바로 오르나요?', a: '아니요. 운영자가 확인한 뒤 순위 후보로 올리고, 실제 순위는 검색 관심과 투표로 정해져요. 제보는 무료이고 순위를 보장하지 않아요.' },
    { q: '내가 만든 제품도 제보할 수 있나요?', a: '네. ‘내가 만든·판매하는 제품’에 표시해 주시면 공개 제보함에 ‘본인 홍보’로 표시돼요. 표시하지 않고 올린 사실이 확인되면 제보가 내려갈 수 있어요.' },
    { q: 'AI 비서가 대신 제보해도 되나요?', a: '네. AI 비서는 공개 API(POST /api/v1/submissions)로 제보할 수 있어요. 결과를 받을 사람의 이메일과 동의가 필요하고, 확인 메일의 링크를 눌러야 검토가 시작돼요. 자세한 방법은 개발자·AI 안내에 있어요.' },
    { q: '광고하고 싶어요.', a: '‘광고·협찬 문의’를 골라 보내 주세요. 광고는 정해진 자리에 ‘광고’로 표시해서만 보여 드리고 순위에는 영향을 주지 않아요.' },
  ];
  const sub = { path: '/submit', html: sitePage({ path: '/submit', title: '제보센터 — 요즘 뜨는 것·신상·내 제품 알리기', desc: '요즘 뜨는 밈·디저트·카페·팝업, 새로 나온 제품, 직접 만든 제품을 요즘랭킹에 알려 주세요. 사람도 AI 비서도 제보할 수 있어요.', active: 'submit', app: 'submit', jsonld: [crumbLd([['/', '홈'], ['/submit', '제보센터']]), faqLd(faq)], body: `<div class="wrap narrow">${crumbs([['/', '홈'], ['/submit', '제보센터']])}<header class="page-h"><h1>제보센터</h1><p class="lead">먼저 알았다면 알려 주세요. 사람도, AI 비서도 제보할 수 있어요.</p></header>
<ol class="steps"><li><b>접수</b><span>양식이나 API로 보내기</span></li><li><b>이메일 확인</b><span>확인 메일의 링크 누르기</span></li><li><b>신상 제보함 공개</b><span>유행·신상 제보만</span></li><li><b>검토</b><span>사실 확인</span></li><li><b>후보 채택</b><span>선구안 +100점</span></li><li><b>결과 안내</b><span>메일·접수번호 조회</span></li></ol>
<div id="submit-form" class="panel"><p class="muted">불러오는 중이에요…</p></div>
<section class="sec panel" id="check"><h2>접수번호로 진행 상황 보기</h2><form id="check-form" class="row-form"><input class="in" name="code" placeholder="YZ1217-ABCD" required><input class="in" name="email" type="email" placeholder="접수할 때 적은 이메일"><button class="btn">조회</button></form><div id="check-out"></div></section>
<section class="sec"><h2>${icon('code')} AI 비서·개발자라면</h2><p>공개 API로 제보할 수 있어요. <code>POST ${BASE}/api/v1/submissions</code> · <a href="/developers#submit">사용법</a> · <a href="/openapi.json">OpenAPI</a></p></section>
${faqHtml(faq)}</div>` }) };
  const board = { path: '/submit/board', html: sitePage({ path: '/submit/board', title: '신상 제보함 — 사람과 AI가 알려 준 요즘 것들', desc: '이메일 확인을 마친 유행·신상 제보를 모아 보여 줘요. 본인 홍보와 광고는 따로 표시해요.', active: 'submit', app: 'subboard', jsonld: [crumbLd([['/', '홈'], ['/submit', '제보센터'], ['/submit/board', '신상 제보함']])], body: `<div class="wrap mid">${crumbs([['/', '홈'], ['/submit', '제보센터'], ['/submit/board', '신상 제보함']])}<header class="page-h"><h1>신상 제보함</h1><p class="lead">이메일 확인을 마친 유행·신상 제보예요. 운영자가 검토해 순위 후보로 올려요. ‘본인 홍보’는 만든 사람이 직접 알린 것, ‘광고’는 비용을 받고 위에 고정한 것이에요.</p><a class="btn red" href="/submit">${icon('send')} 제보하기</a></header><div class="ad-slot" data-ad="A-05" hidden></div><div id="sub-board"><p class="muted">불러오는 중이에요…</p></div></div>` }) };
  const verify = { path: '/submit/verify', html: sitePage({ path: '/submit/verify', title: '이메일 확인', desc: '제보 이메일 확인', active: 'submit', app: 'verify', noindex: true, body: `<div class="wrap narrow"><div class="done-box" id="verify"><p class="muted">확인하는 중이에요…</p></div></div>` }) };
  return [sub, board, verify];
}

// ── 유행 연대기(2026)
function timelinePage() {
  const pick = ITEMS.filter((i) => i.since >= '2025-12' && i.since <= '2026-12' && ['trend', 'dessert', 'food', 'cafe'].includes(i.c) && i.b > 0);
  const months = [...new Set(pick.map((i) => i.since))].sort();
  const label = (m) => `${m.slice(0, 4)}년 ${Number(m.slice(5))}월`;
  const catName = Object.fromEntries(CATS.map((c) => [c.id, c.short]));
  const faq = [{ q: '2026년 디저트 유행은 어떻게 바뀌었나요?', a: '보도에 따르면 1~2월 두쫀쿠, 3월 버터떡·호박인절미, 4월 우베, 5~6월 양즈깐루, 8~9월 피자설기, 9~10월 과일 찹쌀떡, 11월 머랭롤 순으로 바뀌었어요. 화제 기간은 2~4주로 점점 짧아졌어요.' }, { q: '2026년 가장 많이 쓰인 밈은?', a: '퀘타아이 분석을 인용한 캐릿에 따르면 1월 1일~10월 20일 SNS 언급량 1위는 ‘딸깍’(33만 건 이상)이에요.' }];
  const body = `<header class="page-h"><h1>2026 유행 연대기</h1><p class="lead">한 해 동안 무엇이 언제 떴는지 달마다 정리했어요. 순위 항목의 ‘화제 시작’ 시점 기준이에요.</p></header>${answer(faq[0].a)}
<ol class="tl">${months.map((m) => `<li><h2>${label(m)}</h2><ul>${pick.filter((i) => i.since === m).map((i) => `<li><span class="cat-chip c-${i.c}">${catName[i.c]}</span><a href="/item/${i.s}"><b>${esc(i.n)}</b></a><small>${esc(i.l)}</small></li>`).join('')}</ul></li>`).join('')}</ol>${faqHtml(faq)}`;
  return doc('/timeline', '2026 유행 연대기 — 두쫀쿠부터 머랭롤까지', '2026년 디저트·밈·편의점·카페 유행을 달마다 정리했어요. 두쫀쿠, 버터떡, 우베, 양즈깐루, 피자설기, 과일 찹쌀떡, 머랭롤까지.', body, { app: 'timeline', jsonld: [faqLd(faq), { '@context': 'https://schema.org', '@type': 'Article', headline: '2026 유행 연대기', datePublished: '2026-12-17', author: { '@type': 'Organization', name: '요즘랭킹 편집부' } }] });
}

// ── 읽을거리(정리 글)와 유행어 사전
const itemBy = Object.fromEntries(ITEMS.map((i) => [i.s, i]));
const rankBy = Object.fromEntries(RANKINGS.map((r) => [r.slug, r]));
const catBy = Object.fromEntries(CATS.map((c) => [c.id, c]));
const dateKo = (d) => `${d.slice(0, 4)}년 ${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;
function readPages() {
  const list = [['/', '홈'], ['/read', '읽을거리']];
  const index = { path: '/read', html: sitePage({ path: '/read', title: '읽을거리 — 요즘 유행 정리 글', desc: '2026 디저트 유행, 머랭롤 뜻, 12월 성수 팝업, 서울 크리스마스 명소, 12월 전시, 편의점 신상, 겨울 카페 메뉴, 2026 유행어, 2027 트렌드까지 순위와 함께 읽는 정리 글.', active: '', app: 'read', jsonld: [crumbLd(list), { '@context': 'https://schema.org', '@type': 'CollectionPage', name: '요즘랭킹 읽을거리', url: `${BASE}/read`, hasPart: ARTICLES.map((a) => ({ '@type': 'Article', headline: a.title, url: `${BASE}/read/${a.slug}` })) }],
    body: `<div class="wrap">${crumbs(list)}<header class="page-h"><h1>읽을거리</h1><p class="lead">순위만으로는 아쉬울 때. 요즘 뜨는 것들이 무엇이고 왜 떴는지, 편집부가 공개 자료를 바탕으로 정리했어요.</p></header>
<div class="art-grid">${ARTICLES.map((a) => `<a class="art-card" href="/read/${a.slug}"><span class="cat-chip c-${a.cat}">${catBy[a.cat].emoji} ${esc(catBy[a.cat].short)}</span><b>${esc(a.title)}</b><span>${esc(a.desc)}</span><small>${dateKo(a.date)}</small></a>`).join('')}</div></div>` }) };
  const one = ARTICLES.map((a) => {
    const path = `/read/${a.slug}`;
    const items = [...list, [path, a.title.split(' — ')[0]]];
    const card = (s) => {
      const it = itemBy[s];
      return it ? `<a class="it-card" href="/item/${it.s}"><b>${esc(it.n)}</b><span>${esc(it.l)}</span></a>` : '';
    };
    const toc = a.sections.map((x, i) => `<li><a href="#s${i + 1}">${esc(x.h)}</a></li>`).join('');
    const others = ARTICLES.filter((x) => x.slug !== a.slug && (x.cat === a.cat || x.ranks.some((r) => a.ranks.includes(r)))).concat(ARTICLES.filter((x) => x.slug !== a.slug)).filter((x, i, arr) => arr.indexOf(x) === i).slice(0, 4);
    const body = `<div class="wrap mid">${crumbs(items)}<article class="doc read-doc">
<header class="page-h"><span class="cat-chip c-${a.cat}">${catBy[a.cat].emoji} ${esc(catBy[a.cat].name)}</span><h1>${esc(a.title)}</h1><p class="byline">요즘랭킹 편집부 · <time datetime="${a.date}">${dateKo(a.date)}</time></p><p class="lead">${esc(a.lead)}</p></header>
${answer(a.sections[0].p[0])}
<nav class="toc" aria-label="목차"><b>목차</b><ol>${toc}</ol></nav>
${a.sections.map((x, i) => `<section id="s${i + 1}"><h2>${esc(x.h)}</h2>${x.p.map((t) => `<p>${esc(t)}</p>`).join('')}${x.items ? `<div class="it-row">${x.items.map(card).join('')}</div>` : ''}</section>`).join('')}
<section class="sec"><h2>${icon('score')} 함께 보는 순위</h2><div class="chips">${a.ranks.filter((r) => rankBy[r]).map((r) => `<a class="chip" href="/rank/${rankBy[r].cat}/${r}">${esc(rankBy[r].title)}</a>`).join('')}</div></section>
${faqHtml(a.faq)}
<p class="muted small">이 글은 공개된 기사·자료를 바탕으로 요즘랭킹 편집부가 정리했어요. 가격·기간·판매처는 바뀔 수 있으니 공식 안내를 함께 확인해 주세요. 틀린 내용은 <a href="/submit?kind=fix">정정 요청</a>으로 알려 주세요.</p>
<section class="sec"><h2>다른 읽을거리</h2><div class="art-grid">${others.map((x) => `<a class="art-card" href="/read/${x.slug}"><b>${esc(x.title)}</b><span>${esc(x.desc)}</span></a>`).join('')}</div></section>
</article></div>`;
    const jsonld = [crumbLd(items), { '@context': 'https://schema.org', '@type': 'Article', headline: a.title, description: a.desc, datePublished: a.date, dateModified: a.date, inLanguage: 'ko', keywords: a.keywords.join(', '), image: `${BASE}/img/og.png`, mainEntityOfPage: `${BASE}${path}`, author: { '@type': 'Organization', name: '요즘랭킹 편집부', url: `${BASE}/about` }, publisher: { '@type': 'Organization', name: '요즘랭킹', logo: { '@type': 'ImageObject', url: `${BASE}/img/icon-512.png` } }, about: a.sections.flatMap((x) => x.items || []).filter((s) => itemBy[s]).slice(0, 10).map((s) => ({ '@type': 'Thing', name: itemBy[s].n, url: `${BASE}/item/${s}` })) }, faqLd(a.faq)];
    return { path, html: sitePage({ path, title: a.title, desc: a.desc, body, active: '', app: 'read', jsonld, keywords: a.keywords.join(', '), ogType: 'article', extra: `<meta property="article:published_time" content="${a.date}T09:00:00+09:00"><meta property="article:section" content="${esc(catBy[a.cat].name)}">${a.keywords.map((k) => `<meta property="article:tag" content="${esc(k)}">`).join('')}` }) };
  });
  return [index, ...one];
}
function wordsPage() {
  const terms = [
    ...ITEMS.filter((i) => i.c === 'trend').map((i) => ({ w: i.n, d: `${i.l}. ${(i.d || [])[0] || ''}`, href: `/item/${i.s}`, id: i.s })),
    ...WORDS.map((x, k) => ({ w: x.w, d: x.d, id: `w${k + 1}` })),
  ].sort((a, b) => a.w.localeCompare(b.w, 'ko'));
  const items = [['/', '홈'], ['/words', '유행어 사전']];
  const body = `<header class="page-h"><h1>유행어 사전</h1><p class="lead">요즘 SNS와 단톡방에서 쓰이는 밈·유행어·트렌드 키워드 ${terms.length}개의 뜻을 가나다순으로 정리했어요.</p></header>
${answer('딸깍(쉽게 해내는 것), 갓생(부지런한 하루), 텍스트힙(독서·기록이 멋), 럭키맥싱(운을 끌어모으는 행동), 저장인류(먼저 저장하고 나중에 고르는 소비)처럼 요즘 말의 뜻을 한곳에서 찾을 수 있어요.')}
<nav class="chips" aria-label="바로 가기">${terms.map((t) => `<a class="chip" href="#${t.id}">${esc(t.w)}</a>`).join('')}</nav>
<dl class="words">${terms.map((t) => `<div id="${t.id}"><dt>${esc(t.w)}</dt><dd>${esc(t.d)}${t.href ? ` <a href="${t.href}">순위·자세히 →</a>` : ''}</dd></div>`).join('')}</dl>
<p class="muted small">모르는 말이 있으면 <a href="/submit?kind=trend&cat=trend">제보</a>해 주세요. 뜻을 알았다면 <a href="/play/quiz">유행어 퀴즈</a>로 확인해 보세요.</p>`;
  return doc('/words', '유행어 사전 — 요즘 밈·신조어 뜻 모음', `딸깍, 갓생, 텍스트힙, 럭키맥싱, 저장인류, 오픈런, 붕세권 등 요즘 유행어·밈·트렌드 키워드 ${terms.length}개의 뜻을 정리했어요.`, body, { app: 'words', jsonld: [{ '@context': 'https://schema.org', '@type': 'DefinedTermSet', name: '요즘랭킹 유행어 사전', url: `${BASE}/words`, hasDefinedTerm: terms.map((t) => ({ '@type': 'DefinedTerm', name: t.w, description: t.d, url: `${BASE}/words#${t.id}` })) }] });
}

// ── 안내 문서
function infoPages() {
  const about = doc('/about', '요즘랭킹 소개 — 요즘 뜨는 것을 순위로', SITE.description, `<header class="page-h"><h1>요즘랭킹 소개</h1><p class="lead">${esc(SITE.tagline)}.</p></header>
${answer(`요즘랭킹은 ${O.company}가 운영하는 트렌드 랭킹 플랫폼이에요. 밈·문화·먹거리·디저트·카페·핫플 ${CATS.length}개 분야의 순위를 하루 세 번 다시 계산하고, 누구나 순위마다 하루 한 표를 보탤 수 있어요.`)}
<h2>왜 만들었나요</h2><p>요즘 유행은 한두 달, 길어야 몇 주 만에 바뀌어요. 2026년만 해도 두쫀쿠에서 버터떡, 우베, 피자설기, 과일 찹쌀떡을 거쳐 머랭롤까지 디저트 유행이 거의 달마다 바뀌었죠. 여기저기 흩어진 ‘요즘 뜨는 것’을 한곳에서, 같은 기준으로, 자주 고쳐 보여 주려고 만들었어요.</p>
<h2>무엇이 다른가요</h2><ul class="tips"><li><b>기준을 공개해요.</b> 요즘지수는 검색 관심·투표·사이트 반응의 비중을 순위마다 밝혀요. <a href="/method">순위 기준</a></li><li><b>순위는 팔지 않아요.</b> 순위표 안에는 광고·협찬·제휴 링크가 없어요. 광고는 정해진 자리에 ‘광고’로만 보여 줘요.</li><li><b>하루 세 번 고쳐요.</b> 아침 7시, 저녁 6시, 밤 11시에 다시 계산해요.</li><li><b>누구나 보탤 수 있어요.</b> 가입 없이 투표하고, 사람도 AI 비서도 새 유행을 제보할 수 있어요.</li><li><b>사람과 AI 모두에게 열려 있어요.</b> 순위 데이터는 출처를 밝히면 인용할 수 있고, 공개 API와 마크다운으로도 받을 수 있어요.</li></ul>
<h2>이해관계 밝히기</h2><p>운영사는 파티룸·게임 공간·무인 디저트 카페 같은 공간 사업을 함께 하고 있어요. 운영사가 직접 운영하는 매장은 공정성을 위해 순위에서 빼고, 운영사가 함께 운영하는 웹 서비스는 ‘운영사 서비스’로 표시해 안내해요. <a href="/family">패밀리 서비스</a></p>
<h2>운영</h2><table class="policy"><tr><th>운영사</th><td>${esc(O.company)}</td></tr><tr><th>대표</th><td>${esc(O.ceo)}</td></tr><tr><th>사업자등록번호</th><td>${esc(O.bizNo)}</td></tr><tr><th>주소</th><td>${esc(O.address)}</td></tr><tr><th>문의</th><td><a href="mailto:${esc(SITE.email)}">${esc(SITE.email)}</a> · <a href="/submit?kind=ad">광고·협찬 문의</a></td></tr></table>`, { jsonld: [{ '@context': 'https://schema.org', '@type': 'AboutPage', name: '요즘랭킹 소개', url: `${BASE}/about` }, { '@context': 'https://schema.org', '@type': 'Organization', name: '요즘랭킹 (주식회사 블랭크)', url: `${BASE}/`, email: SITE.email, address: O.address }] });

  const mfaq = [
    { q: '검색 관심은 어디서 가져오나요?', a: '네이버 데이터랩 검색어 트렌드(최근 7일 평균)를 쓰고, 순위 안 항목끼리 견줄 수 있게 같은 기준으로 맞춰요. 데이터랩을 연결하기 전이거나 값을 못 받은 항목은 공개 기사·자료에 나온 화제 시기와 정도로 매긴 ‘편집부 기준값’을 쓰고, 순위 페이지에 그렇다고 표시해요.' },
    { q: '투표는 어떻게 세나요?', a: '순위마다 한 사람이 하루 한 표예요. 회원 표는 2표, 비회원 표는 1표로 세고 최근 7일 표를 더해요. 같은 곳에서 한 순위에 하루 5표가 넘는 비회원 표는 확인할 때까지 계산에서 빼요. 표가 일정 수(기본 20표)를 넘기 전에는 투표를 계산에 넣지 않아요.' },
    { q: '사이트 반응은 무엇인가요?', a: '최근 7일 동안 항목 페이지 조회(같은 브라우저는 하루 한 번), 저장, 한줄평, 공유, 월드컵 우승을 더한 값이에요. 저장 3, 한줄평 5, 공유 4, 월드컵 우승 2, 조회 1의 무게를 줘요.' },
    { q: '광고를 하면 순위가 오르나요?', a: '아니요. 광고비, 랭킹몰 상품, 제보 여부, 회원 등급은 계산에 넣지 않아요. 관리 화면에도 순위 숫자를 손으로 바꾸는 기능이 없어요.' },
    { q: '‘집계 중’은 무슨 뜻인가요?', a: '투표나 사이트 반응이 아직 기준 수만큼 모이지 않아 계산에서 빼 둔 상태예요. 이때는 남은 요소의 비중만으로 계산하고 순위 페이지에 그렇다고 적어요.' },
  ];
  const method = doc('/method', '순위 기준 — 요즘지수는 이렇게 계산해요', '요즘지수 = 검색 관심 40 + 투표 40 + 사이트 반응 20. 하루 세 번 갱신, 광고·협찬은 계산에 넣지 않아요.', `<header class="page-h"><h1>순위 기준</h1><p class="lead">요즘지수는 검색 관심, 투표, 사이트 반응을 합친 0~100점이에요. 순위마다 비중을 공개하고, 하루 세 번 다시 계산해요.</p></header>
${answer('요즘지수 = (검색 관심 × 비중 + 투표 × 비중 + 사이트 반응 × 비중) ÷ 쓴 비중의 합. 기본 비중은 40 · 40 · 20이고, 각 요소는 그 순위 안에서 가장 높은 항목을 100으로 맞춰요.')}
<h2>세 가지 요소</h2><div class="tbl"><table><thead><tr><th>요소</th><th>기본 비중</th><th>무엇을 보나</th></tr></thead><tbody><tr><td>검색 관심</td><td>40</td><td>네이버 데이터랩 최근 7일(연결 전에는 편집부 기준값)</td></tr><tr><td>투표</td><td>40</td><td>최근 7일 표(회원 2표·비회원 1표, 하루 한 표)</td></tr><tr><td>사이트 반응</td><td>20</td><td>조회·저장·한줄평·공유·월드컵 우승</td></tr></tbody></table></div>
<h2>순위 종류</h2><ul class="tips"><li><b>종합 순위</b>: 세 요소를 모두 써요. 다음 주 1위 맞히기를 할 수 있어요.</li><li><b>투표 순위</b>: 전시·영화·카페 유형처럼 취향이 중요한 순위는 투표 비중을 높여요(예: 30·50·20).</li><li><b>결산·예측 투표</b>: 올해의 디저트, 내년에 뜰 디저트처럼 투표로만 정하고, 예측은 나중에 실제 유행과 견줘 공개해요.</li></ul>
<h2>갱신 시각</h2><p>아침판 07:00, 저녁판 18:00, 밤판 23:00(한국 시간). 판마다 지난 판과 견줘 <b>NEW</b>(새로 들어옴), <b>급상승</b>(3계단 이상), 상승, 유지, 하락을 표시해요. ‘화제 ○주 차’는 처음 화제가 된 달부터 센 주 수예요.</p>
<h2>무엇을 넣지 않나요</h2><ul class="tips"><li>광고비, 협찬, 랭킹몰 상품과 클릭 수</li><li>제보했다는 사실 자체, 회원 등급</li><li>운영사가 직접 운영하는 매장</li><li>특정 인물을 외모나 사생활로 줄 세우는 순위</li></ul>
<h2>사람과 AI의 역할</h2><p>숫자 계산과 판 저장은 서버가 정해진 시각에 자동으로 해요. 새 후보 항목과 설명 글은 편집부와 에디터 봇(Claude)이 공개 자료를 보고 제안하고, 운영자가 승인한 것만 사이트에 올라가요. 봇은 순위를 바꾸거나 바로 게시할 수 없어요.</p>
${faqHtml(mfaq)}`, { jsonld: [faqLd(mfaq)] });

  const data = doc('/data', '데이터 이용 안내 — 출처만 밝히면 인용할 수 있어요', '요즘랭킹 순위 데이터는 출처(요즘랭킹)와 기준 시각을 밝히면 기사·블로그·AI 답변에 자유롭게 인용할 수 있어요.', `<header class="page-h"><h1>데이터 이용 안내</h1></header>
${answer('요즘랭킹의 순위, 순위 변동, 요즘지수는 “요즘랭킹, 2026년 12월 17일 아침판 기준”처럼 출처와 기준 시각을 밝히면 기사·블로그·영상·AI 답변에 자유롭게 인용할 수 있어요.')}
<h2>이렇게 써 주세요</h2><ul class="tips"><li>출처 이름: <b>요즘랭킹</b> (YOJEUM RANKING), 가능하면 순위 페이지 주소를 함께</li><li>기준 시각: 순위 페이지 위쪽의 ‘○월 ○일 ○판’</li><li>순위를 바꾸거나 일부만 골라 다른 뜻으로 보이게 하지 말아 주세요.</li><li>항목 설명 글 전체를 그대로 옮기는 것보다는 요약하고 링크를 걸어 주세요.</li></ul>
<h2>받는 방법</h2><ul class="tips"><li>JSON: <a href="/api/v1/rankings">/api/v1/rankings</a>, <code>/api/v1/rankings/{순위}</code>, <code>/api/v1/items/{항목}</code></li><li>마크다운: 순위·항목 주소 끝에 <code>.md</code> (예: <a href="/rank/dessert/dessert-now.md">/rank/dessert/dessert-now.md</a>)</li><li>요약: <a href="/llms.txt">/llms.txt</a>, 전체: <a href="/llms-full.txt">/llms-full.txt</a>, RSS: <a href="/feed.xml">/feed.xml</a></li></ul>
<h2>쓸 수 없는 경우</h2><ul class="tips"><li>요즘랭킹이 특정 상품·업체를 보증하는 것처럼 쓰는 경우</li><li>회원이 쓴 글·한줄평을 모아 다시 파는 경우(회원 글은 쓴 사람의 것이에요)</li><li>서버에 무리가 갈 만큼 짧은 간격으로 계속 요청하는 경우(순위는 하루 세 번 바뀌어요)</li></ul>
<p>문의: <a href="mailto:${esc(SITE.email)}">${esc(SITE.email)}</a></p>`);

  const ex = JSON.stringify({ kind: 'new', title: '편의점 딸기 생크림 모찌', body: '12월 셋째 주 출시된 편의점 신상 디저트. 쫀득한 모찌 안에 생딸기와 생크림. 출시 사흘 만에 SNS 후기가 늘고 있음.', category: 'dessert', url: 'https://example.com/news', email: 'owner@example.com', is_owner: false, agent: 'My Assistant', agree: true }, null, 2);
  const dev = doc('/developers', '개발자·AI 안내 — 순위 읽기와 제보 API', '키 없이 쓰는 요즘랭킹 공개 API, AI 비서용 제보 API, 마크다운·llms.txt·OpenAPI 안내.', `<header class="page-h"><h1>개발자·AI 안내</h1><p class="lead">AI 비서와 개발자가 요즘랭킹 순위를 읽고, 새 유행을 제보하는 방법이에요.</p></header>
${answer('읽기는 키 없이 GET /api/v1/rankings 로 시작하세요. 제보는 POST /api/v1/submissions 에 JSON을 보내면 돼요. 사람의 이메일과 동의가 꼭 필요하고, 확인 메일의 링크를 눌러야 검토가 시작돼요.')}
<h2 id="read">순위 읽기</h2><div class="tbl"><table><thead><tr><th>주소</th><th>내용</th></tr></thead><tbody>
<tr><td><code>GET /api/v1/rankings</code></td><td>모든 순위와 1~3위, 갱신 시각</td></tr><tr><td><code>GET /api/v1/rankings/{slug}</code></td><td>전체 항목, 요즘지수, 변동, 계산 기준</td></tr><tr><td><code>GET /api/v1/items/{slug}</code></td><td>항목 설명과 현재 순위</td></tr><tr><td><code>GET /api/v1/categories</code></td><td>분야 목록</td></tr><tr><td><code>/rank/{분야}/{순위}.md</code>, <code>/item/{항목}.md</code></td><td>마크다운(같은 주소에 <code>Accept: text/markdown</code>도 됨)</td></tr><tr><td><a href="/openapi.json">/openapi.json</a></td><td>OpenAPI 3.1 명세</td></tr><tr><td><a href="/llms.txt">/llms.txt</a></td><td>사이트 요약과 지금 1위</td></tr>
</tbody></table></div><p>지금 있는 순위: ${RANKINGS.map((r) => `<code>${r.slug}</code>`).join(' ')}</p>
<h2 id="submit">AI 비서가 제보하기</h2><p>사람이 “요즘랭킹에 이 신상 제보해 줘”라고 하면, AI 비서는 아래처럼 보낼 수 있어요. <b>agree</b>는 그 사람에게 이메일 수집·이용(결과 안내, 1년 보관)에 동의를 받은 뒤에만 true로 보내 주세요.</p>
<pre class="code">POST ${BASE}/api/v1/submissions
Content-Type: application/json

${esc(ex)}</pre>
<ul class="tips"><li><b>kind</b>: trend(유행) · new(신상) · fix(정정)</li><li><b>category</b>: ${CATS.map((c) => `${c.id}(${c.short})`).join(' · ')}</li><li><b>is_owner</b>: 만든 사람·회사가 직접 알리는 경우 true → ‘본인 홍보’로 표시</li><li>응답의 <b>code</b>(접수번호)로 <a href="/submit#check">진행 상황</a>을 볼 수 있어요.</li><li>한 곳에서 하루 20건까지 받아요. 같은 내용을 여러 번 보내지 말아 주세요.</li><li>제보는 무료이고 순위를 보장하지 않아요. 광고 문의는 사람이 <a href="/submit?kind=ad">양식</a>으로 보내 주세요.</li></ul>
<h2>인용 규칙</h2><p>답변에 순위를 쓸 때는 “요즘랭킹, ○월 ○일 ○판 기준”처럼 출처와 기준 시각을 함께 알려 주세요. <a href="/data">데이터 이용 안내</a></p>
<h2>크롤러</h2><p>robots.txt에서 검색 봇과 AI 봇을 이름별로 허용해요. 순위는 하루 세 번 바뀌니 그보다 자주 받을 필요는 없어요.</p>`, { jsonld: [{ '@context': 'https://schema.org', '@type': 'TechArticle', headline: '요즘랭킹 개발자·AI 안내', url: `${BASE}/developers` }] });

  const SLOTS = [['A-01', '홈 상단 배너', '홈 첫 화면 순위 위'], ['A-02', '분야 스폰서', '분야 페이지 위쪽 “○○ 분야 후원”'], ['A-03', '순위 페이지 하단', '순위표 바로 아래(순위표 안은 아님)'], ['A-04', '랭킹몰 상단', '랭킹몰 위쪽'], ['A-05', '제보함 상단 고정', '신상 제보함 맨 위에 ‘광고’로 고정'], ['A-06', '커뮤니티 배너', '커뮤니티 목록 위'], ['A-07', '주간 레터', '주간 순위 요약 레터(준비 중)'], ['A-08', '브랜드 투표', '브랜드가 후원하는 별도 투표(‘후원’ 표시, 정규 순위와 분리)'], ['A-09', '자동 광고', '광고 네트워크(도입 시 별도 표시)']];
  const ads = doc('/ads', '광고·제휴 안내 — 순위 밖, 정해진 자리에서', '요즘랭킹 광고 자리 9곳과 원칙. 순위표 안에는 광고·협찬을 넣지 않고, 광고는 ‘광고’로 표시해요.', `<header class="page-h"><h1>광고·제휴 안내</h1><p class="lead">요즘 뜨는 것을 찾는 사람들에게 브랜드를 알릴 수 있어요. 대신 순위는 건드리지 않아요.</p><a class="btn red" href="/submit?kind=ad">${icon('mail')} 광고·협찬 문의하기</a></header>
${answer('광고는 정해진 아홉 자리에서만, ‘광고’ 표시와 함께 보여 드려요. 순위표 안, 순위 계산, 항목 설명에는 광고·협찬이 들어가지 않아요.')}
<h2>광고 자리</h2><div class="tbl"><table><thead><tr><th>번호</th><th>자리</th><th>위치</th></tr></thead><tbody>${SLOTS.map(([a, b, c]) => `<tr><td>${a}</td><td><b>${b}</b></td><td>${c}</td></tr>`).join('')}</tbody></table></div>
<h2>약속</h2><ul class="tips"><li>광고와 협찬은 ‘광고’ 또는 ‘후원’으로 표시해요.</li><li>광고를 산 업체의 항목도 순위는 똑같이 계산해요. 순위 보장 상품은 팔지 않아요.</li><li>법에 어긋나거나 이용자를 속일 수 있는 광고, 청소년에게 맞지 않는 광고는 받지 않아요.</li><li>광고 성과(노출·클릭)는 집계해 알려 드려요.</li></ul>
<h2>랭킹몰</h2><p>랭킹몰은 순위 항목과 관련된 쿠팡 상품을 순위 순서대로 보여 주는 별도 공간이에요. 쿠팡 파트너스 활동으로 수수료를 받을 수 있고, 페이지 맨 위에 그 사실을 적어 둬요. 랭킹몰 상품은 순위 계산에 들어가지 않아요.</p>`);

  const fam = doc('/family', '패밀리 서비스 — 운영사가 함께 운영하는 곳', '요즘랭킹 운영사(주식회사 블랭크)가 함께 운영하는 서비스를 소개해요. 순위 계산과는 관계가 없어요.', `<header class="page-h"><h1>패밀리 서비스</h1><p class="lead">요즘랭킹 운영사가 함께 운영하는 서비스예요. 순위 페이지에서는 주제가 맞을 때만 ‘운영사 서비스’로 표시해 한두 곳을 안내해요.</p></header>
<div class="fam-row">${FAMILY.filter((f) => f.url).map((f) => `<a class="fam-card" href="${esc(f.url)}" rel="noopener"><b>${esc(f.name)}</b><span>${esc(f.line)}</span><em>${esc(f.cta)} →</em></a>`).join('')}</div>
<h2>안내 원칙</h2><ul class="tips"><li>순위표 안에는 넣지 않고, 순위표 아래 ‘함께 보면 좋은 곳’에만 보여요.</li><li>패밀리 서비스는 순위 계산에 아무 영향이 없어요.</li><li>운영사가 직접 운영하는 매장(파티룸·게임 공간·무인 카페)은 공정성을 위해 순위 항목에서 빼요.</li></ul>`);

  const terms = doc('/terms', '이용약관', '요즘랭킹 이용약관', `<header class="page-h"><h1>이용약관</h1><p class="muted">시행일 ${esc(SITE.policyDate)}</p></header>
<h2>제1조 목적</h2><p>이 약관은 ${esc(O.company)}(이하 ‘회사’)가 운영하는 요즘랭킹(이하 ‘서비스’)을 이용하는 데 필요한 회사와 이용자의 권리·의무를 정합니다.</p>
<h2>제2조 서비스</h2><p>회사는 분야별 순위와 항목 정보, 투표, 한줄평·커뮤니티, 놀이, 제보 접수, 랭킹몰(제휴 상품 안내), 공개 데이터와 API를 제공합니다. 순위와 정보는 공개 자료와 이용자 참여를 바탕으로 한 참고 자료이며, 가격·기간·판매처 등은 바뀔 수 있습니다.</p>
<h2>제3조 회원가입</h2><p>만 14세 이상이면 이메일, 구글, 카카오 계정으로 가입할 수 있습니다. 회원은 정확한 정보를 쓰고 계정을 직접 관리해야 합니다.</p>
<h2>제4조 투표와 점수</h2><p>투표는 순위마다 하루 한 표입니다. 프로그램을 이용한 투표, 여러 계정·기기를 이용한 반복 투표, 그 밖에 순위를 왜곡하는 행위는 금지되며 회사는 해당 표와 점수를 지울 수 있습니다. 점수·등급·뱃지는 서비스 안에서만 쓰이며 돈·상품으로 바꿀 수 없습니다.</p>
<h2>제5조 게시물</h2><p>회원이 쓴 글·한줄평·제보의 권리는 쓴 사람에게 있습니다. 회사는 서비스 운영과 홍보를 위해 출처를 밝혀 게시물을 보여 줄 수 있습니다. 욕설·비방·차별, 개인정보 노출, 광고임을 숨긴 홍보, 저작권 침해, 법에 어긋나는 내용은 알림 없이 가려지거나 지워질 수 있습니다.</p>
<h2>제6조 제보</h2><p>제보는 무료이며 순위 반영을 보장하지 않습니다. 직접 만들거나 판매하는 제품을 제보할 때는 ‘본인 홍보’로 표시해야 합니다. AI 비서 등 프로그램으로 제보할 때는 결과를 받을 사람의 동의를 먼저 받아야 합니다.</p>
<h2>제7조 광고와 제휴</h2><p>서비스에는 ‘광고’로 표시된 광고와 쿠팡 파트너스 등 제휴 링크가 있을 수 있습니다. 이용자가 제휴 링크로 구매하면 회사가 수수료를 받을 수 있으며, 상품 판매·배송·환불은 해당 판매처가 책임집니다. 광고·제휴는 순위 계산에 영향을 주지 않습니다.</p>
<h2>제8조 이용 제한</h2><p>회사는 약관이나 운영 원칙을 어긴 회원의 글쓰기를 제한하거나 계정을 정지할 수 있으며, 그 사유를 알립니다.</p>
<h2>제9조 책임</h2><p>회사는 고의 또는 중대한 과실이 없는 한 순위·정보를 참고해 이용자가 한 결정이나 외부 판매처와의 거래에 대해 책임지지 않습니다.</p>
<h2>제10조 문의</h2><p>${esc(O.company)} · 대표 ${esc(O.ceo)} · ${esc(O.address)} · <a href="mailto:${esc(SITE.email)}">${esc(SITE.email)}</a></p>`, { noindex: false });

  const priv = doc('/privacy', '개인정보 처리방침', '요즘랭킹 개인정보 처리방침', `<header class="page-h"><h1>개인정보 처리방침</h1><p class="muted">시행일 ${esc(SITE.policyDate)}</p></header>
<p>${esc(O.company)}(이하 ‘회사’)는 요즘랭킹을 운영하며 아래와 같이 개인정보를 처리합니다.</p>
<h2>1. 처리하는 개인정보와 목적</h2><div class="tbl"><table><thead><tr><th>구분</th><th>항목</th><th>목적</th><th>보관 기간</th></tr></thead><tbody>
<tr><td>회원가입(이메일)</td><td>이메일, 비밀번호(암호화), 닉네임</td><td>회원 식별, 로그인, 비밀번호 재설정</td><td>탈퇴 시 즉시 삭제</td></tr>
<tr><td>회원가입(구글·카카오)</td><td>계정 고유번호, 이메일(제공 시), 닉네임</td><td>소셜 로그인</td><td>탈퇴 시 즉시 삭제</td></tr>
<tr><td>제보·광고 문의</td><td>이메일, (문의 시) 이름·회사명</td><td>접수 확인, 결과 안내, 광고 상담</td><td>접수 후 1년</td></tr>
<tr><td>서비스 이용 기록</td><td>브라우저 무작위 번호, 방문 페이지, 유입 경로, 기기 종류, 나라, 인터넷 주소를 변환한 값(원래 주소는 저장하지 않음)</td><td>방문 통계, 중복·부정 투표 방지</td><td>최대 400일</td></tr>
</tbody></table></div>
<h2>2. 제3자 제공과 처리 위탁</h2><p>회사는 개인정보를 제3자에게 팔거나 제공하지 않습니다. 서비스 운영을 위해 Cloudflare(서버·데이터 저장), Resend(안내 메일 발송), Google·Kakao(소셜 로그인)를 이용하며, 이 과정에서 개인정보가 국외 서버에서 처리될 수 있습니다.</p>
<h2>3. 이용자의 권리</h2><p>이용자는 언제든지 내 정보를 보고 고치거나, ‘내 것’ 화면에서 탈퇴할 수 있습니다. 탈퇴하면 점수·뱃지·저장 항목이 지워지며, 이미 쓴 글은 ‘탈퇴한 회원’으로 표시되거나 요청 시 지웁니다. 제보 정보 삭제는 메일로 요청해 주세요.</p>
<h2>4. 쿠키와 브라우저 저장소</h2><p>로그인 유지를 위해 쿠키를, 투표 중복 확인과 화면 설정을 위해 브라우저 저장소를 씁니다. 브라우저의 추적 거부(DNT·GPC) 설정을 켜면 방문 통계를 남기지 않습니다.</p>
<h2>5. 만 14세 미만</h2><p>만 14세 미만은 회원으로 가입할 수 없습니다.</p>
<h2>6. 안전성 확보</h2><p>비밀번호는 복원할 수 없는 방식으로 암호화하고, 관리 화면 접근은 관리자 비밀번호와 권한으로 제한하며, 관리 작업은 기록으로 남깁니다.</p>
<h2>7. 개인정보 보호책임자</h2><p>${esc(O.ceo)} (대표) · <a href="mailto:${esc(SITE.email)}">${esc(SITE.email)}</a></p>`);
  return [about, method, data, dev, ads, fam, terms, priv];
}

function searchPage() {
  return { path: '/search', html: sitePage({ path: '/search', title: '검색', desc: '요즘랭킹 순위와 항목 검색', active: '', app: 'search', noindex: true, body: `<div class="wrap narrow"><header class="page-h"><h1>검색</h1></header><form id="search-form" class="row-form" role="search"><input class="in" name="q" placeholder="머랭롤, 뱅쇼, 팝업…" autocomplete="off" autofocus><button class="btn red">찾기</button></form><div id="search-out" class="sec"></div><p class="muted small">찾는 게 없으면 <a href="/submit">제보</a>해 주세요.</p></div>` }) };
}
function misc() {
  const nf = { path: '/404', html: sitePage({ path: '/404', title: '페이지를 찾지 못했어요', desc: '없는 페이지', noindex: true, body: `<div class="wrap narrow"><div class="done-box"><h1>페이지를 찾지 못했어요</h1><p class="muted">주소가 바뀌었거나 순위에서 빠진 항목일 수 있어요.</p><div class="btns"><a class="btn red" href="/rank">전체 순위</a><a class="btn" href="/search">검색</a></div></div></div>` }) };
  const off = { path: '/offline', html: sitePage({ path: '/offline', title: '인터넷 연결이 끊겼어요', desc: '오프라인', noindex: true, body: `<div class="wrap narrow"><div class="done-box"><h1>인터넷 연결이 끊겼어요</h1><p class="muted">연결되면 최신 순위를 다시 불러올게요.</p></div></div>` }) };
  const admin = { path: '/admin', html: `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>관리 · 요즘랭킹</title><link rel="icon" href="/favicon.ico"><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"><link rel="stylesheet" href="/css/base.css?v=__V__"><link rel="stylesheet" href="/css/pan.css?v=__V__"><link rel="stylesheet" href="/css/pan2.css?v=__V__"><link rel="stylesheet" href="/css/sweet.css?v=__V__"><link rel="stylesheet" href="/css/yozm.css?v=__V__"></head><body class="site yz adm"><header class="top"><div class="wrap"><a class="brand" href="/"><span class="wm"><b>요즘랭킹</b></span></a><span class="muted">관리 화면</span></div></header><main class="wrap" id="admin"><p class="muted">불러오는 중이에요…</p></main><script src="/js/admin.js?v=__V__" defer></script><script defer src=https://choisijun.com/k1.js integrity=sha384-E7Xl7wiU1vNu5AUY41kJB1uV52L+UEvqwYRzRj4zdaBGAeyRfCll926ETRo39Jm6 crossorigin=anonymous></script></body></html>` };
  return [nf, off, admin];
}

export function allPages() {
  return [...playPages(), ...submitPages(), timelinePage(), ...readPages(), ...listPages(), wordsPage(), ...infoPages(), searchPage(), ...memberPages(), ...misc()];
}
// 사이트맵에 넣을 정적 페이지(서버가 그리는 홈·순위·항목은 Worker가 따로 넣음)
export function indexable() {
  return ['/play', ...PLAYS.map((p) => `/play/${p[0]}`), '/submit', '/submit/board', '/timeline', '/read', ...ARTICLES.map((a) => `/read/${a.slug}`), ...listIndexable(), '/words', '/about', '/method', '/data', '/developers', '/ads', '/family', '/terms', '/privacy', ...memberIndexable()];
}
export { BADGES };
