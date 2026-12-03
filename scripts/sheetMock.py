"""책 페이지 글 칸의 시안 '내지 한 장'을 정지 화면(HTML 한 장)으로 만든다. 사이트의 코드는 바꾸지 않는다.
  py scripts/sheetMock.py   (Pillow 필요)
결과: docs/글칸-시안.html — 1440×900 화면 둘(옅은 톤의 12권, 깊은 톤의 21권). 종이 안은 실제로 스크롤된다.
글은 src/data의 실제 글이고, 아직 없는 글(목차·저자 소개)의 자리는 회색 줄로만 그린다(지어내지 않는다)."""
import base64, io, os, re
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAPER, INK, SOFT, SITE = '#fbfaf6', '#111111', '#4c4c4c', '#fcfcfb'


def read(path):
    return open(os.path.join(ROOT, path), encoding='utf-8').read()


def data_uri(path, mime, width=None):
    full = os.path.join(ROOT, path)
    if width:
        im = Image.open(full).convert('RGB')
        im = im.resize((width, round(width * im.height / im.width)), Image.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, 'JPEG', quality=80, optimize=True)
        raw = buf.getvalue()
    else:
        raw = open(full, 'rb').read()
    return 'data:%s;base64,%s' % (mime, base64.b64encode(raw).decode())


def book(no):
    title, author = re.search(r'book\(%d, "([^"]+)", "([^"]+)"' % no, read('src/data/books.ts')).groups()
    blurb = re.search(r"^  %d: \{\s*subtitle: '([^']*)',\s*summary:\s*'([^']*)'" % no, read('src/data/blurbs.ts'), re.M | re.S)
    note = re.search(r"^  %d: \[(.*?)^  \]," % no, read('src/data/editorNotes.ts'), re.M | re.S).group(1)
    note = ' '.join(re.findall(r"^\s+'(.*)',\s*$", note, re.M))
    aff = re.search(r"^  %d: '([^']*)'" % no, read('src/data/affiliations.ts'), re.M).group(1)
    bg, text = re.search(r"^  %d: \{ background: '(#[0-9a-f]{6})', text: '(\w+)'" % no, read('src/data/bookColors.ts'), re.M).groups()
    return dict(no=no, title=title, author=author, subtitle=blurb.group(1), summary=blurb.group(2), note=note, aff=aff, bg=bg,
                fg=INK if text == 'ink' else SITE, logo=data_uri('public/logo-%s-mono.png' % text, 'image/png'),
                cover=data_uri('public/covers/%02d_front.jpg' % no, 'image/jpeg', 520))


MARKS = {k: data_uri('public/stores/%s.png' % k, 'image/png') for k in ('kyobo', 'yes24', 'aladin')}
SIZES = {'kyobo': (25, 20), 'yes24': (13, 20), 'aladin': (35, 16)}
NAMES = {'kyobo': '교보문고', 'yes24': '예스24', 'aladin': '알라딘'}


def bars(n):
    widths = [92, 100, 84, 96, 100, 70, 88, 100, 94, 60]
    return ''.join('<i class="bar" style="width:%d%%"></i>' % widths[i % len(widths)] for i in range(n))


def screen(b):
    marks = ''.join(
        '<a class="store" href="#" aria-label="%s, 새 창" onclick="return false"><span style="width:%dpx;height:%dpx;-webkit-mask:url(%s) center/contain no-repeat;mask:url(%s) center/contain no-repeat"></span></a>'
        % (NAMES[k], SIZES[k][0], SIZES[k][1], MARKS[k], MARKS[k]) for k in ('kyobo', 'yes24', 'aladin'))
    ticks = ''.join('<i></i>' for _ in range(48))
    return """
<div class="fit"><div class="screen" style="--bg:%(bg)s;--fg:%(fg)s">
  <div class="head"><img src="%(logo)s" alt="서가명강"><span class="plus"></span></div>
  <div class="band">%(title)s<sup>No.%(no)d</sup></div>
  <img class="cover" src="%(cover)s" alt="">
  <div class="dial">%(ticks)s</div>
  <div class="sheet">
    <i class="spine"></i>
    <div class="scroll">
      <p class="series">서가명강 %(no)d</p>
      <h2 class="title">%(title)s</h2>
      <p class="subtitle">%(subtitle)s</p>
      <div class="row"><p class="side">저자</p><p class="body strong">%(author)s 지음<span>%(aff)s</span></p></div>
      <div class="row"><p class="side">소개</p><p class="body">%(summary)s</p></div>
      <div class="row"><p class="side">편집자의 한 마디</p><p class="body">%(note)s</p></div>
      <div class="row"><p class="side">목차</p><div class="body todo"><em>들어갈 자리</em>%(bars8)s</div></div>
      <div class="row"><p class="side">저자 소개</p><div class="body todo"><em>들어갈 자리</em>%(bars6)s</div></div>
      <div class="row last"><p class="side">자세히 보기</p><div class="body stores">%(marks)s</div></div>
    </div>
  </div>
</div></div>""" % dict(b, ticks=ticks, marks=marks, bars8=bars(8), bars6=bars(6))


CSS = """
body{margin:0;padding:32px 24px 80px;background:%(site)s;color:%(ink)s;font:15px/1.6 Pretendard,"Apple SD Gothic Neo","Malgun Gothic",sans-serif}
h1{font-size:24px;margin:0 0 8px}.lead{max-width:860px;margin:0 0 8px}.cap{margin:28px 0 8px;font-weight:700}
.fit{width:100%%;max-width:1440px;aspect-ratio:1440/900;overflow:hidden;position:relative}
.screen{position:absolute;top:0;left:0;width:1440px;height:900px;transform-origin:0 0;background:var(--bg);color:var(--fg);overflow:hidden}
.head{position:absolute;inset:0 0 auto 0;height:56px;border-bottom:1px solid var(--fg);display:flex;align-items:center;justify-content:space-between;padding:0 20px}
.head img{height:22px}.plus{width:16px;height:16px;background:linear-gradient(var(--fg),var(--fg)) center/16px 2px no-repeat,linear-gradient(var(--fg),var(--fg)) center/2px 16px no-repeat}
.band{position:absolute;top:70px;left:27%%;transform:translateX(-50%%);font-size:34px;font-weight:700;white-space:nowrap}.band sup{font-size:11px;font-weight:500;margin-left:4px}
.cover{position:absolute;top:56.5%%;left:27%%;height:576px;transform:translate(-50%%,-50%%);box-shadow:0 30px 50px rgba(17,17,17,.28)}
.dial{position:absolute;bottom:18px;left:27%%;transform:translateX(-50%%);display:flex;gap:5px}.dial i{width:2px;height:12px;background:var(--fg);opacity:.5}
/* 내지 한 장: 사방에 여백을 둔 종이. 아래는 화면 밖으로 이어진다 */
.sheet{position:absolute;top:84px;right:28px;bottom:-1px;width:580px;background:%(paper)s;color:%(ink)s;box-shadow:0 24px 48px rgba(17,17,17,.18)}
.spine{position:absolute;top:0;left:0;width:2px;height:0;background:%(ink)s}
.scroll{position:absolute;inset:0;overflow:hidden auto;padding:52px 44px 96px 44px;scrollbar-width:none}.scroll::-webkit-scrollbar{display:none}
.series{margin:0;font-size:13px;font-weight:500}.title{margin:2px 0 0;font-size:34px;line-height:1.2;font-weight:700;word-break:keep-all}
.subtitle{margin:22px 0 0;font-size:19px;line-height:1.5;font-weight:500;word-break:keep-all}
.row{display:grid;grid-template-columns:112px minmax(0,1fr);column-gap:16px;margin-top:44px;padding-top:18px;border-top:1px solid %(ink)s}
.side{margin:0;font-size:13px;font-weight:700;line-height:1.75;word-break:keep-all}
.body{margin:0;font-size:16px;line-height:1.75;word-break:keep-all}.body.strong{font-size:15px;font-weight:500}.body.strong span{font-weight:400;margin-left:14px}
.todo em{display:block;font-style:normal;font-size:13px;color:%(soft)s;margin-bottom:10px}.bar{display:block;height:8px;margin:0 0 12px;background:%(ink)s;opacity:.12}
.stores{display:flex;align-items:center;gap:20px;margin-top:-10px}.store{display:inline-flex;align-items:center;justify-content:center;min-width:24px;min-height:44px;color:%(soft)s;transition:color 160ms linear}
.store:hover,.store:focus-visible{color:%(ink)s}.store span{display:block;background:currentColor}
""" % dict(site=SITE, ink=INK, paper=PAPER, soft=SOFT)

JS = """
for (const fit of document.querySelectorAll('.fit')) {
  const screen = fit.querySelector('.screen'), scroll = fit.querySelector('.scroll'), spine = fit.querySelector('.spine')
  const size = () => { screen.style.transform = 'scale(' + fit.clientWidth / 1440 + ')' }
  const read = () => { const max = scroll.scrollHeight - scroll.clientHeight; spine.style.height = (max > 0 ? Math.round(scroll.scrollTop / max * 100) : 0) + '%' }
  size(); read(); addEventListener('resize', size); scroll.addEventListener('scroll', read)
}
"""

html = """<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>책 페이지 글 칸 시안 — 내지 한 장</title><style>%s</style>
<h1>책 페이지 글 칸 시안 — 내지 한 장</h1>
<p class="lead">글 칸을 화면 반쪽의 색 면이 아니라 책 옆에 놓인 종이 한 장으로 둔 모습입니다. 종이는 사방에 여백을 두어 책의 색이 둘레로 보이고, 아래는 화면 밖으로 이어집니다. <b>종이 위에서 휠을 굴리면 글이 내려가고</b>, 왼쪽 가장자리의 선이 읽은 만큼 길어집니다. 책과 다이얼은 제자리에 있습니다.</p>
<p class="lead">글은 지금 사이트에 있는 실제 글입니다. '목차'·'저자 소개'는 아직 글이 없어 자리만 회색 줄로 그렸습니다. 정지 화면이라 책은 평면 표지 그림이고, 서점 로고는 눌러도 열리지 않습니다.</p>
<p class="cap">옅은 톤의 권 — 12권</p>%s
<p class="cap">깊은 톤의 권 — 21권</p>%s
<script>%s</script></html>""" % (CSS, screen(book(12)), screen(book(21)), JS)
out = os.path.join(ROOT, 'docs', '글칸-시안.html')
open(out, 'w', encoding='utf-8', newline='\n').write(html)
print(os.path.getsize(out) // 1024, 'KB')
