"""
저자 화면의 서체(고운 돋움 Gowun Dodum, 아스타 산스 Asta Sans. 둘 다 SIL OFL)를 웹용으로 줄인다(2026-12-04): ttf에서 한글 2,350자
(KS X 1001)와 영문·숫자·문장부호만 남겨 `public/fonts/<같은 이름>.woff2`로 쓴다. 쓰는 법: python scripts/subsetFont.py <ttf의 경로>
(fonttools·brotli 필요. 원본 ttf는 저장소에 두지 않는다.) 문구에 2,350자 밖의 글자를 쓰면 그 글자만 Pretendard로 보인다(지금 문구의 '빠트린'의 '빠'·'트'는 2,350자 안이다).
"""
import os
import sys
from fontTools import subset

SRC = sys.argv[1]
OUT = os.path.join('public', 'fonts', os.path.splitext(os.path.basename(SRC))[0] + '.woff2')

chars = set(range(0x20, 0x7F))
for hi in range(0xB0, 0xC9):
    for lo in range(0xA1, 0xFF):
        try:
            chars.add(ord(bytes([hi, lo]).decode('euc-kr')))
        except UnicodeDecodeError:
            pass
chars |= {ord(c) for c in '“”‘’·…—–「」『』〈〉《》°×'}

options = subset.Options()
options.flavor = 'woff2'
options.layout_features = ['*']
font = subset.load_font(SRC, options)
subsetter = subset.Subsetter(options)
subsetter.populate(unicodes=sorted(chars))
subsetter.subset(font)
subset.save_font(font, OUT, options)
print(OUT, len(chars), 'chars')
