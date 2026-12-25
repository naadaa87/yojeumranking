// 배포 확인 뒤 검색엔진(IndexNow: 빙·네이버 등)에 새 주소를 알린다
//   node scripts/lists/ping.mjs 2026-12-26-am
import { execFileSync } from 'node:child_process';
import { EDITIONS } from '../../content/lists-all.mjs';
import { SITE } from '../../site.config.mjs';

const ed = EDITIONS.find((e) => e.id === process.argv[2]);
if (!ed) { console.error('판 id를 적어 주세요(예: 2026-12-26-am)'); process.exit(1); }
const base = SITE.url.replace(/\/$/, '');
const curl = (...a) => { try { return execFileSync('curl', ['-s', '-m', '20', '-o', '/dev/null', '-w', '%{http_code}', ...a]).toString(); } catch { return '000'; } };
const urls = ed.posts.map((p) => `${base}/lists/${p.slug}`);
const left = new Set([...urls, ...ed.posts.map((p) => `${base}/img/lists/${p.slug}-card.png`)]);
const end = Date.now() + 8 * 60000;
while (left.size && Date.now() < end) {
  for (const u of [...left]) if (curl(`${u}?cb=${Date.now()}`) === '200') left.delete(u);
  if (left.size) await new Promise((r) => setTimeout(r, 12000));
}
if (left.size) { console.log(`아직 안 열리는 주소 ${left.size}개:\n${[...left].join('\n')}`); process.exit(1); }
console.log(`배포 확인: ${urls.length}편 모두 열림`);
const body = JSON.stringify({ host: new URL(base).host, key: SITE.indexNowKey, keyLocation: `${base}/${SITE.indexNowKey}.txt`, urlList: [`${base}/lists`, `${base}/`, ...urls] });
console.log('IndexNow', curl('-X', 'POST', '-H', 'content-type: application/json; charset=utf-8', '--data-raw', body, 'https://api.indexnow.org/indexnow'));
