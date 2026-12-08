/**
 * 종이 질감 그림을 만든다(`src/data/grain.ts`): 이어 붙는 SVG 타일.
 * 2026-12-04 2차: 섬유를 한 가닥씩 그린 1차는 편집자가 "너무 인위적"이라 했다. 편집자가 준 종이 사진 두 장처럼
 * 따로 보이는 것 없이 면 전체가 은은하게 얼룩지는 결만 남긴다: 넓게 번지는 옅은 얼룩 + 고운 알갱이(둘 다 노이즈).
 * 바탕은 칠하지 않는다: 어두운 쪽과 밝은 쪽을 반투명으로만 얹어 어떤 색 위에서도 그 색이 보인다.
 * 씨앗이 정해져 있어 다시 돌려도 같은 그림이 나온다.  실행: node scripts/paperGrain.mjs
 */
import { writeFileSync } from 'node:fs'

const TILE = 420
/**
 * 겹마다: 노이즈의 굵기(baseFrequency, 가로 세로)와 겹 수, 진하기(dark·light = 노이즈의 밝기가 가운데(0.5)에서 0.25만큼
 * 벗어난 자리의 알파. 가장 진한 값이 아니다: 노이즈는 드물게 0.05~0.95까지 가서 가장 진한 곳은 이 값의 두 배쯤이다).
 * soft: 편집자의 첫째 사진(보풀이 뭉친 듯한 잔 얼룩). fine: 둘째 사진(더 곱고 고른, 살짝 엠보가 있는 결)
 */
const KINDS = {
  soft: [
    { freq: '0.11 0.13', octaves: 3, dark: 0.038, light: 0.06 },
    { freq: '0.02 0.025', octaves: 2, dark: 0.012, light: 0.02 },
    { freq: '0.85', octaves: 2, dark: 0.02, light: 0.03 },
  ],
  fine: [
    { freq: '0.42 0.5', octaves: 2, dark: 0.03, light: 0.05 },
    { freq: '0.015 0.02', octaves: 2, dark: 0.01, light: 0.015 },
    { freq: '1.2', octaves: 1, dark: 0.02, light: 0.03 },
  ],
}

const n = (v) => Math.round(v * 1000) / 1000

/** 노이즈 한 겹: 어두운 곳에는 검정, 밝은 곳에는 흰색을 그 깊이만큼의 알파로(가운데 밝기에서는 아무것도 없다) */
function layer({ freq, octaves, dark, light }, id, seed) {
  // 노이즈의 밝기 N은 0.5 둘레에 몰려 있다(대부분 0.25~0.75, 드물게 0.05~0.95). 알파 = k × (0.5 − N) (어두운 쪽), k × (N − 0.5) (밝은 쪽)
  const kd = n(dark / 0.25)
  const kl = n(light / 0.25)
  return (
    `<filter id="d${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="${octaves}" seed="${seed}" stitchTiles="stitch"/>` +
    `<feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -${kd} 0 0 0 ${n(kd / 2)}"/></filter>` +
    `<filter id="l${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="${octaves}" seed="${seed}" stitchTiles="stitch"/>` +
    `<feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 ${kl} 0 0 0 -${n(kl / 2)}"/></filter>` +
    `<rect width="${TILE}" height="${TILE}" filter="url(#d${id})"/><rect width="${TILE}" height="${TILE}" filter="url(#l${id})"/>`
  )
}

let seed = 2026
for (const [name, layers] of Object.entries(KINDS)) {
  const body = layers.map((l, i) => layer(l, i, seed++)).join('')
  writeFileSync(`src/assets/paper-grain-${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}" viewBox="0 0 ${TILE} ${TILE}">${body}</svg>\n`)
}
