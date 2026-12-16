// 입력 정리와 금칙어 확인 — 닉네임, 우리끼리 퀴즈 문구 등에 쓴다.

const BAD = [
  '씨발', '시발', '씨빨', '시빨', '씨바', '시바새', 'ㅅㅂ', 'ㅆㅂ', 'ㅅㅃ',
  '병신', '븅신', '빙신', 'ㅂㅅ', '개새', '개세끼', '개색기', '개색끼',
  '좆', '존나', '졸라', 'ㅈㄴ', '썅', '지랄', 'ㅈㄹ',
  '미친놈', '미친년', '엠창', '느금', '니애미', '니미럴', '애미뒤',
  '꺼져', '닥쳐', '섹스', '야동', '강간', '창녀',
  '한남충', '김치녀', '된장녀', '틀딱', '짱깨', '쪽바리', '똥꼬충',
  'fuck', 'fuk', 'shit', 'bitch', 'porn', 'pussy', 'nigger', 'asshole',
];

export function cleanText(s, max = 100) {
  return String(s ?? '')
    .replace(/[\t\n\r\f\v]+/g, ' ')
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function normalize(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[\s.\-_~!@#$%^&*()+=[\]{}|\\:;"'<>,?/·ㆍ`]/g, '');
}

export function isBad(s) {
  const n = normalize(s);
  if (!n) return false;
  return BAD.some((w) => n.includes(w));
}

export function looksPersonal(s) {
  const t = String(s ?? '');
  return /\d{2,3}[\s.-]?\d{3,4}[\s.-]?\d{4}/.test(t) || /[\w.+-]+@[\w-]+\.[\w.]+/.test(t);
}

// 닉네임 검사. 문제가 있으면 안내 문구, 없으면 ''.
export function checkNick(nick) {
  const n = cleanText(nick, 20);
  const len = Array.from(n).length;
  if (len < 2) return '닉네임은 2자 이상으로 써 주세요.';
  if (len > 8) return '닉네임은 8자까지 쓸 수 있어요.';
  if (!/^[가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z0-9 _.\-]+$/.test(n)) return '닉네임은 한글·영문·숫자로만 써 주세요.';
  if (isBad(n)) return '쓸 수 없는 표현이 들어 있어요.';
  if (looksPersonal(n)) return '전화번호 같은 개인정보는 닉네임에 쓸 수 없어요.';
  return '';
}

export function clampInt(v, min, max, dflt) {
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, n));
}
