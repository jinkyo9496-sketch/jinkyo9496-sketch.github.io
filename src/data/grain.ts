/**
 * 종이 질감(2026-12-04 편집자 요청 "배경에 전부 약간의 질감 … 종이는 약간 헤어리한 느낌이 있잖아요. 페이지 내 주요 색감에
 * 질감을 넣은 버전을 저에게 먼저 보여주세요". 같은 날 고운 결 fine으로 사이트에 반영): 바탕을 칠하는 면(종이색, 책 페이지의 대표색. 책 페이지의 글 칸은 뺀다)에 따로 보이는 것 없이 은은한
 * 종이의 결을 얹는다. 책·사진·글자 위에는 얹지 않는다. 규칙은 `app/grain.css`, 화면에 쓰는 그림은 `assets/paper-grain-*.webp`
 * (`scripts/paperGrain.mjs`가 원본 .svg를 만들고 `scripts/bakeGrain.py`가 화면에 쓰는 .webp로 굽는다: 노이즈로 만든 옅은 얼룩과 고운 알갱이). 테스트 `tests/grain.test.tsx`.
 */

/**
 * 견주어 보는 결 둘(2026-12-04 2차: 섬유를 그린 1차는 편집자가 "너무 인위적"이라 해 없앴다. 편집자가 준 종이 사진 두 장을 따른다):
 * 보풀이 뭉친 듯한 잔 얼룩의 결 / 더 곱고 고른 결. 둘 다 따로 보이는 것 없이 은은하다
 */
export const GRAIN_CHOICES = ['soft', 'fine'] as const
export type Grain = (typeof GRAIN_CHOICES)[number]

/** 사이트에 반영하는가. 켰다(2026-12-04 편집자: "그냥 웹사이트에 반영해달라구"). 끄려면 false로 바꾸고 `tests/grain.test.tsx`의 켜짐 단언을 고친다 */
export const GRAIN_ON = true

/** 얹는 결: 편집자가 고른 고운 결(2026-12-04 "(`?grain=fine`) 느낌 너무 좋아요") */
export const GRAIN_DEFAULT: Grain = 'fine'

/**
 * 얹을 질감(null이면 얹지 않는다). 평소에는 스위치가 켜져 있을 때의 고른 결이고, 개발 서버(`dev`)에서는 주소의
 * `?grain=soft`·`?grain=fine`로 스위치와 상관없이 본다. 빌드한 사이트는 주소를 듣지 않는다
 */
export function grainFromQuery(search: string, dev = false): Grain | null {
  const base = GRAIN_ON ? GRAIN_DEFAULT : null
  if (!dev) return base
  const raw = new URLSearchParams(search).get('grain')
  return GRAIN_CHOICES.find((choice) => choice === raw) ?? base
}
