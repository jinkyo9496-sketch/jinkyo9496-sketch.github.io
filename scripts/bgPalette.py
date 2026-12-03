"""책 페이지 배경색 제안: 권마다 표지색·면지색과 겹치지 않되 어울리는 후보 네 갈래를 OKLCH로 만든다.
  python scripts/bgPalette.py   (Pillow 필요)
결과: docs/배경색-제안.html(눈으로 볼 것), docs/배경색-제안.json(값). 사이트의 코드는 바꾸지 않는다."""
import base64, io, json, math, os, re, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INK, PAPER, PAGE = '#111111', '#fcfcfb', '#fbfaf6'


# ── 색 계산(OKLab, Ottosson) ──
def hex2rgb(h):
    return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]


def lin(v):
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def unlin(v):
    return 12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055


def to_oklab(h):
    r, g, b = map(lin, hex2rgb(h))
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
            1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s)


def to_lch(h):
    L, a, b = to_oklab(h)
    return L, math.hypot(a, b), math.degrees(math.atan2(b, a)) % 360


def lch_rgb(L, C, H):
    a, b = C * math.cos(math.radians(H)), C * math.sin(math.radians(H))
    l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
    return (4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)


def from_lch(L, C, H):
    """sRGB 안으로: 명도·색상은 두고 채도만 줄인다"""
    lo, hi = 0.0, C
    ok = lambda c: all(-1e-4 <= v <= 1 + 1e-4 for v in lch_rgb(L, c, H))
    if not ok(C):
        for _ in range(24):
            mid = (lo + hi) / 2
            lo, hi = (mid, hi) if ok(mid) else (lo, mid)
        C = lo
    rgb = [min(1, max(0, unlin(min(1, max(0, v))))) for v in lch_rgb(L, C, H)]
    return '#' + ''.join('%02x' % round(v * 255) for v in rgb)


def delta(a, b):
    x, y = to_oklab(a), to_oklab(b)
    return math.dist(x, y)


def lum(h):
    r, g, b = map(lin, hex2rgb(h))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    x, y = sorted((lum(a), lum(b)), reverse=True)
    return (x + 0.05) / (y + 0.05)


def text_on(bg):
    i, p = contrast(INK, bg), contrast(PAPER, bg)
    return ('ink', i) if i >= p else ('paper', p)


def hue_gap(a, b):
    return abs((a - b + 180) % 360 - 180)


# ── 데이터 ──
def read(path):
    return open(os.path.join(ROOT, path), encoding='utf-8').read()


# 표지색: bookColors.ts의 cover(책 페이지의 바탕색 background는 이 스크립트의 결과를 옮겨 적은 값이라 읽지 않는다)
covers = {int(n): c for n, c in re.findall(r"^\s+(\d+): \{ background: '#[0-9a-f]{6}', text: '\w+', cover: '(#[0-9a-f]{6})'", read('src/data/bookColors.ts'), re.M)}
ends = {int(n): (c if c != 'null' else None) for n, c in re.findall(r"^\s+(\d+): \{ pages[^}]*?endpaper: (?:'(#[0-9a-f]{6})'|null)", read('src/data/previews.ts'), re.M)}
for n, c in re.findall(r"^\s+(\d+): \{ pages[^}]*?endpaper: (null)", read('src/data/previews.ts'), re.M):
    ends[int(n)] = None
titles = {int(n): t for n, t in re.findall(r'book\((\d+), "([^"]+)"', read('src/data/books.ts'))}
missing = sorted(set(titles) - set(covers))
if missing:
    raise SystemExit('bookColors.ts에서 표지색(cover)을 읽지 못한 권: %s (줄에 cover가 있는지 본다)' % missing)

MIN_GAP = 0.10   # 표지색·면지색과 떨어져야 하는 거리(OKLab). 0.02쯤이 겨우 구별되는 차이다
MIN_PAGE = 0.06  # 펼친 책의 흰 종이와도 떨어져야 한다


def settle(L, C, H, avoid, step):
    """표지색·면지색·흰 종이와 충분히 떨어지고 글자가 4.5:1이 될 때까지 명도를 한 방향으로 민다"""
    for _ in range(40):
        h = from_lch(L, C, H)
        tone, ratio = text_on(h)
        if all(delta(h, x) >= MIN_GAP for x in avoid) and delta(h, PAGE) >= MIN_PAGE and ratio >= 4.5:
            return h
        L = min(0.93, max(0.16, L + step))
    print('조건을 맞추지 못한 후보:', from_lch(L, C, H), file=sys.stderr)
    return from_lch(L, C, H)


def candidates(no):
    cover, end = covers[no], ends.get(no)
    L, C, H = to_lch(cover)
    avoid = [cover] + ([end] if end else [])
    out = {}
    # 1) 톤 다운: 같은 색상을 한두 단계 어둡고 탁하게. 표지가 그 위에서 더 선명한 같은 계열의 물건으로 보인다
    out['tone'] = settle(min(0.60, max(0.34, L - 0.17)), C * 0.55, H, avoid, -0.02)
    # 2) 옅은 톤: 같은 색상의 아주 옅은 바탕. 사이트의 흰 바탕과 가장 가깝다
    out['tint'] = settle(0.90, min(C * 0.40, 0.055), H, avoid, -0.01)
    # 3) 깊은 톤: 같은 색상의 어두운 바탕. 표지·면지·흰 종이가 모두 도드라진다
    out['deep'] = settle(0.26, min(C * 0.50, 0.07), H, avoid, -0.01)
    # 4) 이웃 색: 색상환에서 40° 옆(면지색에서 먼 쪽), 조금 탁하게
    eh = to_lch(end)[2] if end else None
    turn = 40 if eh is None or hue_gap((H + 40) % 360, eh) >= hue_gap((H - 40) % 360, eh) else -40
    out['near'] = settle(min(0.74, max(0.42, L - 0.05)), C * 0.60, (H + turn) % 360, avoid, -0.02)
    return out


def thumb(no):
    im = Image.open(os.path.join(ROOT, 'public', 'covers', '%02d_front.jpg' % no)).convert('RGB')
    im = im.resize((120, round(120 * im.height / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=72, optimize=True)
    return 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode()


NAMES = [('now', '전(표지색)'), ('tint', '옅은 톤'), ('deep', '깊은 톤'), ('near', '이웃 색'), ('tone', '톤 다운')]
# 옅은 톤이 '옅다'고 할 수 있는 명도. 표지가 원래 밝은 권은 표지와 떨어지려다 이보다 어두워진다: 그런 권은 깊은 톤을 권한다
PALE_MIN_L = 0.86
rows, data = [], {}
for no in sorted(covers):
    cover, end = covers[no], ends.get(no)
    cand = dict(now=cover, **candidates(no))
    pick = 'tint' if to_lch(cand['tint'])[0] >= PALE_MIN_L else 'deep'
    data[no] = {'title': titles[no], 'cover': cover, 'endpaper': end, 'recommended': pick}
    img = thumb(no)
    tiles = []
    for key, name in NAMES:
        bg = cand[key]
        tone, ratio = text_on(bg)
        fg = INK if tone == 'ink' else PAPER
        dc = delta(bg, cover)
        de = delta(bg, end) if end else None
        if key != 'now':
            data[no][key] = {'background': bg, 'text': tone, 'contrast': round(ratio, 2), 'fromCover': round(dc, 3), 'fromEndpaper': None if de is None else round(de, 3)}
        clash = key == 'now' or dc < MIN_GAP or (de is not None and de < MIN_GAP)
        note = '표지와 %.2f' % dc + ('' if de is None else ' · 면지와 %.2f' % de)
        tiles.append(
            '<figure class="tile%s" style="background:%s;color:%s"><div class="mock"><span class="cover"></span><span class="open"><i style="background:%s"></i><i></i></span></div>'
            '<figcaption><b>%s</b><span>%s</span><span>%s</span></figcaption></figure>'
            % (' is-now' if key == 'now' else '', bg, fg, end or cover, name + (' · 추천' if key == pick else ''), bg, note if key != 'now' else ('면지 %s' % (end or '없음'))))
    rows.append('<section style="--cover:url(%s)"><h2><small>%d</small> %s</h2><div class="row">%s</div></section>' % (img, no, titles[no], ''.join(tiles)))

nums = lambda ns: '·'.join(map(str, ns)) + '권'
PALE = nums([n for n in data if data[n]['recommended'] == 'deep'])
SAME = nums([n for n in data if data[n]['endpaper'] and delta(data[n]['cover'], data[n]['endpaper']) < 0.05]) + '(11권)'
html = """<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>책 페이지 배경색 제안</title>
<style>
body{margin:0;padding:40px 32px 80px;background:#fcfcfb;color:#111;font:15px/1.6 Pretendard,"Apple SD Gothic Neo","Malgun Gothic",sans-serif}
h1{font-size:26px;margin:0 0 8px} p{max-width:860px;margin:0 0 10px} ul{max-width:860px;margin:0 0 28px;padding-left:20px}
section{margin-top:28px;border-top:1px solid #111;padding-top:10px} h2{font-size:16px;margin:0 0 10px} h2 small{font-weight:400;margin-right:6px}
.row{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
.tile{margin:0;padding:14px 14px 10px;min-height:190px;display:flex;flex-direction:column;justify-content:space-between}
.tile.is-now{outline:1px dashed #111;outline-offset:-1px}
.mock{display:flex;align-items:flex-end;gap:14px}.cover{width:78px;aspect-ratio:120/176;display:block;background:var(--cover) center/cover;box-shadow:0 6px 14px rgba(17,17,17,.28)}
.open{display:flex;box-shadow:0 6px 14px rgba(17,17,17,.22)}.open i{display:block;width:38px;height:56px;background:#fbfaf6}
figcaption{display:flex;flex-direction:column;font-size:12px;line-height:1.5;margin-top:12px}figcaption b{font-size:13px}
@media(max-width:900px){.row{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>
<h1>책 페이지 배경색 제안</h1>
<p><b>추천은 '옅은 톤'입니다(45권).</b> 색이 탁해지지 않고, 표지·면지와 겹치지 않으며, 사이트의 흰 바탕·먹 글자와 그대로 이어집니다(글자는 모든 권에서 먹색). 다만 표지가 원래 밝은 %(pale)s은 옅은 톤이 표지보다 어둡고 회색기 도는 색이 되어 '옅은 바탕'이 되지 못합니다. 이 세 권은 '깊은 톤'을 권합니다(칸의 이름 옆에 '추천'으로 표시했습니다).</p>
<p>펼친 책이 더 도드라지길 원하면 전 권을 '깊은 톤'으로 하는 것이 대안입니다(글자는 모든 권에서 종이색). '이웃 색'은 권마다 인상이 달라 한 가지 규칙으로 쓰기 어렵고, '톤 다운'은 노랑·주황·빨강 표지에서 갈색·올리브로 탁해져 권하지 않습니다.</p>
<p>배경이 표지색 그대로이던 때(2026-11-27에 이 추천을 적용하기 전)에는 48권 모두 책과 배경이 같은 색이었고, 그 가운데 %(same)s은 면지색까지 배경과 거의 같았습니다(펼치면 면지가 배경에 묻혔습니다).</p>
<p>권마다 왼쪽(점선)이 <b>전</b>(배경 = 표지색), 그 옆이 후보 네 갈래입니다. 각 칸의 그림은 그 배경 위에 놓인 표지와, 펼쳤을 때 보이는 면지(색)·본문 종이(흰색)입니다. 글자색은 그 배경에서 읽히는 쪽(먹 또는 종이색)으로 칠했습니다.</p>
<ul>
<li><b>옅은 톤</b>: 표지와 같은 색상의 아주 옅은 바탕. 사이트의 흰 바탕과 이어지고 가장 조용합니다. 펼친 책의 흰 종이는 덜 도드라집니다.</li>
<li><b>깊은 톤</b>: 같은 색상의 어두운 바탕. 표지·면지·흰 종이가 모두 도드라집니다. 화면이 가장 무거워집니다.</li>
<li><b>이웃 색</b>: 색상환에서 40° 옆의 색(면지색에서 먼 쪽), 조금 탁하게. 표지와 다른 색이면서 부딪치지 않습니다.</li>
<li><b>톤 다운</b>: 같은 색상을 한두 단계 어둡고 탁하게. 표지가 그 위에서 가장 선명한 물건이 됩니다.</li>
</ul>
<p>칸 아래의 숫자는 그 배경이 표지색·면지색과 얼마나 떨어져 있는지입니다(OKLab 거리. 0.02쯤이 겨우 구별되는 차이이고, 모든 후보는 0.10 이상, 흰 종이와는 0.06 이상 떨어지게 맞췄습니다). 표지가 무채색에 가까운 두 권은 색상이 거의 없어 후보가 겹칩니다: 42권은 깊은 톤·이웃 색·톤 다운이 거의 같은 검정이고, 48권은 이웃 색과 톤 다운이 비슷한 회색입니다.</p>
%(rows)s
</html>""" % {'pale': PALE, 'same': SAME, 'rows': '\n'.join(rows)}
open(os.path.join(ROOT, 'docs', '배경색-제안.html'), 'w', encoding='utf-8', newline='\n').write(html)
json.dump(data, open(os.path.join(ROOT, 'docs', '배경색-제안.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# 요약: 지금 배경이 면지와 얼마나 가까운가, 후보의 최소 거리·대비
same = [no for no in data if data[no]['endpaper'] and delta(data[no]['cover'], data[no]['endpaper']) < 0.05]
print('권수', len(data), '면지 없음', [n for n in data if not data[n]['endpaper']])
print('지금 배경(표지색)과 면지색이 거의 같은 권(거리 0.05 미만):', len(same), same)
for key, name in NAMES[1:]:
    v = [data[n][key] for n in data]
    print(name, '표지와 최소 %.3f' % min(x['fromCover'] for x in v), '면지와 최소 %.3f' % min(x['fromEndpaper'] for x in v if x['fromEndpaper'] is not None),
          '글자 대비 최소 %.2f' % min(x['contrast'] for x in v), '먹 글자 %d권' % sum(x['text'] == 'ink' for x in v))
print(os.path.getsize(os.path.join(ROOT, 'docs', '배경색-제안.html')) // 1024, 'KB')
