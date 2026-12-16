// 회원(로그인·내 것·회원 랭킹·등급 안내)과 커뮤니티 페이지
import { esc, icon, sitePage } from './layout.mjs';
import { SITE } from '../../site.config.mjs';
import { ITEMS } from '../../content/rankings.mjs';
import { LEVELS, RULES, BADGES, BOARDS, MISSIONS } from '../../content/levels.mjs';
import { crumbs, crumbLd, faqLd, faqHtml, answer } from './parts.mjs';

const itemOptions = () => ITEMS.map((m) => [m.s, m.n]);
const authShell = (path, title, app) => ({
  path,
  html: sitePage({ path, title, desc: title, active: 'me', app, noindex: true, body: `<div class="wrap narrow"><div class="auth-box" id="auth" data-email="${esc(SITE.email)}"><p class="muted">불러오는 중이에요…</p></div></div>` }),
});

function levelPage() {
  const items = [['/', '홈'], ['/level', '등급·점수·뱃지']];
  const groups = [...new Set(BADGES.map((b) => b.group))];
  const order = ['attend', 'streak7', 'streak30', 'vote', 'poll', 'note', 'post', 'comment', 'liked', 'play', 'predict', 'predict_hit', 'submit', 'adopt', 'top10', 'report_ok', 'mission', 'mission_all', 'profile', 'join'];
  const faq = [
    { q: '점수로 무엇을 할 수 있나요?', a: '점수는 등급과 회원 랭킹, 뱃지에만 쓰여요. 돈이나 상품, 할인으로 바꿀 수 없고 다른 사람에게 줄 수도 없어요.' },
    { q: '등급이 높으면 내 표가 더 세게 들어가나요?', a: '아니요. 회원 표는 등급과 관계없이 2표, 비회원 표는 1표로 셉니다. 등급은 글쓰기·사진·내 순위 공개 같은 기능이 열리는 데만 쓰여요.' },
    { q: '선구안 점수는 무엇인가요?', a: '남보다 먼저 알아본 것에 주는 점수예요. 내 제보가 순위 후보로 채택되면 +100점, 그 항목이 10위 안에 들면 +300점, 다음 주 1위를 맞히면 +50점이에요. 선구안 랭킹은 이 점수만 따로 모아 매겨요.' },
    { q: '주간 랭킹은 언제 새로 시작하나요?', a: '매주 월요일 0시(한국 시간)에 새로 시작해요. 누적 랭킹은 가입한 뒤로 모은 점수로 정해요.' },
  ];
  const body = `<div class="wrap mid">${crumbs(items)}
<article class="doc">
  <header class="page-h"><h1>등급·점수·뱃지</h1><p class="lead">투표하고, 한줄평 남기고, 먼저 알아볼수록 올라가요. 요즘랭킹에서 점수를 받는 방법과 등급, 뱃지를 한 번에 정리했어요.</p></header>
  <div class="rank-me" id="lv-me" style="margin:14px 0"><span>로그인하면 내 등급이 여기에 나와요.</span><a class="btn sm red" href="/login?next=/level">로그인</a></div>
  ${answer(`로그인한 채로 출석하고, 순위에 투표하고, 한줄평과 글을 쓰고, 놀이를 하면 점수를 받아요. 누적 점수에 따라 ‘눈팅러’부터 ‘전설의 랭커’까지 여덟 등급이 있고, 뱃지 ${BADGES.length}개를 모을 수 있어요. 점수는 순위 계산에 들어가지 않고, 돈이나 상품과도 바꿀 수 없어요.`)}
  <h2 id="points">점수 받는 법</h2>
  <div class="tbl"><table><thead><tr><th>활동</th><th>점수</th><th>하루 한도</th><th>조건</th></tr></thead><tbody>
  ${order.map((k) => `<tr><td>${esc(RULES[k].label)}</td><td><b>+${RULES[k].pts}</b></td><td>${RULES[k].cap ? `${RULES[k].cap}번` : '-'}</td><td>${esc(RULES[k].how)}</td></tr>`).join('')}
  <tr><td>뱃지 받기</td><td><b>+10~500</b></td><td>-</td><td>뱃지를 처음 받을 때 한 번</td></tr>
  </tbody></table></div>
  <p>하루 한도를 넘겨도 투표와 글쓰기는 계속할 수 있어요. 점수만 더 쌓이지 않아요.</p>
  <h2 id="mission">오늘의 미션</h2>
  <p>매일 미션 세 개가 나와요. 첫 번째는 늘 출석이고, 나머지 둘은 날마다 바뀌어요. 하나를 끝낼 때마다 ${RULES.mission.pts}점, 세 개를 모두 끝내면 ${RULES.mission_all.pts}점을 더 받아요.</p>
  <ul class="tips">${Object.values(MISSIONS).map((m) => `<li>${esc(m.label)}</li>`).join('')}</ul>
  <h2 id="levels">등급 여덟 단계</h2>
  <ol class="lv-list">${LEVELS.map((l) => `<li data-lv="${l.lv}"><span class="lvtag lv${l.lv}">Lv.${l.lv}</span><b>${esc(l.name)}</b><span>${esc(l.desc)}</span><em>${l.min.toLocaleString()}점부터</em></li>`).join('')}</ol>
  <h2 id="badges">뱃지 ${BADGES.length}개</h2>
  ${groups.map((g) => `<h3>${esc(g)}</h3><ul class="badge-list">${BADGES.filter((b) => b.group === g).map((b) => `<li><span class="badge t${b.tier}">${icon(b.icon)}</span><span><b>${esc(b.name)}</b><small>${esc(b.desc)}</small></span><em>+${b.pts}</em></li>`).join('')}</ul>`).join('')}
  <h2 id="fair">공정하게 겨루기 위한 약속</h2>
  <ul class="tips"><li>프로그램으로 한 투표, 여러 계정으로 한 투표, 도배로 받은 점수는 운영자가 지울 수 있어요.</li><li>같은 곳에서 표가 몰리면 확인할 때까지 계산에서 빼 둬요.</li><li>회원 랭킹은 재미로 겨루는 것이고, 상금·상품은 없어요.</li></ul>
  ${faqHtml(faq)}
</article></div>`;
  return { path: '/level', html: sitePage({ path: '/level', title: '등급·점수·뱃지 안내', desc: `요즘랭킹에서 점수를 받는 방법, 여덟 단계 등급, 뱃지 ${BADGES.length}개, 오늘의 미션과 회원 랭킹 기준을 정리했어요.`, body, active: '', app: 'level', jsonld: [crumbLd(items), faqLd(faq)] }) };
}

export function memberPages() {
  const me = { path: '/me', html: sitePage({ path: '/me', title: '내 것', desc: '내 등급, 점수, 뱃지, 저장한 항목', active: 'me', app: 'me', noindex: true, body: `<div class="wrap narrow me-wrap" id="me"><p class="muted" style="padding:40px 0">불러오는 중이에요…</p></div>` }) };
  const li = [['/', '홈'], ['/members', '회원 랭킹']];
  const members = { path: '/members', html: sitePage({ path: '/members', title: '회원 랭킹 — 이번 주 점수·선구안 순위', desc: '요즘랭킹 회원들의 이번 주·최근 30일·누적 점수 순위와, 먼저 알아본 사람을 가리는 선구안 순위.', active: '', app: 'members', jsonld: [crumbLd(li)], body: `<div class="wrap narrow">${crumbs(li)}<div class="sec-h" style="margin-top:12px"><div><h1>회원 랭킹</h1><p>투표하고, 한줄평 남기고, 먼저 알아볼수록 점수가 쌓여요. 상금이나 상품은 없어요.</p></div><a class="more" href="/level">점수 받는 법 ›</a></div><div id="rank"><p class="muted">불러오는 중이에요…</p></div></div>` }) };
  const ci = [['/', '홈'], ['/community', '커뮤니티']];
  const list = {
    path: '/community',
    html: sitePage({
      path: '/community', title: '커뮤니티 — 요즘 유행 수다와 후기', desc: '요즘 뜨는 밈·디저트·카페·팝업 이야기, 먹어 본·가 본 후기, 파는 곳 묻기를 나누는 요즘랭킹 커뮤니티.', active: 'community', app: 'community', data: { games: itemOptions() }, jsonld: [crumbLd(ci)],
      body: `<div class="wrap mid">${crumbs(ci)}<div class="sec-h" style="margin-top:12px"><div><h1>커뮤니티</h1></div></div>
<div class="ad-slot" data-ad="A-06" hidden></div>
<div id="com"><p class="muted">불러오는 중이에요…</p></div>
<section class="com-rules"><h2>커뮤니티 약속</h2><ul><li><b>겪은 대로 쓰기</b><span>직접 먹어 보고 가 본 경험을 적어 주세요. 대가를 받았다면 밝혀 주세요.</span></li><li><b>서로 존중하기</b><span>욕설, 비방, 차별하는 말은 가려져요.</span></li><li><b>연락처 올리지 않기</b><span>전화번호·이메일·메신저 아이디는 올릴 수 없어요.</span></li><li><b>홍보는 라운지에서</b><span>업체 관계자 글은 ‘사장님·브랜드 라운지’에 ‘관계자’로 써 주세요. 신상 알리기는 <a href="/submit">제보센터</a>가 더 빨라요.</span></li></ul><p class="hint">게시판은 ${BOARDS.map((b) => b.name).join(', ')}로 나뉘어 있어요. 순위 항목마다 있는 한줄평도 함께 이용해 주세요.</p></section></div>`,
    }),
  };
  const write = { path: '/community/write', html: sitePage({ path: '/community/write', title: '글쓰기', desc: '커뮤니티 글쓰기', active: 'community', app: 'com-write', noindex: true, data: { games: itemOptions() }, body: `<div class="wrap narrow"><div class="write-box" id="com-write"><p class="muted">불러오는 중이에요…</p></div></div>` }) };
  const post = { path: '/community/post', html: sitePage({ path: '/community/post', title: '커뮤니티', desc: '요즘랭킹 커뮤니티 글', active: 'community', app: 'com-post', noindex: true, data: { games: itemOptions() }, body: `<div class="wrap narrow"><div id="com-post" class="post-wrap"><p class="muted" style="padding:40px 0">불러오는 중이에요…</p></div></div>` }) };
  return [authShell('/login', '로그인', 'login'), authShell('/join', '회원가입', 'join'), authShell('/reset', '비밀번호 다시 정하기', 'reset'), me, members, levelPage(), list, write, post];
}
export const memberIndexable = () => ['/members', '/level', '/community'];
