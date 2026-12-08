"""
종이 질감 그림을 굽는다(`src/data/grain.ts`): `src/assets/paper-grain-*.svg`(노이즈 필터가 든 원본,
`node scripts/paperGrain.mjs`가 만든다)를 크롬으로 한 번 그려 투명한 바탕의 무손실 WebP로 남긴다:
화면 배율 1배용 `paper-grain-*.webp`(420px)와 2배용 `paper-grain-*-2x.webp`(840px). SVG는 기기 픽셀 해상도로 노이즈를 그리므로
1배 그림 하나를 늘려 쓰면 배율 125~200%인 화면에서 고운 알갱이가 무뎌진다: `grain.css`가 `image-set`으로 배율에 맞는 것을 고른다.
화면은 구운 그림만 쓴다: 필터가 든 SVG를 바탕 그림으로 쓰면 브라우저가 그 면을 다시 칠할 때 필터를 다시 계산할 수 있다(렉의 유력한 원인)
(2026-12-04 편집자: "렉이 좀 심해진 것 같은 … 최적화를 해주세요").

실행:  node scripts/paperGrain.mjs  →  python scripts/bakeGrain.py
필요: 크롬 또는 엣지(설치된 것을 찾는다), Pillow
"""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

TILE = 420
ASSETS = Path(__file__).resolve().parent.parent / "src" / "assets"
BROWSERS = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]


def browser() -> str:
    for path in BROWSERS:
        if os.path.exists(path):
            return path
    sys.exit("크롬이나 엣지를 찾지 못했습니다.")


def bake(svg: Path, exe: str, scale: int) -> Path:
    with tempfile.TemporaryDirectory() as tmp:
        png = Path(tmp) / "tile.png"
        subprocess.run(
            [
                exe,
                "--headless=new",
                "--disable-gpu",
                "--hide-scrollbars",
                f"--force-device-scale-factor={scale}",
                f"--user-data-dir={Path(tmp) / 'profile'}",
                f"--window-size={TILE},{TILE}",
                "--default-background-color=00000000",
                f"--screenshot={png}",
                svg.as_uri(),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        if not png.exists():
            sys.exit(f"{svg.name}: 크롬이 그림을 남기지 않았습니다.")
        tile = Image.open(png).convert("RGBA")
        side = TILE * scale
        if tile.size != (side, side):
            sys.exit(f"{svg.name}: 크기가 {tile.size}입니다({side}×{side}이어야 합니다).")
        if tile.getchannel("A").getextrema()[1] > 64:
            sys.exit(f"{svg.name}: 바탕이 칠해졌습니다(투명해야 합니다).")
        out = svg.with_name(svg.stem + ("" if scale == 1 else f"-{scale}x") + ".webp")
        tile.save(out, lossless=True, quality=100, method=6)
        return out


if __name__ == "__main__":
    exe = browser()
    for svg in sorted(ASSETS.glob("paper-grain-*.svg")):
        for scale in (1, 2):
            out = bake(svg, exe, scale)
            print(f"{out.name}: {out.stat().st_size:,}바이트")
