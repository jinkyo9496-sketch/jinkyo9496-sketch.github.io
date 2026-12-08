"""
서가 아래 '저자' 화면의 사진을 만든다(2026-12-04): `서가 아래 저자/`의 원본을 16:9로 잘라 `public/authors/NN.jpg`로 쓴다.
기준은 46권 사진(가로 16:9, 얼굴과 상반신). 세로로 찍은 사진은 폭을 다 쓰고 머리 위 조금부터 가슴까지를 자른다.
쓰는 법: python scripts/cropAuthorPhotos.py   (Pillow 필요. 사진을 더하면 CROPS에 한 줄 더한다)
"""
import os
from PIL import Image, ImageOps

SRC = '서가 아래 저자'
OUT = os.path.join('public', 'authors')
RATIO = 16 / 9
MAX_W = 1920
# 권 번호 → 잘라 낼 상자의 위쪽 끝(세워 놓은 사진 높이 대비). None이면 사진이 이미 16:9다(가운데에서 자른다)
CROPS = {45: 0.175, 46: None, 47: 0.125, 48: 0.16}
# 권 번호 → 폭 넓히기(왼쪽, 오른쪽: 원본 폭 대비). 세로 사진은 폭을 이미 다 쓰므로, 배경을 거울처럼 이어 붙여 폭을 넓힌 뒤에 자른다.
# 이어 붙인 곳은 흐린 배경뿐이다(원본에 없는 그림). 2026-12-04 편집자 요청:
#  47 "심민섭 교수 확대를 조금만 줄여주세요" → 좌우로 10%씩
#  45 "사람 위치 조금만 오른쪽으로 밀고 왼쪽에 (문장)" → 왼쪽으로만 25%
WIDEN = {45: (0.25, 0), 47: (0.1, 0.1)}


def widen(im, left, right):
    w, h = im.size
    lp, rp = round(w * left), round(w * right)
    out = Image.new('RGB', (w + lp + rp, h))
    out.paste(im, (lp, 0))
    if lp:
        out.paste(ImageOps.mirror(im.crop((0, 0, lp, h))), (0, 0))
    if rp:
        out.paste(ImageOps.mirror(im.crop((w - rp, 0, w, h))), (w + lp, 0))
    return out


for name in sorted(os.listdir(SRC)):
    if not name.lower().endswith(('.jpg', '.jpeg', '.png')):
        continue
    no = int(name[4:6])
    im = ImageOps.exif_transpose(Image.open(os.path.join(SRC, name))).convert('RGB')
    if no in WIDEN:
        im = widen(im, *WIDEN[no])
    w, h = im.size
    cw, ch = (w, round(w / RATIO)) if w / h < RATIO else (round(h * RATIO), h)
    top = CROPS[no]
    y = round((h - ch) / 2) if top is None else min(h - ch, round(h * top))
    x = round((w - cw) / 2)
    box = im.crop((x, y, x + cw, y + ch))
    if cw > MAX_W:
        box = box.resize((MAX_W, round(MAX_W / RATIO)), Image.LANCZOS)
    box.save(os.path.join(OUT, f'{no}.jpg'), quality=84, optimize=True, progressive=True)
    print(no, box.size)
