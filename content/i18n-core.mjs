// 언어 목록과 짝 페이지(hreflang) 규칙. 서버(사이트맵·순위 페이지)와 빌드가 같이 씁니다.
export const LANGS = {
  ko: { html: 'ko', label: '한국어', short: 'KO', home: '/', og: 'ko_KR' },
  en: { html: 'en', label: 'English', short: 'EN', home: '/en/', og: 'en_US' },
  zh: { html: 'zh-Hans', label: '简体中文', short: '中文', home: '/zh/', og: 'zh_CN' },
  ja: { html: 'ja', label: '日本語', short: '日本語', home: '/ja/', og: 'ja_JP' },
};
export const FOREIGN = ['en', 'zh', 'ja'];

// 한국어 경로 → 언어별 경로 묶음. 짝이 없으면 null.
export function altOf(path) {
  const m = path.match(/^\/(en|zh|ja)(\/.*)?$/);
  const base = m ? m[2] || '/' : path;
  const norm = base === '/' ? '/' : base.replace(/\/$/, '');
  const pairs = ['/', '/rank', '/about', '/k-trend'];
  const rk = norm.match(/^\/rank\/([a-z]+)\/([a-z0-9-]+)$/);
  const cat = norm.match(/^\/rank\/([a-z]+)$/);
  const item = norm.match(/^\/item\/([a-z0-9-]+)$/);
  if (norm === '/k-trend') return m ? { en: '/en/k-trend', zh: '/zh/k-trend', ja: '/ja/k-trend' } : null;
  if (pairs.includes(norm) || rk || cat || item) {
    const set = { ko: norm === '/k-trend' ? '/rank' : norm };
    for (const l of FOREIGN) set[l] = norm === '/' ? `/${l}/` : `/${l}${norm}`;
    return set;
  }
  return null;
}
