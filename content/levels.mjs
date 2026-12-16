// 요즘랭킹 회원 제도 — 점수 규칙, 등급, 뱃지, 오늘의 미션, 게시판 목록.
// 서버(점수 계산)와 화면(안내 페이지)이 같은 파일을 봅니다. 숫자를 고치면 양쪽에 함께 반영돼요.
// 점수는 등급·뱃지·회원 랭킹에만 쓰이고, 순위(요즘지수)에는 들어가지 않습니다. 돈·상품으로 바꿀 수 없어요.

export const LEVELS = [
  { lv: 1, name: '눈팅러', min: 0, desc: '구경하다 한 표 던지기 시작했어요' },
  { lv: 2, name: '투표러', min: 100, desc: '글쓰기·사진·예측 참여가 열려요' },
  { lv: 3, name: '단골 투표러', min: 500, desc: '후보 제안이 먼저 검토돼요' },
  { lv: 4, name: '유행 감별사', min: 1500, desc: '내 순위를 공개 게시할 수 있어요' },
  { lv: 5, name: '트렌드 헌터', min: 4000, desc: '제보가 먼저 검토되고 프로필 테두리가 생겨요' },
  { lv: 6, name: '랭킹 메이커', min: 10000, desc: '양자택일 문제를 제안할 수 있어요' },
  { lv: 7, name: '유행 선구자', min: 25000, desc: '큐레이터에 지원할 수 있어요' },
  { lv: 8, name: '전설의 랭커', min: 60000, desc: '명예의 전당에 이름이 올라가요' },
];

export function levelOf(points) {
  let cur = LEVELS[0];
  for (const l of LEVELS) if (points >= l.min) cur = l;
  const next = LEVELS.find((l) => l.lv === cur.lv + 1) || null;
  return { lv: cur.lv, name: cur.name, min: cur.min, next: next ? { lv: next.lv, name: next.name, min: next.min } : null };
}
// 등급마다 열리는 기능(서버가 확인)
export const PERKS = { post: 2, photo: 2, predict: 1, myrankPublic: 4, suggestPoll: 6 };

// 점수 규칙. cap = 하루에 점수를 받는 횟수 한도(0이면 한도 없음)
export const RULES = {
  join: { pts: 50, cap: 0, label: '가입 축하', how: '처음 가입했을 때 한 번' },
  profile: { pts: 30, cap: 0, label: '프로필 완성', how: '한 줄 소개를 적었을 때 한 번' },
  attend: { pts: 10, cap: 1, label: '출석', how: '하루 한 번, 로그인한 채로 들어오면 자동으로' },
  streak7: { pts: 30, cap: 0, label: '7일 연속 출석', how: '연속 출석이 7일, 14일, 21일…이 될 때마다' },
  streak30: { pts: 150, cap: 0, label: '30일 연속 출석', how: '연속 출석이 30일이 될 때마다' },
  vote: { pts: 5, cap: 10, label: '순위 투표', how: '순위에 한 표를 줄 때. 같은 순위는 하루 한 번' },
  poll: { pts: 5, cap: 1, label: '오늘의 양자택일', how: '오늘의 양자택일에 답할 때' },
  note: { pts: 10, cap: 5, label: '한줄평', how: '순위 항목에 한줄평을 남길 때' },
  post: { pts: 20, cap: 3, label: '글 쓰기', how: '커뮤니티에 글을 쓸 때' },
  comment: { pts: 5, cap: 10, label: '댓글 쓰기', how: '댓글을 달 때' },
  liked: { pts: 2, cap: 25, label: '공감 받기', how: '내 글·한줄평에 공감이 달릴 때(하루 50점까지)' },
  play: { pts: 5, cap: 5, label: '놀이 참여', how: '월드컵·테스트·내 순위 만들기 같은 놀이를 끝낼 때. 같은 놀이는 하루 한 번' },
  predict: { pts: 5, cap: 6, label: '1위 맞히기 참여', how: '다음 주 1위 예측에 참여할 때' },
  predict_hit: { pts: 50, cap: 0, label: '예측 적중', how: '예측한 항목이 실제로 월요일 아침판 1위가 됐을 때' },
  submit: { pts: 10, cap: 3, label: '유행 제보', how: '제보센터에 유행을 제보할 때(이메일 확인 후)' },
  adopt: { pts: 100, cap: 0, label: '제보 채택', how: '내 제보가 순위 후보로 채택됐을 때' },
  top10: { pts: 300, cap: 0, label: '제보 항목 TOP 10', how: '내가 처음 제보한 항목이 순위 10위 안에 들었을 때' },
  report_ok: { pts: 10, cap: 5, label: '신고 인정', how: '내 신고가 운영자 확인으로 인정됐을 때' },
  mission: { pts: 10, cap: 3, label: '오늘의 미션', how: '미션 하나를 끝낼 때마다' },
  mission_all: { pts: 20, cap: 1, label: '미션 올클리어', how: '오늘의 미션 세 개를 모두 끝냈을 때' },
};
// 선구안 랭킹에 더하는 점수 종류
export const SCOUT_KINDS = ['predict_hit', 'adopt', 'top10'];

// 오늘의 미션: 첫 칸은 늘 출석, 나머지 두 칸은 날짜에 따라 바뀝니다.
export const MISSIONS = {
  attend: { label: '출석하기', kind: 'attend', need: 1 },
  vote3: { label: '순위 3개에 투표하기', kind: 'vote', need: 3, href: '/rank' },
  vote5: { label: '순위 5개에 투표하기', kind: 'vote', need: 5, href: '/rank' },
  poll: { label: '오늘의 양자택일 고르기', kind: 'poll', need: 1, href: '/play/poll' },
  note1: { label: '한줄평 1개 남기기', kind: 'note', need: 1, href: '/rank' },
  play1: { label: '놀이 하나 끝까지 하기', kind: 'play', need: 1, href: '/play' },
  predict1: { label: '다음 주 1위 맞히기 참여', kind: 'predict', need: 1, href: '/play/predict' },
  comment1: { label: '댓글 1개 남기기', kind: 'comment', need: 1, href: '/community' },
  like1: { label: '마음에 드는 글에 공감 누르기', kind: 'like', need: 1, href: '/community' },
};
const ROTATE = ['vote3', 'poll', 'note1', 'play1', 'vote5', 'predict1', 'comment1', 'like1'];
export function missionsOf(day) {
  const n = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86400000);
  const a = ROTATE[n % ROTATE.length];
  let b = ROTATE[(n * 3 + 2) % ROTATE.length];
  if (b === a || MISSIONS[b].kind === MISSIONS[a].kind) b = ROTATE[(ROTATE.indexOf(a) + 3) % ROTATE.length];
  if (b === a || MISSIONS[b].kind === MISSIONS[a].kind) b = 'poll';
  return ['attend', a, b];
}

// 뱃지. tier: 1 동 · 2 은 · 3 금. icon 은 사이트 아이콘 이름.
export const BADGES = [
  { id: 'hello', name: '첫 표', desc: '요즘랭킹에 가입했어요', pts: 20, tier: 1, icon: 'star', group: '시작' },
  { id: 'firstnote', name: '첫 한마디', desc: '첫 한줄평을 남겼어요', pts: 10, tier: 1, icon: 'chat', group: '시작' },
  { id: 'post1', name: '첫 글', desc: '커뮤니티에 첫 글을 썼어요', pts: 20, tier: 1, icon: 'pen', group: '시작' },
  { id: 'profile', name: '프로필 완성', desc: '한 줄 소개를 적었어요', pts: 10, tier: 1, icon: 'user', group: '시작' },
  { id: 'streak7', name: '일주일 개근', desc: '7일 연속 출석', pts: 50, tier: 1, icon: 'flame', group: '꾸준함' },
  { id: 'streak30', name: '한 달 개근', desc: '30일 연속 출석', pts: 200, tier: 2, icon: 'flame', group: '꾸준함' },
  { id: 'streak100', name: '백일 개근', desc: '100일 연속 출석', pts: 500, tier: 3, icon: 'flame', group: '꾸준함' },
  { id: 'vote100', name: '백 표', desc: '순위 투표 100번', pts: 50, tier: 1, icon: 'score', group: '투표' },
  { id: 'vote1000', name: '천 표', desc: '순위 투표 1,000번', pts: 300, tier: 3, icon: 'score', group: '투표' },
  { id: 'allcats', name: '전 분야 투표', desc: '여섯 분야 순위에 모두 투표했어요', pts: 60, tier: 2, icon: 'grid', group: '투표' },
  { id: 'scout1', name: '발굴 1호', desc: '내 제보가 처음 후보로 채택됐어요', pts: 50, tier: 2, icon: 'search', group: '선구안' },
  { id: 'scout5', name: '발굴 장인', desc: '제보가 5번 채택됐어요', pts: 200, tier: 3, icon: 'search', group: '선구안' },
  { id: 'oracle', name: '족집게', desc: '다음 주 1위를 맞혔어요', pts: 50, tier: 2, icon: 'crown', group: '선구안' },
  { id: 'oracle3', name: '3주 연속 족집게', desc: '3주 연속 1위를 맞혔어요', pts: 300, tier: 3, icon: 'crown', group: '선구안' },
  { id: 'fan-trend', name: '트렌드 덕후', desc: '트렌드·밈 순위에 100번 투표', pts: 60, tier: 2, icon: 'bolt', group: '분야 덕후' },
  { id: 'fan-culture', name: '문화 덕후', desc: '문화·콘텐츠 순위에 100번 투표', pts: 60, tier: 2, icon: 'tv', group: '분야 덕후' },
  { id: 'fan-food', name: '먹거리 덕후', desc: '먹거리 순위에 100번 투표', pts: 60, tier: 2, icon: 'store', group: '분야 덕후' },
  { id: 'fan-dessert', name: '디저트 덕후', desc: '디저트 순위에 100번 투표', pts: 60, tier: 2, icon: 'cake', group: '분야 덕후' },
  { id: 'fan-cafe', name: '카페 덕후', desc: '카페 순위에 100번 투표', pts: 60, tier: 2, icon: 'cup', group: '분야 덕후' },
  { id: 'fan-hot', name: '핫플 덕후', desc: '핫플·팝업 순위에 100번 투표', pts: 60, tier: 2, icon: 'pin', group: '분야 덕후' },
  { id: 'cup1', name: '월드컵 개최국', desc: '유행 월드컵에서 우승을 뽑았어요', pts: 20, tier: 1, icon: 'crown', group: '놀이' },
  { id: 'tested', name: '나를 알다', desc: '유행 민감도 테스트를 끝냈어요', pts: 20, tier: 1, icon: 'sliders', group: '놀이' },
  { id: 'myrank', name: '내 순위 메이커', desc: '내 순위를 처음 만들었어요', pts: 20, tier: 1, icon: 'order', group: '놀이' },
  { id: 'play4', name: '놀 줄 아는 사람', desc: '놀이 4가지를 해 봤어요', pts: 40, tier: 2, icon: 'dice', group: '놀이' },
  { id: 'liked50', name: '공감 부자', desc: '공감을 50번 받았어요', pts: 100, tier: 2, icon: 'heart', group: '커뮤니티' },
  { id: 'cmt50', name: '리액션 장인', desc: '댓글 50개를 달았어요', pts: 100, tier: 2, icon: 'chat', group: '커뮤니티' },
  { id: 'note30', name: '한줄평 단골', desc: '한줄평 30개를 남겼어요', pts: 80, tier: 2, icon: 'pen', group: '커뮤니티' },
  { id: 'opener', name: '오픈 멤버', desc: '요즘랭킹이 문을 연 2026년 12월에 가입했어요', pts: 30, tier: 2, icon: 'ticket', group: '시즌' },
  { id: 'yearend', name: '연말 결산 참여', desc: '2026 올해의 디저트 결산 투표에 참여했어요', pts: 20, tier: 1, icon: 'cal', group: '시즌' },
  { id: 'night', name: '밤판 단골', desc: '밤 11시~새벽 2시에 투표했어요', pts: 20, tier: 1, icon: 'moon', group: '시즌' },
  { id: 'mission10', name: '미션 클리어', desc: '오늘의 미션을 10번 올클리어했어요', pts: 80, tier: 2, icon: 'star', group: '꾸준함' },
  { id: 'bughunter', name: '버그 사냥꾼', desc: '운영자가 고마운 제보에 직접 드린 뱃지', pts: 50, tier: 2, icon: 'refresh', group: '특별' },
  { id: 'pick', name: '운영진 선정', desc: '운영진이 선정한 회원', pts: 100, tier: 3, icon: 'star', group: '특별' },
];
export const badgeById = Object.fromEntries(BADGES.map((b) => [b.id, b]));

// 게시판(한줄평은 순위 항목 안에 따로 있어요)
export const BOARDS = [
  { id: 'notice', name: '공지·운영 이야기', desc: '기준 변경, 결산, 운영 소식', admin: true },
  { id: 'free', name: '자유 수다', desc: '요즘 유행 이야기 아무거나' },
  { id: 'review', name: '먹어봤어요·가봤어요', desc: '직접 먹고 가 본 후기와 인증 사진', minLv: 2 },
  { id: 'where', name: '이거 어디서 사요', desc: '파는 곳, 하는 곳 묻고 답하기' },
  { id: 'talk', name: '분야별 토크', desc: '먹거리·디저트·카페·문화·핫플·트렌드 이야기' },
  { id: 'brand', name: '사장님·브랜드 라운지', desc: '업체 관계자의 소식. 글마다 ‘관계자’로 표시돼요', minLv: 2 },
  { id: 'ask', name: '건의·버그 제보', desc: '불편한 점, 바라는 점' },
];
export const boardById = Object.fromEntries(BOARDS.map((b) => [b.id, b]));

// 기록 놀이(지금은 유행어 퀴즈 하나)
export const SOLO = [{ id: 'wordquiz', name: '유행어 퀴즈', unit: '점', better: 'high', min: 0, max: 100, fmt: 'pt' }];
export const soloById = Object.fromEntries(SOLO.map((s) => [s.id, s]));
export function fmtScore(id, v) {
  const s = soloById[id];
  if (!s || v == null) return '-';
  return `${v}${s.unit}`;
}

// 점수를 주는 놀이
export const PLAYS = {
  worldcup: { name: '유행 월드컵', k: 'play' },
  test: { name: '유행 민감도 테스트', k: 'play' },
  myrank: { name: '내 순위 만들기', k: 'play' },
  wordquiz: { name: '유행어 퀴즈', k: 'play' },
  pick: { name: '오늘 뭐 먹지·어디 가지', k: 'play' },
  bingo: { name: '이번 달 유행 빙고', k: 'play' },
};

// 프로필 색(아바타)
export const AV_COLORS = ['#5b3df5', '#1f2330', '#e5484d', '#2f6feb', '#12a150', '#f59f00', '#d6409f', '#0ea5b7', '#6b7079', '#b45309', '#0f766e', '#7c3aed'];
