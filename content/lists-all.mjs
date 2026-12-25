// 한눈에 랭킹 전체 목록(빌드·스크립트 전용, Worker에서는 src/generated/lists.js 를 씀)
// 처음 24편은 content/lists.mjs, 날마다 발행하는 판은 content/editions/YYYY-MM-DD-am|pm.json (00은 첫 판처럼 정기 시각 밖에 낸 특별판)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { BASE_LISTS } from './lists.mjs';

export const LIST_CATS = [
  { id: 'now', name: '요즘 화제', emoji: '🔥' },
  { id: 'food', name: '먹거리', emoji: '🍜' },
  { id: 'culture', name: '문화·추억', emoji: '🎬' },
  { id: 'place', name: '여행·동네', emoji: '🧭' },
  { id: 'money', name: '돈·소비', emoji: '💸' },
  { id: 'sports', name: '스포츠', emoji: '🏅' },
  { id: 'life', name: '생활 상식', emoji: '🏠' },
  { id: 'world', name: '세계·과학', emoji: '🌍' },
  { id: 'nature', name: '동물·자연', emoji: '🐾' },
];

// 판마다 고르는 포인트 색. 바탕은 늘 흰색·연한 색. [기본, 진한 글자, 연한 칩, 아주 연한 바탕]
export const TONES = {
  violet: ['#5B3DF5', '#4527D9', '#EFEBFF', '#F7F5FF'],
  coral: ['#E8503A', '#B93622', '#FFE9E4', '#FFF6F4'],
  green: ['#12915A', '#0B6B41', '#DFF5EA', '#F3FBF7'],
  blue: ['#1F6FEB', '#134FAE', '#E2EDFF', '#F4F8FF'],
  amber: ['#C77700', '#8F5500', '#FFF0D4', '#FFFAF0'],
  pink: ['#D6337C', '#A3205B', '#FFE4F0', '#FFF5FA'],
  teal: ['#0B8A93', '#07646B', '#DCF4F5', '#F2FBFB'],
};
export const LAYOUTS = ['grid', 'bars', 'timeline'];
export const SLOTS = { '00': ['새벽', '02:00:00'], am: ['오전', '10:00:00'], pm: ['오후', '17:00:00'] };

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'editions');
export const ED_RE = /^(\d{4}-\d{2}-\d{2})-(00|am|pm)\.json$/;

export const EDITIONS = (fs.existsSync(DIR) ? fs.readdirSync(DIR) : [])
  .filter((f) => ED_RE.test(f)).sort().reverse()
  .map((f) => {
    const [, date, slot] = f.match(ED_RE);
    const ed = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
    return { ...ed, id: `${date}-${slot}`, date, slot, posts: ed.posts.map((p) => ({ tone: ed.tone || 'violet', ...p, date, slot, theme: ed.theme })) };
  });

const base = BASE_LISTS.map((l) => ({ ...l, date: '2026-12-25', slot: 'pm', base: true }));
export const LISTS = [...EDITIONS.flatMap((e) => e.posts), ...base]; // 최신이 앞
export const fullTitle = (l) => `${l.title} ${l.accent}`;
export const isoAt = (l) => `${l.date}T${l.base ? '19:00:00' : SLOTS[l.slot][1]}+09:00`;
