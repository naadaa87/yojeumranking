// 정적 페이지 공용 조각
import { esc, BASE } from './layout.mjs';

export const crumbs = (items) => `<nav class="crumbs" aria-label="현재 위치">${items.map(([h, l], i) => (i === items.length - 1 ? `<span aria-current="page">${esc(l)}</span>` : `<a href="${h}">${esc(l)}</a>`)).join('<span aria-hidden="true">›</span>')}</nav>`;
export const crumbLd = (items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([h, l], i) => ({ '@type': 'ListItem', position: i + 1, name: l, item: `${BASE}${h}` })) });
export const faqLd = (faq) => (faq && faq.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) } : null);
export const faqHtml = (faq) => (faq && faq.length ? `<section class="faq"><h2>자주 묻는 질문</h2>${faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</section>` : '');
export const answer = (t) => `<div class="answer"><b>짧게 답하면</b><p>${esc(t)}</p></div>`;
