#!/usr/bin/env python3
"""한눈에 랭킹 카드 이미지 만들기 (Pillow + Noto Sans CJK KR + Noto Color Emoji)

  python3 scripts/lists/cards.py            이미지가 없는 게시물만 만들기
  python3 scripts/lists/cards.py 슬러그 …   그 게시물만 다시 만들기
  python3 scripts/lists/cards.py --all      전부 다시 만들기

결과: public/img/lists/{슬러그}-og.png(1200x630), {슬러그}-card.png(1080x1350)
"""
import json, sys, math, os, subprocess
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'img', 'lists')
os.makedirs(OUT, exist_ok=True)
DATA = json.loads(subprocess.check_output(['node', '--input-type=module', '-e',
    "import {LISTS,TONES} from './content/lists-all.mjs';process.stdout.write(JSON.stringify({LISTS,TONES}))"], cwd=ROOT))
LISTS, TONES = DATA['LISTS'], DATA['TONES']
args = sys.argv[1:]

INK = (22, 22, 29); INK2 = (68, 70, 90); MUTED = (122, 124, 140); LINE = (233, 233, 240); WHITE = (255, 255, 255)
VIOLET = (91, 61, 245)
PT = PTD = PTT = PTT2 = None
def rgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
def set_tone(name):
    global PT, PTD, PTT, PTT2
    PT, PTD, PTT, PTT2 = [rgb(h) for h in TONES.get(name or 'violet', TONES['violet'])]
def save(im, path):
    im.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(path)

FB = '/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc'
FBo = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
FE = '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf'
_fc = {}
def F(path, size):
    k = (path, size)
    if k not in _fc: _fc[k] = ImageFont.truetype(path, size, index=1 if path.endswith('ttc') else 0)
    return _fc[k]
EMO = ImageFont.truetype(FE, 109)

def tw(d, t, f): return d.textlength(t, font=f)
def fit(d, t, path, size, maxw, minsize=14):
    while size > minsize and tw(d, t, F(path, size)) > maxw: size -= 1
    return F(path, size)

def emoji(im, ch, cx, cy, size):
    if not ch or ch.isdigit(): return
    tmp = Image.new('RGBA', (160, 160), (0, 0, 0, 0))
    ImageDraw.Draw(tmp).text((10, 10), ch, font=EMO, embedded_color=True)
    bb = tmp.getbbox()
    if not bb: return
    tmp = tmp.crop(bb)
    s = size / max(tmp.size)
    tmp = tmp.resize((max(1, int(tmp.width * s)), max(1, int(tmp.height * s))), Image.LANCZOS)
    im.paste(tmp, (int(cx - tmp.width / 2), int(cy - tmp.height / 2)), tmp)

def mark(size):
    S = size * 4
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    w = S; bw = w * 0.26; gap = (w - 3 * bw) / 2; r = bw * 0.3
    for i, (h, c) in enumerate([(0.55, (185, 172, 255)), (1.0, VIOLET), (0.75, (138, 115, 255))]):
        x = i * (bw + gap); d.rounded_rectangle([x, w - w * h, x + bw, w], radius=r, fill=c)
    return im.resize((size, size), Image.LANCZOS)

def wrap(d, text, f, maxw):
    out, line = [], ''
    for word in text.split(' '):
        t = (line + ' ' + word).strip()
        if tw(d, t, f) <= maxw: line = t
        else:
            if line: out.append(line)
            line = word
    if line: out.append(line)
    return out

def pill(d, cx, y, text, f, center=True):
    w = tw(d, text, f) + 36; h = f.size + 22
    x = cx - w / 2 if center else cx
    d.rounded_rectangle([x, y, x + w, y + h], radius=h / 2, fill=PTT)
    d.text((x + 18, y + h / 2), text, font=f, fill=PTD, anchor='lm')
    return h

def cell(im, d, box, it, idx, compact):
    x0, y0, x1, y1 = box
    name, val, note, emo = it[:4]
    d.rounded_rectangle(box, radius=18, fill=WHITE, outline=LINE, width=2)
    num = emo if (emo or '').isdigit() else str(idx + 1)
    d.text((x0 + 14, y0 + 10), num, font=F(FB, 22), fill=PT if idx < 3 else MUTED)
    w = x1 - x0; h = y1 - y0; cx = (x0 + x1) / 2
    has_emo = emo and not emo.isdigit()
    show_note = note and not compact and h >= 138
    # 넓은 칸은 설명을 값 옆에 붙여 줄 수를 줄인다
    if note and val and w > 400 and h < 175 and tw(d, f'{val} · {note}', F(FB, 24)) < w - 40:
        val, show_note = f'{val} · {note}', False
    parts = []
    if has_emo: parts.append(('e', min(56, h * 0.3)))
    parts.append(('n', None));
    if val: parts.append(('v', None))
    if show_note: parts.append(('t', None))
    fn = fit(d, name, FB, 34 if not compact else 30, w - 26, 16)
    fv = fit(d, val or '', FB, 28 if not compact else 24, w - 22, 14) if val else None
    ft = fit(d, note or '', FBo, 20, w - 20, 13) if show_note else None
    heights = []
    for k, sz in parts:
        heights.append(sz if k == 'e' else (fn.size * 1.2 if k == 'n' else fv.size * 1.25 if k == 'v' else ft.size * 1.3))
    total = sum(heights) + 6 * (len(parts) - 1)
    if total > h - 18:  # 칸을 넘치면 비율대로 줄인다
        k0 = (h - 18) / total
        fn = F(FB, max(13, int(fn.size * k0)))
        if val: fv = F(FB, max(12, int(fv.size * k0)))
        if show_note: ft = F(FBo, max(11, int(ft.size * k0)))
        parts = [(k, sz * k0 if sz else sz) for k, sz in parts]
        heights = [x * k0 for x in heights]; total = sum(heights) + 6 * (len(parts) - 1)
    y = y0 + (h - total) / 2 + (2 if has_emo else 4)
    for (k, sz), hh in zip(parts, heights):
        if k == 'e': emoji(im, emo, cx, y + sz / 2, sz)
        elif k == 'n': d.text((cx, y + hh / 2), name, font=fn, fill=INK, anchor='mm')
        elif k == 'v': d.text((cx, y + hh / 2), val, font=fv, fill=PTD, anchor='mm')
        else: d.text((cx, y + hh / 2), note, font=ft, fill=MUTED, anchor='mm')
        y += hh + 6

def bars(im, d, box, items, small=False):
    x0, y0, x1, y1 = box; n = len(items); gap = 10
    h = min(118 if not small else 84, (y1 - y0 - gap * (n - 1)) / n)
    y = y0 + ((y1 - y0) - (h * n + gap * (n - 1))) / 2
    top = max(it[4] for it in items)
    vmax = (x1 - x0) * 0.34
    for i, it in enumerate(items):
        name, val, note, emo = it[:4]
        d.rounded_rectangle([x0, y, x1, y + h], radius=14, fill=WHITE, outline=LINE, width=2)
        d.text((x0 + 34, y + h / 2), str(i + 1), font=F(FB, 30 if not small else 22), fill=PT if i < 3 else MUTED, anchor='mm')
        tx = x0 + 70
        if emo: emoji(im, emo, tx + 18, y + h / 2, min(38, h * 0.5)); tx += 50
        fv = fit(d, val, FB, 30 if not small else 21, vmax, 14); vw = tw(d, val, fv)
        d.text((x1 - 22, y + h / 2), val, font=fv, fill=PTD, anchor='rm')
        bw = x1 - 22 - vw - 22 - tx
        fn = fit(d, name, FB, min(31, int(h * 0.36)) if not small else 21, bw, 13)
        ty = y + h * 0.36
        d.text((tx, ty), name, font=fn, fill=INK, anchor='lm')
        nw = tw(d, name, fn)
        if note and not small and tw(d, note, F(FBo, 19)) < bw - nw - 16:
            d.text((tx + nw + 14, ty + 2), note, font=F(FBo, 19), fill=MUTED, anchor='lm')
        by = y + h * 0.7; bh = max(6, h * 0.11)
        d.rounded_rectangle([tx, by - bh / 2, tx + bw, by + bh / 2], radius=bh / 2, fill=PTT)
        d.rounded_rectangle([tx, by - bh / 2, tx + max(bh, bw * it[4] / top), by + bh / 2], radius=bh / 2, fill=PT)
        y += h + gap

def times(im, d, box, items, small=False):
    x0, y0, x1, y1 = box; n = len(items)
    h = min(120 if not small else 90, (y1 - y0) / n)
    y = y0 + ((y1 - y0) - h * n) / 2
    lx = x0 + (250 if not small else 150)
    d.line([(lx, y + h / 2), (lx, y + h * (n - 0.5))], fill=PTT, width=6)
    for it in items:
        name, val, note, emo = it[:4]; cy = y + h / 2; r = min(28, h * 0.36)
        d.ellipse([lx - r, cy - r, lx + r, cy + r], fill=PTT, outline=WHITE, width=4)
        if emo: emoji(im, emo, lx, cy, r * 1.15)
        d.text((lx - r - 18, cy), val, font=fit(d, val, FB, 31 if not small else 21, lx - r - 18 - x0, 13), fill=PTD, anchor='rm')
        tx = lx + r + 20; w = x1 - tx
        show = note and not small and h >= 62
        d.text((tx, cy - (h * 0.17 if show else 0)), name, font=fit(d, name, FB, 31 if not small else 21, w, 13), fill=INK, anchor='lm')
        if show: d.text((tx, cy + h * 0.2), note, font=fit(d, note, FBo, 21, w, 13), fill=MUTED, anchor='lm')
        y += h

def card_cols(n):
    if n <= 8: return 2
    if n in (9, 11, 12): return 3
    if n == 10: return 2
    return 4

def card(l):
    W, H = 1080, 1350
    im = Image.new('RGB', (W, H), WHITE); d = ImageDraw.Draw(im)
    for y in range(0, 420):
        t = y / 420; c = tuple(int(PTT2[i] * (1 - t) + WHITE[i] * t) for i in range(3))
        d.line([(0, y), (W, y)], fill=c)
    y = 56
    y += pill(d, W / 2, y, l['hook'], F(FB, 28)) + 22
    ft = fit(d, l['title'], FB, 70, W - 120, 40); d.text((W / 2, y), l['title'], font=ft, fill=INK, anchor='mt'); y += ft.size * 1.22
    fa = fit(d, l['accent'], FB, 70, W - 120, 40); d.text((W / 2, y), l['accent'], font=fa, fill=PT, anchor='mt'); y += fa.size * 1.3
    fs = fit(d, l['sub'], FBo, 25, W - 120, 16); d.text((W / 2, y), l['sub'], font=fs, fill=MUTED, anchor='mt'); y += fs.size + 34
    items = l['items']; n = len(items); cols = card_cols(n); rows = math.ceil(n / cols)
    footer_top = H - 210
    if l.get('layout') == 'bars': bars(im, d, (60, y, W - 60, footer_top), items)
    elif l.get('layout') == 'timeline': times(im, d, (60, y, W - 60, footer_top), items)
    else:
        gx, gy = 60, y; gw = W - 120; footer_top = H - 210
        gh = footer_top - gy; gap = 14
        cw = (gw - gap * (cols - 1)) / cols; ch = min(230, (gh - gap * (rows - 1)) / rows)
        gh_used = ch * rows + gap * (rows - 1); gy += (gh - gh_used) / 2
        compact = ch < 125
        for i, it in enumerate(items):
            r, c = divmod(i, cols)
            x0 = gx + c * (cw + gap); y0 = gy + r * (ch + gap)
            cell(im, d, (x0, y0, x0 + cw, y0 + ch), it, i, compact)
    # 한 줄 설명
    ff = F(FBo, 24); lines = wrap(d, l['foot'], ff, W - 160)[:2]
    fy = footer_top + 14
    d.rounded_rectangle([60, fy, W - 60, fy + 26 + 36 * len(lines)], radius=14, fill=PTT2)
    for k, ln in enumerate(lines): d.text((84, fy + 14 + 36 * k), ln, font=ff, fill=INK2)
    # 바닥
    d.line([(60, H - 82), (W - 60, H - 82)], fill=LINE, width=2)
    m = mark(36); im.paste(m, (60, H - 64), m)
    d.text((106, H - 46), '요즘랭킹', font=F(FB, 28), fill=INK, anchor='lm')
    d.text((W - 60, H - 46), 'currentranking.today', font=F(FBo, 24), fill=PT, anchor='rm')
    src = '출처 · ' + (', '.join(x['n'] for x in l['sources']) if l.get('sources') else l['source'])
    d.text((236, H - 46), src if tw(d, src, F(FBo, 17)) < 480 else src[:34] + '…', font=F(FBo, 17), fill=MUTED, anchor='lm')
    save(im, f"{OUT}/{l['slug']}-card.png")

def og(l):
    W, H = 1200, 630
    im = Image.new('RGB', (W, H), PTT2); d = ImageDraw.Draw(im)
    d.rectangle([0, H - 70, W, H], fill=WHITE)
    lx = 64; y = 70
    y += pill(d, lx, y, l['hook'], F(FB, 26), center=False) + 26
    LW = 520
    for line, col in ((l['title'], INK), (l['accent'], PT)):
        f = fit(d, line, FB, 58, LW, 46)
        if tw(d, line, f) > LW: f = F(FB, 58)
        ls = wrap(d, line, f, LW) if tw(d, line, f) > LW else [line]
        if len(ls) > 2: f = fit(d, line, FB, 58, LW * 1.8, 34); ls = wrap(d, line, f, LW)
        for ln in ls:
            d.text((lx, y), ln, font=f, fill=col); y += f.size * 1.22
    y += 10
    for ln in wrap(d, l['sub'], F(FBo, 22), LW)[:2]:
        d.text((lx, y), ln, font=F(FBo, 22), fill=MUTED); y += 32
    # 오른쪽 미리보기
    if l.get('layout') == 'bars': bars(im, d, (640, 46, 1140, 530), l['items'][:5], True)
    elif l.get('layout') == 'timeline': times(im, d, (620, 46, 1140, 530), l['items'][:5], True)
    else:
        items = l['items'][:6]; cols = 2; rows = math.ceil(len(items) / cols)
        rx, ry, rw, rh = 640, 56, 500, 470; gap = 12
        cw = (rw - gap) / 2; ch = min(150, (rh - gap * (rows - 1)) / rows)
        ry += (rh - (ch * rows + gap * (rows - 1))) / 2
        for i, it in enumerate(items):
            r, c = divmod(i, cols)
            x0 = rx + c * (cw + gap); y0 = ry + r * (ch + gap)
            cell(im, d, (x0, y0, x0 + cw, y0 + ch), it, i, True)
    m = mark(30); im.paste(m, (64, H - 50), m)
    d.text((104, H - 35), '요즘랭킹', font=F(FB, 26), fill=INK, anchor='lm')
    more = f"{len(l['items'])}개 전체 보기 →  currentranking.today"
    d.text((W - 64, H - 35), more, font=F(FBo, 22), fill=PT, anchor='rm')
    save(im, f"{OUT}/{l['slug']}-og.png")

made = 0
known = {l['slug'] for l in LISTS}
for a in args:
    if a != '--all' and a not in known: sys.exit(f'없는 슬러그: {a}')
for l in LISTS:
    exists = all(os.path.exists(f"{OUT}/{l['slug']}-{k}.png") for k in ('og', 'card'))
    if '--all' in args or l['slug'] in args or (not args and not exists):
        set_tone(l.get('tone')); card(l); og(l); made += 1
        print('만듦:', l['slug'])
print(f'카드 이미지 {made}편')
