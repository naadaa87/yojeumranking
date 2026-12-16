// 운영사(주식회사 블랭크)가 함께 운영하는 서비스. 주소(url)가 비어 있으면 화면에 나오지 않습니다.
// 순위 페이지에는 주제가 맞을 때만, 순위표 아래 '운영사 서비스' 칸에 한두 곳만 보여 줍니다(검색 순위를 노린 링크 나열은 하지 않음).
// 관리 화면 → 패밀리에서 주소·문구를 바꾸면 이 파일보다 우선합니다.
export const FAMILY = [
  { id: 'dangchungjeon', name: '당충전', url: 'https://sweetboost.naadaa87.workers.dev', line: '케이크·디저트를 메뉴 단위로 정리한 디저트 순위·큐레이션', cta: '디저트 더 자세히 보기', cats: ['dessert', 'cafe'] },
  { id: 'nolda', name: '놀다(NOLDA)', url: 'https://noldalife.naadaa87.workers.dev', line: '모임·파티에서 바로 하는 웹 게임 69가지', cta: '모임 게임 바로 해 보기', cats: ['trend'] },
  { id: 'honplace', name: '혼플', url: 'https://honplace.com', line: '혼자 가기 좋은 카페·밥집·술집·전시 모음', cta: '혼자 가기 좋은 곳 보기', cats: ['cafe', 'hot', 'culture'] },
  { id: 'partyroom', name: '오늘의파티룸', url: '', line: '오늘·내일 비어 있는 파티룸 할인 모음', cta: '오늘 빈 파티룸 보기', cats: ['hot', 'food'] },
  { id: 'fleamap', name: '플리맵', url: '', line: '국내 플리마켓 달력과 지도', cta: '플리마켓 달력 보기', cats: ['hot'] },
];
