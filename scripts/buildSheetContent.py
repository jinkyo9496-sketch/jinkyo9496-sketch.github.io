"""책 페이지 글 칸의 목차·저자 소개 자료(docs/글칸-자료.json)를 데이터 파일로 옮긴다.
  py scripts/buildSheetContent.py
- src/data/tocs.ts, src/data/authorIntros.ts 를 새로 쓴다(손으로 고치지 말고 docs/글칸-자료.json을 고친 뒤 다시 돌린다)
- 자료의 `summary`가 null이 아닌 권은 src/data/blurbs.ts의 그 권 summary를 바꾼다(저자의 이름·직함으로 소개하던 문장)
자료의 `flapBio`(앞날개의 저자 소개 원문)와 `notes`는 사이트에 쓰지 않는다: 소개 글을 대조·검수할 때 본다."""
import io, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rows = json.load(io.open(os.path.join(ROOT, 'docs', '글칸-자료.json'), encoding='utf-8'))
rows.sort(key=lambda r: r['no'])


def q(text):
    return "'" + text.replace('\\', '\\\\').replace("'", "\\'") + "'"


def clean(text):
    return re.sub(r'\s+', ' ', text).strip()


toc = ["/**\n * 권별 목차: 들어가는 글부터 나가는 글까지(2026-11-27). '이 책을 읽기 전에'·'Q/A 묻고 답하기'·주석·참고문헌은 뺐다.\n * 인쇄용 본문 PDF의 차례를 옮긴 것이고 제목은 원문 그대로다(두 줄을 한 줄로 이은 곳의 이음 기호는 예외: 자료의 notes). 이 파일은 `scripts/buildSheetContent.py`가 `docs/글칸-자료.json`에서 만든다.\n */",
       "/** 목차의 한 항목: 들어가는 글·각 부·나가는 글. `items`는 그 부의 장 제목 */\nexport interface TocEntry {\n  label: string\n  title: string\n  items?: readonly string[]\n}\n",
       'export const tocs: Readonly<Record<number, readonly TocEntry[]>> = {']
for r in rows:
    toc.append('  %d: [' % r['no'])
    for e in r['toc']:
        items = [clean(i) for i in e.get('items') or []]
        line = '    { label: %s, title: %s' % (q(clean(e['label'])), q(clean(e.get('title') or '')))
        if items:
            line += ', items: [%s]' % ', '.join(q(i) for i in items)
        toc.append(line + ' },')
    toc.append('  ],')
toc.append('}\n')
io.open(os.path.join(ROOT, 'src', 'data', 'tocs.ts'), 'w', encoding='utf-8', newline='\n').write('\n'.join(toc))

intro = ["/**\n * 권별 저자 소개(2026-11-27). `tagline`은 앞날개의 저자 한 줄 소개(원문 그대로), `text`는 앞날개의 저자 소개를\n * '독자가 듣고 싶은 내용'으로 갈무리한 글(초안: 편집자 확인 필요. 사실은 앞날개에 있는 것만 썼다).\n * 이 파일은 `scripts/buildSheetContent.py`가 `docs/글칸-자료.json`에서 만든다.\n */",
         "export interface AuthorIntro {\n  tagline: string\n  text: readonly string[]\n}\n",
         'export const authorIntros: Readonly<Record<number, AuthorIntro>> = {']
for r in rows:
    intro.append('  %d: {\n    tagline: %s,\n    text: [\n%s\n    ],\n  },' % (r['no'], q(clean(r.get('tagline') or '')), '\n'.join('      %s,' % q(clean(p)) for p in r['intro'])))
intro.append('}\n')
io.open(os.path.join(ROOT, 'src', 'data', 'authorIntros.ts'), 'w', encoding='utf-8', newline='\n').write('\n'.join(intro))

path = os.path.join(ROOT, 'src', 'data', 'blurbs.ts')
src = io.open(path, encoding='utf-8', newline='').read()
changed = []
for r in rows:
    if not r.get('summary'):
        continue
    pattern = re.compile(r"(^  %d: \{\s*subtitle: (?:'(?:[^'\\]|\\.)*'|\"[^\"]*\"),\s*summary:\s*)'(?:[^'\\]|\\.)*'" % r['no'], re.M)
    new, n = pattern.subn(lambda m: m.group(1) + q(clean(r['summary'])), src)
    if n == 1 and new != src:
        src = new
        changed.append(r['no'])
    elif n != 1:
        print('못 찾음:', r['no'])
io.open(path, 'w', encoding='utf-8', newline='').write(src)
print(len(rows), '권, 책 소개를 바꾼 권:', changed)
