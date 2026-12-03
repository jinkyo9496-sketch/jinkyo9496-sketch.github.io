"""바탕이 깊은 톤(어두운 색)인 세 권(21·28·32)의 밝은 대안을 계산해 한 장으로 보인다. 사이트의 코드는 바꾸지 않는다.
  py scripts/bgPaletteDark.py   (Pillow 필요)
결과: docs/배경색-제안-어두운권.html, docs/배경색-제안-어두운권.json
조건은 scripts/bgPalette.py와 같다: 표지색·면지색과 OKLab 0.10 이상, 펼친 책의 흰 종이·글 칸의 종이와 0.06 이상, 그 위의 먹 글자 4.5:1 이상.
세 권은 표지가 원래 밝아서 '같은 색상의 옅은 톤'이 표지와 붙는다. 그래서 (가) 표지보다 더 밝고 맑게, (나·나′) 색상을 양옆으로 50° 옮겨 옅게, (다) 면지색의 옅은 톤, (라) 중간 톤을 본다."""
import base64, io, json, math, os, re
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INK, PAPER, PAGE, LEAF = '#111111', '#fcfcfb', '#fbfaf6', '#fbfaf6'
MIN_GAP, MIN_PAGE = 0.10, 0.06
BOOKS = (21, 28, 32)


def rgb(h):
    return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]


def lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def unlin(c):
    return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


def to_lab(h):
    r, g, b = [lin(c) for c in rgb(h)]
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
            1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s)


def to_lch(h):
    L, a, b = to_lab(h)
    return L, math.hypot(a, b), math.degrees(math.atan2(b, a)) % 360


def lab_rgb(L, a, b):
    l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
    return (4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)


def from_lch(L, C, H):
    """sRGB 밖이면 채도만 줄인다"""
    for _ in range(60):
        r = lab_rgb(L, C * math.cos(math.radians(H)), C * math.sin(math.radians(H)))
        if all(-0.0005 <= c <= 1.0005 for c in r):
            return '#%02x%02x%02x' % tuple(round(255 * unlin(min(1, max(0, c)))) for c in r)
        C *= 0.96
    return '#000000'


def delta(a, b):
    return math.dist(to_lab(a), to_lab(b))


def lum(h):
    r, g, b = [lin(c) for c in rgb(h)]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    x, y = sorted((lum(a), lum(b)), reverse=True)
    return (x + 0.05) / (y + 0.05)


def ok(h, avoid):
    return all(delta(h, x) >= MIN_GAP for x in avoid) and delta(h, PAGE) >= MIN_PAGE and contrast(INK, h) >= 4.5


def settle(L, C, H, avoid, step):
    """조건이 맞을 때까지 명도를 한 방향으로 민다. 못 맞추면 None"""
    for _ in range(40):
        h = from_lch(L, C, H)
        if ok(h, avoid):
            return h
        L += step
        if not 0.30 <= L <= 0.955:
            return None
    return None


def palest(H, avoid, chromas=(0.05, 0.045, 0.04, 0.035, 0.03, 0.025, 0.02)):
    """그 색상에서 조건을 지키는 가장 밝은 바탕(같은 밝기면 색이 더 도는 쪽)"""
    best = None
    for C in chromas:
        L = 0.955
        while L >= 0.80:
            h = from_lch(L, C, H)
            if ok(h, avoid):
                if best is None or to_lch(h)[0] > to_lch(best)[0] + 0.004:
                    best = h
                break
            L -= 0.005
    return best


src = open(os.path.join(ROOT, 'src', 'data', 'bookColors.ts'), encoding='utf-8').read()
prev = open(os.path.join(ROOT, 'src', 'data', 'previews.ts'), encoding='utf-8').read()
books = open(os.path.join(ROOT, 'src', 'data', 'books.ts'), encoding='utf-8').read()


def thumb(no):
    im = Image.open(os.path.join(ROOT, 'public', 'covers', '%02d_front.jpg' % no)).convert('RGB')
    im = im.resize((150, round(150 * im.height / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=76, optimize=True)
    return 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode()


NAMES = [('now', '지금(깊은 톤)'), ('paler', '가. 더 옅은 톤'), ('side', '나. 이웃 색(+50°)'), ('side2', '나′. 이웃 색(-50°)'), ('end', '다. 면지색의 옅은 톤'), ('mid', '라. 중간 톤')]
data, sections = {}, []
for no in BOOKS:
    now, cover = re.search(r"^  %d: \{ background: '(#[0-9a-f]{6})', text: '\w+', cover: '(#[0-9a-f]{6})'" % no, src, re.M).groups()
    m = re.search(r"^  %d: \{[^\n]*endpaper: '(#[0-9a-f]{6})'" % no, prev, re.M)
    end = m.group(1) if m else None
    title = re.search(r'book\(%d, "([^"]+)"' % no, books).group(1)
    L, C, H = to_lch(cover)
    avoid = [cover] + ([end] if end else [])
    cand = {'now': now}
    cand['paler'] = palest(H, avoid)
    # 색상을 옆으로 50° 옮긴다: 양쪽을 다 본다(+50°는 노랑·연두 쪽, -50°는 분홍·보라 쪽)
    eh = to_lch(end)[2] if end else None
    cand['side'] = palest((H + 50) % 360, avoid)
    cand['side2'] = palest((H - 50) % 360, avoid)
    cand['end'] = palest(eh, avoid) if eh is not None else None
    cand['mid'] = settle(0.74, min(C * 0.7, 0.07), H, avoid, -0.01)
    data[no] = {'title': title, 'cover': cover, 'endpaper': end}
    tiles = []
    img = thumb(no)
    for key, name in NAMES:
        bg = cand.get(key)
        if not bg:
            tiles.append('<div class="tile none"><p class="name">%s</p><p class="num">%s</p></div>' % (name, '면지색이 없는 권' if key == 'end' else '조건을 지키는 색이 없음'))
            continue
        dark = contrast(PAPER, bg) > contrast(INK, bg)
        fg = PAPER if dark else INK
        info = {'background': bg, 'text': 'paper' if dark else 'ink', 'contrast': round(max(contrast(PAPER, bg), contrast(INK, bg)), 2),
                'fromCover': round(delta(bg, cover), 3), 'fromEndpaper': round(delta(bg, end), 3) if end else None, 'fromPage': round(delta(bg, PAGE), 3)}
        if key != 'now':
            data[no][key] = info
        nums = '표지와 %.2f' % info['fromCover'] + (' · 면지와 %.2f' % info['fromEndpaper'] if end else '') + ' · 종이와 %.2f' % info['fromPage']
        tiles.append('<div class="tile"><div class="stage" style="background:%s;color:%s"><img src="%s" alt=""><i class="sheet"></i>%s<span>%s</span></div><p class="name">%s <code>%s</code></p><p class="num">%s · 글자 %.1f:1</p></div>'
                     % (bg, fg, img, ('<i class="end" style="background:%s"></i>' % end) if end else '', title, name, bg, nums, info['contrast']))
    sections.append('<section><h2><small>%d권</small>%s</h2><div class="row">%s</div></section>' % (no, title, ''.join(tiles)))

CSS = """body{margin:0;padding:32px 24px 80px;background:#fcfcfb;color:#111;font:15px/1.6 Pretendard,"Apple SD Gothic Neo","Malgun Gothic",sans-serif}
h1{font-size:24px;margin:0 0 8px}p{max-width:880px;margin:0 0 10px}
section{margin-top:28px;border-top:1px solid #111;padding-top:10px}h2{font-size:16px;margin:0 0 12px}h2 small{font-weight:400;margin-right:6px}
.row{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:14px}.tile{min-width:0}
.stage{position:relative;height:230px;overflow:hidden}.stage img{position:absolute;left:8px;top:50%;height:132px;transform:translateY(-42%);box-shadow:0 10px 18px rgba(17,17,17,.28)}
.stage .sheet{position:absolute;right:6px;top:36px;bottom:0;width:20%;background:#fbfaf6;box-shadow:0 8px 16px rgba(17,17,17,.18)}
.stage .end{position:absolute;left:8px;bottom:6px;width:18px;height:18px;outline:1px solid rgba(17,17,17,.2)}
.stage span{position:absolute;left:10px;top:8px;right:26%;font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.name{margin:8px 0 0;font-weight:700;font-size:13px}.name code{font-weight:400;font-size:12px;margin-left:4px}.num{margin:0;font-size:12px;color:#4c4c4c}
.none{display:grid;align-content:center;height:230px;border:1px dashed #d6d6d3;padding:0 12px}"""
html = """<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>배경색 제안 — 어두운 바탕의 세 권</title><style>%s</style>
<h1>배경색 제안 — 어두운 바탕의 세 권(21·28·32)</h1>
<p>세 권은 표지가 원래 밝은 색(분홍·살구·노랑)이어서, 같은 색상의 옅은 바탕이 표지와 붙어 버려 전에는 깊은 톤을 골랐습니다. 아래는 표지와 구별되면서 어둡지 않은 대안입니다. 칸마다 그 바탕 위에 표지와 글 칸의 종이를 놓았고, 왼쪽 아래의 작은 네모는 그 권의 면지색입니다.</p>
<p>모든 후보는 표지색·면지색과 OKLab 거리 0.10 이상, 펼친 책의 종이·글 칸의 종이와 0.06 이상 떨어지고, 그 위의 글자는 4.5:1 이상입니다(0.02쯤이 겨우 구별되는 차이). 정지 그림이라 실제 화면의 조명·그림자는 없습니다.</p>
%s</html>""" % (CSS, ''.join(sections))
out = os.path.join(ROOT, 'docs', '배경색-제안-어두운권.html')
open(out, 'w', encoding='utf-8', newline='\n').write(html)
json.dump(data, open(os.path.join(ROOT, 'docs', '배경색-제안-어두운권.json'), 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, indent=1)
for no in BOOKS:
    print(no, {k: (v['background'], v['fromCover'], v['fromEndpaper'], v['fromPage'], v['contrast']) for k, v in data[no].items() if isinstance(v, dict)})
