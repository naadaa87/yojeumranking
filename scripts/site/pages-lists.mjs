// 한눈에 랭킹(/lists) — 저장·공유용 순위·목록 카드 페이지
import { esc, icon, sitePage, BASE } from './layout.mjs';
import { LISTS, LIST_CATS } from '../../content/lists.mjs';
import { crumbs, crumbLd, faqLd, faqHtml, answer } from './parts.mjs';

const catBy = Object.fromEntries(LIST_CATS.map((c) => [c.id, c]));
const UPDATED = '2026-12-25';
const fullTitle = (l) => `${l.title} ${l.accent}`;
export const listImg = (l, kind = 'og') => `/img/lists/${l.slug}-${kind}.png`;

const cell = (it, i, l) => {
  const [name, val, note, emo] = it;
  const num = /^\d+$/.test(emo || '') ? emo : String(i + 1);
  const mark = emo && !/^\d+$/.test(emo) ? `<span class="lc-emo" aria-hidden="true">${emo}</span>` : '';
  return `<li class="lc" data-i="${i}"><button type="button" class="lc-b" aria-pressed="false" aria-label="${esc(name)} 알고 있음 표시">${l.rank === false ? '' : `<span class="lc-n">${num}</span>`}${mark}<b class="lc-name">${esc(name)}</b>${val ? `<span class="lc-val">${esc(val)}</span>` : ''}${note ? `<small class="lc-note">${esc(note)}</small>` : ''}<i class="lc-ck" aria-hidden="true"></i></button></li>`;
};

function listCard(l) {
  return `<a class="ls-card" href="/lists/${l.slug}" data-cat="${l.cat}"><img src="${listImg(l)}" alt="${esc(fullTitle(l))} 카드" width="1200" height="630" loading="lazy"><span class="ls-t"><small>${catBy[l.cat].emoji} ${esc(catBy[l.cat].name)} · ${l.items.length}개</small><b>${esc(fullTitle(l))}</b><span>${esc(l.hook)}</span></span></a>`;
}

function indexPage() {
  const list = [['/', '홈'], ['/lists', '한눈에 랭킹']];
  const desc = `성씨 인구 순위, 역대 천만 영화, 국민 과자·라면 출시 연도, 결혼기념일 이름, 탄생석, 띠·별자리표, 세계 초고층 빌딩, 동물 수면 시간까지. 저장하고 공유하고 싶은 순위·목록 ${LISTS.length}편.`;
  const body = `<div class="wrap">${crumbs(list)}<header class="page-h"><h1>한눈에 랭킹</h1><p class="lead">알아 두면 대화가 길어지는 순위와 목록을 카드 한 장에 담았어요. 몇 개나 알고 있었는지 체크하고, 친구에게 보내 보세요.</p></header>
<nav class="chips ls-filter" aria-label="주제 고르기"><button type="button" class="chip" aria-pressed="true" data-f="">전체 ${LISTS.length}</button>${LIST_CATS.map((c) => `<button type="button" class="chip" aria-pressed="false" data-f="${c.id}">${c.emoji} ${esc(c.name)} ${LISTS.filter((l) => l.cat === c.id).length}</button>`).join('')}</nav>
<div class="ls-grid">${LISTS.map(listCard).join('')}</div>
<p class="muted small" style="margin-top:22px">숫자와 기준은 카드마다 출처와 함께 적었어요. 틀린 곳이 보이면 <a href="/submit?kind=fix">정정 요청</a>을, 보고 싶은 주제가 있으면 <a href="/submit?kind=trend">제보</a>를 남겨 주세요.</p></div>`;
  const jsonld = [crumbLd(list), { '@context': 'https://schema.org', '@type': 'CollectionPage', name: '한눈에 랭킹 — 요즘랭킹', url: `${BASE}/lists`, description: desc, hasPart: LISTS.map((l) => ({ '@type': 'Article', headline: fullTitle(l), url: `${BASE}/lists/${l.slug}`, image: `${BASE}${listImg(l)}` })) }];
  return { path: '/lists', html: sitePage({ path: '/lists', title: '한눈에 랭킹 — 저장하고 공유하는 순위·목록 모음', desc, active: 'lists', app: 'lists', jsonld, keywords: '순위 모음, 목록 정리, 한눈에 보기, 상식 순위, 재미있는 순위, 인포그래픽', body }) };
}

function onePage(l) {
  const path = `/lists/${l.slug}`;
  const t = fullTitle(l);
  const crumb = [['/', '홈'], ['/lists', '한눈에 랭킹'], [path, t]];
  const short = l.items.slice(0, 5).map(([n, v]) => (v ? `${n}(${v})` : n)).join(', ');
  const desc = `${l.hook} ${t}: ${short}${l.items.length > 5 ? ' 등' : ''}. ${l.sub}.`.slice(0, 160);
  const others = LISTS.filter((x) => x.slug !== l.slug && x.cat === l.cat).concat(LISTS.filter((x) => x.slug !== l.slug && x.cat !== l.cat)).slice(0, 6);
  const shareText = `${l.hook} ${t}`;
  const body = `<div class="wrap mid">${crumbs(crumb)}<article class="doc ls-doc" data-slug="${l.slug}" data-n="${l.items.length}" data-title="${esc(shareText)}" data-check="${esc(l.check || '몇 개나 알고 있었나요?')}">
<div class="ls-board">
<header class="ls-head"><span class="ls-hook">${esc(l.hook)}</span><h1>${esc(l.title)} <em>${esc(l.accent)}</em></h1><p class="ls-sub">${esc(l.sub)}</p></header>
<ol class="lc-grid c${l.cols || 4}">${l.items.map((it, i) => cell(it, i, l)).join('')}</ol>
<p class="ls-foot">${esc(l.foot)}</p>
<p class="ls-src">출처 · ${esc(l.source)} · 정리 요즘랭킹 편집부</p>
</div>
<div class="ls-tally" aria-live="polite"><b data-tally>${esc(l.check || '몇 개나 알고 있었나요?')}</b><span class="muted small">카드를 눌러 아는 것에 체크해 보세요.</span></div>
<div class="ls-share" role="group" aria-label="공유하기">
<button type="button" class="btn red" data-ls-share>${icon('share')} 공유하기</button>
<button type="button" class="btn" data-ls-copy>링크 복사</button>
<a class="btn" data-ls-x href="https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(BASE + path)}" target="_blank" rel="noopener">X에 올리기</a>
<a class="btn" data-ls-fb href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(BASE + path)}" target="_blank" rel="noopener">페이스북</a>
<a class="btn" data-ls-img href="${listImg(l, 'card')}" download="${l.slug}.png">카드 이미지 저장</a>
</div>
${answer(l.faq && l.faq[0] ? l.faq[0].a : `${t}: ${short}.`)}
${l.links && l.links.length ? `<section class="sec"><h2>${icon('score')} 이어서 보기</h2><div class="chips">${l.links.map((h) => `<a class="chip" href="${h}">${h.startsWith('/item/') ? '항목 자세히 보기' : '실시간 순위 보기'} →</a>`).join('')}</div></section>` : ''}
${faqHtml(l.faq)}
<div class="chips" style="margin:14px 0">${(l.tags || []).map((g) => `<span class="chip ghost">#${esc(g)}</span>`).join('')}</div>
<section class="sec"><h2>다른 한눈에 랭킹</h2><div class="ls-grid sm">${others.map(listCard).join('')}</div></section>
</article></div>`;
  const jsonld = [crumbLd(crumb), {
    '@context': 'https://schema.org', '@type': 'Article', headline: t, description: desc, image: [`${BASE}${listImg(l)}`, `${BASE}${listImg(l, 'card')}`], datePublished: UPDATED, dateModified: UPDATED, inLanguage: 'ko', mainEntityOfPage: `${BASE}${path}`, keywords: [t, ...(l.tags || [])].join(', '),
    author: { '@type': 'Organization', name: '요즘랭킹 편집부', url: `${BASE}/about` }, publisher: { '@type': 'Organization', name: '요즘랭킹', logo: { '@type': 'ImageObject', url: `${BASE}/img/icon-512.png` } }, citation: l.source,
  }, { '@context': 'https://schema.org', '@type': 'ItemList', name: t, numberOfItems: l.items.length, itemListElement: l.items.map(([n, v, note], i) => ({ '@type': 'ListItem', position: i + 1, name: n, description: [v, note].filter(Boolean).join(' · ') })) }, faqLd(l.faq)];
  return { path, html: sitePage({ path, title: `${t} — ${l.hook}`, desc, body, active: 'lists', app: 'list', jsonld, image: listImg(l), keywords: [t, l.title, ...(l.tags || [])].join(', '), ogType: 'article', md: `${path}.md` }) };
}

export function listPages() {
  return [indexPage(), ...LISTS.map(onePage)];
}
export function listIndexable() {
  return ['/lists', ...LISTS.map((l) => `/lists/${l.slug}`)];
}
// 마크다운 버전(.md) — AI·검색 도구용
export function listMd(l) {
  return `# ${fullTitle(l)}\n\n${l.hook} — ${l.sub}\n\n${l.items.map(([n, v, note], i) => `${i + 1}. **${n}**${v ? ` — ${v}` : ''}${note ? ` (${note})` : ''}`).join('\n')}\n\n${l.foot}\n\n출처: ${l.source} · 정리: 요즘랭킹 편집부 · ${BASE}/lists/${l.slug}\n`;
}
