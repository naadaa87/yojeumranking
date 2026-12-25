// 한눈에 랭킹(/lists) — 저장·공유용 순위·목록 카드 페이지
import { esc, icon, sitePage, BASE } from './layout.mjs';
import { LISTS, LIST_CATS, EDITIONS, TONES, SLOTS, fullTitle, isoAt } from '../../content/lists-all.mjs';
import { crumbs, crumbLd, faqLd, faqHtml, answer } from './parts.mjs';

const RECENT = 60;
const catBy = Object.fromEntries(LIST_CATS.map((c) => [c.id, c]));
export const listImg = (l, kind = 'og') => `/img/lists/${l.slug}-${kind}.png`;
const md = (d) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;
const when = (l) => `${md(l.date)}${l.base ? '' : ` ${SLOTS[l.slot][0]}`}`;
const toneCss = (l) => {
  const t = TONES[l.tone];
  return t && l.tone !== 'violet' ? ` style="--pt:${t[0]};--pt-d:${t[1]};--pt-t:${t[2]};--pt-t2:${t[3]}"` : '';
};
const isNum = (s) => /^\d+$/.test(s || '');

const btn = (name, cls, inner) => `<button type="button" class="lc-b${cls}" aria-pressed="false" aria-label="${esc(name)} 알고 있음 표시">${inner}<i class="lc-ck" aria-hidden="true"></i></button>`;
const cell = (it, i, l) => {
  const [name, val, note, emo] = it;
  const num = isNum(emo) ? emo : String(i + 1);
  const mark = emo && !isNum(emo) ? `<span class="lc-emo" aria-hidden="true">${emo}</span>` : '';
  return `<li class="lc" data-i="${i}">${btn(name, '', `${l.rank === false ? '' : `<span class="lc-n">${num}</span>`}${mark}<b class="lc-name">${esc(name)}</b>${val ? `<span class="lc-val">${esc(val)}</span>` : ''}${note ? `<small class="lc-note">${esc(note)}</small>` : ''}`)}</li>`;
};
const barRow = (it, i, max) => {
  const [name, val, note, emo, n] = it;
  return `<li class="lc" data-i="${i}">${btn(name, ' lb', `<span class="lb-n">${i + 1}</span><span class="lb-m"><span class="lb-t">${emo ? `<span aria-hidden="true">${emo}</span> ` : ''}<b>${esc(name)}</b>${note ? `<small>${esc(note)}</small>` : ''}</span><span class="lb-b"><s style="width:${Math.max(1.5, (n / max) * 100).toFixed(1)}%"></s></span></span><b class="lb-v">${esc(val)}</b>`)}</li>`;
};
const timeRow = (it, i) => {
  const [name, val, note, emo] = it;
  return `<li class="lc" data-i="${i}">${btn(name, ' lt', `<b class="lt-w">${esc(val)}</b><span class="lt-d" aria-hidden="true">${emo || ''}</span><span class="lt-m"><b>${esc(name)}</b>${note ? `<small>${esc(note)}</small>` : ''}</span>`)}</li>`;
};
function boardItems(l) {
  if (l.layout === 'bars') {
    const max = Math.max(...l.items.map((x) => x[4]));
    return `<ol class="lc-bars">${l.items.map((it, i) => barRow(it, i, max)).join('')}</ol>`;
  }
  if (l.layout === 'timeline') return `<ol class="lc-time">${l.items.map(timeRow).join('')}</ol>`;
  return `<ol class="lc-grid c${l.cols || 4}">${l.items.map((it, i) => cell(it, i, l)).join('')}</ol>`;
}

function listCard(l) {
  return `<a class="ls-card" href="/lists/${l.slug}" data-cat="${l.cat}"><img src="${listImg(l)}" alt="${esc(fullTitle(l))} 카드" width="1200" height="630" loading="lazy"><span class="ls-t"><small>${catBy[l.cat].emoji} ${esc(catBy[l.cat].name)} · ${when(l)}</small><b>${esc(fullTitle(l))}</b><span>${esc(l.hook)}</span></span></a>`;
}

const months = [...new Set(LISTS.map((l) => l.date.slice(0, 7)))];
const monthName = (m) => `${m.slice(0, 4)}년 ${Number(m.slice(5))}월`;
const monthNav = (cur) => `<nav class="chips" aria-label="달별로 보기" style="margin-top:22px">${months.map((m) => `<a class="chip"${m === cur ? ' aria-current="page"' : ''} href="/lists/m/${m}">${monthName(m)}</a>`).join('')}</nav>`;
const collection = (name, path, desc, list) => ({ '@context': 'https://schema.org', '@type': 'CollectionPage', name, url: `${BASE}${path}`, description: desc, hasPart: list.map((l) => ({ '@type': 'Article', headline: fullTitle(l), url: `${BASE}/lists/${l.slug}`, image: `${BASE}${listImg(l)}`, datePublished: isoAt(l) })) });

function indexPage() {
  const crumb = [['/', '홈'], ['/lists', '한눈에 랭킹']];
  const latest = EDITIONS[0];
  const rest = LISTS.filter((l) => !latest || !latest.posts.some((p) => p.slug === l.slug)).slice(0, RECENT);
  const used = LIST_CATS.filter((c) => rest.some((l) => l.cat === c.id));
  const desc = `요즘 화제부터 먹거리·문화·여행·소비·생활 상식까지, 저장하고 공유하고 싶은 순위·목록을 매일 오전 10시와 오후 5시에 새로 올려요. 지금까지 ${LISTS.length}편.`;
  const top = latest ? `<section class="ls-now"${toneCss(latest)}><p class="ls-hook">${md(latest.date)} ${SLOTS[latest.slot][0]} 판 · 새로 올라왔어요</p><h2>${esc(latest.theme)}</h2><p class="muted">${esc(latest.intro)}</p><div class="ls-grid">${latest.posts.map(listCard).join('')}</div></section>` : '';
  const body = `<div class="wrap">${crumbs(crumb)}<header class="page-h"><h1>한눈에 랭킹</h1><p class="lead">알아 두면 대화가 길어지는 순위와 목록을 카드 한 장에 담았어요. 매일 오전 10시와 오후 5시, 새 테마로 찾아옵니다.</p></header>
${top}
<h2 class="ls-h2">지난 랭킹</h2>
<nav class="chips ls-filter" aria-label="주제 고르기"><button type="button" class="chip" aria-pressed="true" data-f="">전체 ${rest.length}</button>${used.map((c) => `<button type="button" class="chip" aria-pressed="false" data-f="${c.id}">${c.emoji} ${esc(c.name)} ${rest.filter((l) => l.cat === c.id).length}</button>`).join('')}</nav>
<div class="ls-grid" data-list>${rest.map(listCard).join('')}</div>
${monthNav()}
<p class="muted small" style="margin-top:22px">숫자와 기준은 카드마다 출처와 함께 적었어요. 틀린 곳이 보이면 <a href="/submit?kind=fix">정정 요청</a>을, 보고 싶은 주제가 있으면 <a href="/submit?kind=trend">제보</a>를 남겨 주세요.</p></div>`;
  return { path: '/lists', html: sitePage({ path: '/lists', title: '한눈에 랭킹 — 매일 두 번 올라오는 화제의 순위·목록', desc, active: 'lists', app: 'lists', jsonld: [crumbLd(crumb), collection('한눈에 랭킹 — 요즘랭킹', '/lists', desc, LISTS.slice(0, RECENT))], keywords: '오늘의 랭킹, 순위 모음, 화제의 순위, 한눈에 보기, 재미있는 순위, 인포그래픽', body }) };
}

function monthPage(m) {
  const path = `/lists/m/${m}`;
  const list = LISTS.filter((l) => l.date.startsWith(m));
  const crumb = [['/', '홈'], ['/lists', '한눈에 랭킹'], [path, monthName(m)]];
  const desc = `${monthName(m)}에 올라온 한눈에 랭킹 ${list.length}편 모아 보기. ${list.slice(0, 4).map(fullTitle).join(', ')} 등.`;
  const body = `<div class="wrap">${crumbs(crumb)}<header class="page-h"><h1>${monthName(m)} 한눈에 랭킹</h1><p class="lead">이 달에 올라온 순위·목록 ${list.length}편이에요.</p></header><div class="ls-grid">${list.map(listCard).join('')}</div>${monthNav(m)}</div>`;
  return { path, html: sitePage({ path, title: `${monthName(m)} 한눈에 랭킹 모아 보기`, desc, active: 'lists', app: 'lists', jsonld: [crumbLd(crumb), collection(`${monthName(m)} 한눈에 랭킹`, path, desc, list)], body }) };
}

function onePage(l) {
  const path = `/lists/${l.slug}`;
  const t = fullTitle(l);
  const crumb = [['/', '홈'], ['/lists', '한눈에 랭킹'], [path, t]];
  const short = l.items.slice(0, 5).map(([n, v]) => (v ? `${n}(${v})` : n)).join(', ');
  const desc = (l.desc || `${l.hook} ${t}: ${short}${l.items.length > 5 ? ' 등' : ''}. ${l.sub}.`).slice(0, 160);
  const same = LISTS.filter((x) => x.slug !== l.slug && !l.base && x.date === l.date && x.slot === l.slot && !x.base);
  const pool = [...same, ...LISTS.filter((x) => x.cat === l.cat), ...LISTS];
  const others = [...new Set(pool)].filter((x) => x.slug !== l.slug).slice(0, 6);
  const shareText = `${l.hook} ${t}`;
  const src = l.sources ? l.sources.map((s) => `<a href="${esc(s.u)}" target="_blank" rel="nofollow noopener">${esc(s.n)}</a>`).join(', ') : esc(l.source);
  const body = `<div class="wrap mid">${crumbs(crumb)}<article class="doc ls-doc"${toneCss(l)} data-slug="${l.slug}" data-n="${l.items.length}" data-title="${esc(shareText)}" data-check="${esc(l.check || '몇 개나 알고 있었나요?')}">
<div class="ls-board">
<header class="ls-head"><span class="ls-hook">${esc(l.hook)}</span><h1>${esc(l.title)} <em>${esc(l.accent)}</em></h1><p class="ls-sub">${esc(l.sub)}</p></header>
${boardItems(l)}
<p class="ls-foot">${esc(l.foot)}</p>
<p class="ls-src">출처 · ${src} · 정리 요즘랭킹 편집부 · <time datetime="${isoAt(l)}">${l.date.replace(/-/g, '.')}</time>${l.base ? '' : ' 확인'}</p>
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
${(l.story || []).map((p) => `<p class="ls-story">${esc(p)}</p>`).join('\n')}
${l.links && l.links.length ? `<section class="sec"><h2>${icon('score')} 이어서 보기</h2><div class="chips">${l.links.map((h) => `<a class="chip" href="${h}">${h.startsWith('/item/') ? '항목 자세히 보기' : '실시간 순위 보기'} →</a>`).join('')}</div></section>` : ''}
${faqHtml(l.faq)}
<div class="chips" style="margin:14px 0">${(l.tags || []).map((g) => `<span class="chip ghost">#${esc(g)}</span>`).join('')}</div>
<section class="sec"><h2>다른 한눈에 랭킹</h2><div class="ls-grid sm">${others.map(listCard).join('')}</div></section>
</article></div>`;
  const cite = l.sources ? l.sources.map((s) => ({ '@type': 'CreativeWork', name: s.n, url: s.u })) : l.source;
  const jsonld = [crumbLd(crumb), {
    '@context': 'https://schema.org', '@type': 'Article', headline: t, description: desc, image: [`${BASE}${listImg(l)}`, `${BASE}${listImg(l, 'card')}`], datePublished: isoAt(l), dateModified: l.updated || isoAt(l), inLanguage: 'ko', mainEntityOfPage: `${BASE}${path}`, keywords: [t, ...(l.tags || [])].join(', '),
    author: { '@type': 'Organization', name: '요즘랭킹 편집부', url: `${BASE}/about` }, publisher: { '@type': 'Organization', name: '요즘랭킹', logo: { '@type': 'ImageObject', url: `${BASE}/img/icon-512.png` } }, citation: cite,
  }, { '@context': 'https://schema.org', '@type': 'ItemList', name: t, numberOfItems: l.items.length, itemListElement: l.items.map(([n, v, note], i) => ({ '@type': 'ListItem', position: i + 1, name: n, description: [v, note].filter(Boolean).join(' · ') })) }, faqLd(l.faq)];
  return { path, html: sitePage({ path, title: `${t} — ${l.hook}`, desc, body, active: 'lists', app: 'list', jsonld, image: listImg(l), keywords: [t, l.title, ...(l.tags || [])].join(', '), ogType: 'article', md: `${path}.md` }) };
}

export function listPages() {
  return [indexPage(), ...months.map(monthPage), ...LISTS.map(onePage)];
}
export function listIndexable() {
  return ['/lists', ...months.map((m) => `/lists/m/${m}`), ...LISTS.map((l) => `/lists/${l.slug}`)];
}
// 마크다운 버전(.md) — AI·검색 도구용. 빌드 때 public/lists/{slug}.md 로 저장
export function listMd(l) {
  const src = l.sources ? l.sources.map((s) => `[${s.n}](${s.u})`).join(', ') : l.source;
  return `# ${fullTitle(l)}\n\n${l.hook} — ${l.sub}\n\n${l.items.map(([n, v, note], i) => `${i + 1}. **${n}**${v ? ` — ${v}` : ''}${note ? ` (${note})` : ''}`).join('\n')}\n\n${l.foot}\n${(l.story || []).map((p) => `\n${p}\n`).join('')}\n출처: ${src} · 정리: 요즘랭킹 편집부 · 기준일 ${l.date} · ${BASE}/lists/${l.slug}\n`;
}
