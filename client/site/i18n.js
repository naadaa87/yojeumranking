// 외국어 방문자 안내: 브라우저 언어가 한국어가 아니고 한국어 페이지에 처음 왔으면 해당 언어 홈을 한 번 알려 준다.
import { store } from './util.js';
const MSG = {
  en: ['This page is in Korean. See Korean trend rankings in English', 'Open'],
  zh: ['本页为韩语。查看中文版韩国流行榜单', '打开'],
  ja: ['このページは韓国語です。日本語の韓国トレンドランキングはこちら', '開く'],
};
export function initLang() {
  if (document.documentElement.lang !== 'ko' || store.get('yz.langnote')) return;
  const l = (navigator.language || '').slice(0, 2).toLowerCase();
  if (!MSG[l]) return;
  const alt = document.querySelector(`link[rel="alternate"][hreflang^="${l === 'zh' ? 'zh' : l}"]`);
  const bar = document.createElement('div');
  bar.className = 'lang-note';
  bar.innerHTML = `<span>${MSG[l][0]}</span><a class="btn sm" href="${alt ? alt.getAttribute('href') : `/${l}/`}">${MSG[l][1]}</a><button type="button" aria-label="close">×</button>`;
  bar.querySelector('button').onclick = () => { store.set('yz.langnote', 1); bar.remove(); };
  const top = document.querySelector('.top');
  if (top) top.after(bar);
}
