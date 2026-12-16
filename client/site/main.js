// 요즘랭킹 사이트 묶음(site.js) 시작점
import { initMember } from './api.js';
import { initLogin, initJoin, initReset, initMe, initRank, initLevel } from './account.js';
import { initCommunity, initPost, initWrite, flushPostReward } from './community.js';
import { initTrack, initFeedback, initSitePage } from './yozm.js';
import { PLAYERS } from './play.js';
import { initLang } from './i18n.js';

const PAGES = { login: initLogin, join: initJoin, reset: initReset, me: initMe, members: initRank, level: initLevel, community: initCommunity, 'com-post': initPost, 'com-write': initWrite };

function boot() {
  const app = document.body.dataset.app || '';
  initMember();
  initTrack();
  initFeedback();
  initLang();
  try {
    if (PAGES[app]) PAGES[app]();
    else if (PLAYERS[app]) PLAYERS[app]();
    initSitePage(app);
    if (app === 'com-post') flushPostReward();
  } catch (e) {
    console.error(e);
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
