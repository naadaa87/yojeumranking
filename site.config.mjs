// 요즘랭킹 사이트 설정 — GitHub 화면에서 이 파일만 고쳐도 사이트 전체에 반영됩니다(고친 뒤 자동으로 다시 빌드돼요).
export const SITE = {
  name: '요즘랭킹',
  nameEn: 'YOJEUM RANKING',
  tagline: '요즘 뜨는 것, 순위로 확인하고 한 표 보태는 곳',
  description:
    '요즘랭킹은 트렌드·밈, 문화·콘텐츠, 먹거리, 디저트, 카페, 핫플·팝업의 순위를 검색 관심과 이용자 투표로 매겨 하루 세 번(아침·저녁·밤) 갱신하는 랭킹 플랫폼이에요. 순위표에는 광고를 넣지 않고, 산정 방식과 갱신 시각을 공개해요.',
  // 정식 도메인을 연결하면 적어 주세요. 예: 'https://yojeumranking.com'
  url: 'https://currentranking.today',
  email: 'spaceblank0100@gmail.com',
  // 운영자 정보(푸터·약관·개인정보 처리방침에 표시)
  operator: {
    company: '주식회사 블랭크',
    ceo: '최시준',
    bizNo: '161-86-03494',
    address: '서울특별시 강남구 영동대로 602, 6층 제트71(삼성동)',
  },
  // 검색 엔진 소유 확인 값(각 사이트에서 받은 content 값만 넣기)
  verify: { google: '0gfZOce1u2Xfx_KLFuDiLNapl3N_CA4vZnpGVF-vzqs', naver: '', bing: 'BB1935EA7E3DF89AE563A8741F8649C0', daum: '' },
  // IndexNow(네이버·빙 등에 새 주소 알림) 확인 키 — 공개돼도 되는 값
  indexNowKey: '0e44617c0e41b4c9947475bb1e59c662',
  // 정책 시행일
  policyDate: '2026년 12월 17일',
  // 하루 세 번 갱신 시각(한국 시간). wrangler.toml 의 crons 와 같게 맞춰 주세요.
  editions: [
    { id: 'am', label: '아침판', hour: 7 },
    { id: 'pm', label: '저녁판', hour: 18 },
    { id: 'night', label: '밤판', hour: 23 },
  ],
  // 쿠팡 파트너스 대가성 문구(랭킹몰 첫 부분에 고정)
  coupangNotice: '이 페이지의 링크는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.',
  // 색: 흰 바탕 + 보라 포인트 하나. 오름은 빨강, 내림은 파랑(국내 관례)
  color: { point: '#5B3DF5', up: '#E5484D', down: '#2F6FEB', paper: '#FFFFFF' },
};
