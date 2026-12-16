// 당충전 사이트 공용 도구
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
export const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const store = {
  get(k, d = null) {
    try {
      const v = localStorage.getItem(k);
      return v == null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  },
};

export function pageData() {
  const el = document.getElementById('page-data');
  if (!el) return {};
  try {
    return JSON.parse(el.textContent);
  } catch {
    return {};
  }
}

// 암호학적 난수(공평한 뽑기)
export function rand(n) {
  if (n <= 1) return 0;
  const buf = new Uint32Array(1);
  const lim = Math.floor(0xffffffff / n) * n;
  let x;
  do {
    crypto.getRandomValues(buf);
    x = buf[0];
  } while (x >= lim);
  return x % n;
}
export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const pick = (arr) => arr[rand(arr.length)];

let toastTimer = 0;
export function toast(msg, ms = 2200) {
  let el = document.querySelector('.pan-toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'pan-toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), ms);
}

// 이용 통계(개인 정보 없이 날짜별 횟수만)
const sent = new Set();
export function log(key) {
  if (!/^[a-z0-9:_\-]{2,48}$/.test(key) || sent.has(key)) return;
  sent.add(key);
  try {
    const body = JSON.stringify({ k: key });
    if (navigator.sendBeacon) navigator.sendBeacon('/api/ev', new Blob([body], { type: 'application/json' }));
    else fetch('/api/ev', { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => {});
  } catch {}
}

export function buzz(p = 30) {
  try {
    if (navigator.vibrate) navigator.vibrate(p);
  } catch {}
}

// 짧은 효과음
let ac = null;
export function beep(freq = 660, ms = 120, type = 'sine', vol = 0.15) {
  if (store.get('pan.mute', false)) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + ms / 1000);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + ms / 1000 + 0.02);
  } catch {}
}
export function fanfare() {
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 140, 'triangle', 0.18), i * 110));
}

// 화면 꺼짐 막기(게임 중)
let lock = null;
export async function keepAwake() {
  try {
    if ('wakeLock' in navigator && !lock) {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => (lock = null));
    }
  } catch {}
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && lock === null && document.body && document.body.dataset.awake) keepAwake();
});

// 바닥 시트
export function sheet(html, { onClose } = {}) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  const close = (v) => {
    bg.remove();
    document.removeEventListener('keydown', onKey);
    if (onClose) onClose(v);
  };
  const onKey = (e) => e.key === 'Escape' && close(null);
  bg.addEventListener('click', (e) => {
    if (e.target === bg) close(null);
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(bg);
  const first = bg.querySelector('button, input, a');
  if (first) first.focus({ preventScroll: true });
  return { el: bg.firstElementChild, close };
}

export function seg(el, onChange) {
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-v]');
    if (!b) return;
    el.querySelectorAll('button[data-v]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (onChange) onChange(b.dataset.v);
  });
  return () => {
    const on = el.querySelector('button[aria-pressed="true"]');
    return on ? on.dataset.v : null;
  };
}

export const lines = (text, max = 30) =>
  String(text || '')
    .split(/\n|,/)
    .map((x) => x.trim().slice(0, 24))
    .filter(Boolean)
    .slice(0, max);
