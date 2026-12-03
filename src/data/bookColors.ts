/**
 * 책마다의 대표색: 책 페이지(`#/book/N`)의 바탕색과 그 위의 글자색.
 * 앞표지 그림에서 한 번 뽑아 적어 둔 데이터다(`scripts/extractBookColors.ts`, 돌리는 법은 그 파일 머리말).
 * 손으로 고쳐도 된다: 권마다 한 줄.
 * - cover: 표지의 바탕색(#rrggbb, 소문자). 앞표지 그림에서 뽑은 색이다
 * - background: 책 페이지의 바탕색. 2026-11-27부터 표지색 그대로가 아니다: 표지색·면지색과 같지 않되 어울리게,
 *   표지와 같은 색상의 옅은 톤으로 정했다. 값은 `scripts/bgPalette.py`가 만든 `docs/배경색-제안.json`의 권별 추천이다
 *   (테스트 `tests/pageBackground.test.ts`가 둘을 견준다). 표지가 원래 밝은 21·28·32권은 처음에 깊은 톤(어두운 바탕)이었다가
 *   2026-12-02에 밝은 대안으로 바꿨다: `scripts/bgPaletteDark.py`가 만든 `docs/배경색-제안-어두운권.json`에서 편집자가 고른 색
 *   (21권 = 표지보다 더 밝은 같은 색상, 28·32권 = 색상을 50° 옆으로 옮긴 옅은 톤). 이제 어두운 바탕의 권은 없다
 * - text: 그 위의 글자·선·버튼 색. 'ink'(--ink) 또는 'paper'(--paper) 중 대비가 큰 쪽(본문 4.5:1 이상, 테스트가 확인한다)
 * - raw: 대비를 맞추려고 표지색을 조금 조정했던 권에만 적는, 표지에서 뽑은 원래 색(cover의 원래 값)
 */
import type { ReadableColor } from './colorMath'

/** 책 한 권의 색: 책 페이지의 바탕·글자색과, 표지에서 뽑은 색 */
export interface BookColor extends ReadableColor {
  cover: string
}

export const bookColors: Readonly<Record<number, BookColor>> = {
  1: { background: '#ffd1cd', text: 'ink', cover: '#f26660' }, // 나는 매주 시체를 보러 간다
  2: { background: '#d5dcff', text: 'ink', cover: '#4044af' }, // 크로스 사이언스
  3: { background: '#bae9e5', text: 'ink', cover: '#03b6b0' }, // 이토록 아름다운 수학이라면
  4: { background: '#e3d7fc', text: 'ink', cover: '#9c7ad0' }, // 다시 태어난다면, 한국에서 살겠습니까
  5: { background: '#bae6fa', text: 'ink', cover: '#1eb4e6' }, // 왜 칸트인가
  6: { background: '#ecddb5', text: 'ink', cover: '#fece29' }, // 세상을 읽는 새로운 언어, 빅데이터
  7: { background: '#fdd4be', text: 'ink', cover: '#ff9450' }, // 어둠을 뚫고 시가 내게로 왔다
  8: { background: '#e7dfb6', text: 'ink', cover: '#ffe114' }, // 한국 정치의 결정적 순간들
  9: { background: '#c5e2ff', text: 'ink', cover: '#006cb7' }, // 우리는 모두 별에서 왔다
  10: { background: '#c4e7db', text: 'ink', cover: '#007a61' }, // 우리에게는 헌법이 있다
  11: { background: '#ffd0d8', text: 'ink', cover: '#fc86a0' }, // 위기의 지구, 물러설 곳 없는 인간
  12: { background: '#bde5fb', text: 'ink', cover: '#0093c7' }, // 삼국시대, 진실과 반전의 역사
  13: { background: '#cae8c7', text: 'ink', cover: '#34d330' }, // 불온한 것들의 미학
  14: { background: '#e1d7fe', text: 'ink', cover: '#765ab1' }, // 메이지유신을 설계한 최후의 사무라이들
  15: { background: '#ffd1ce', text: 'ink', cover: '#ff595b' }, // 이토록 매혹적인 고전이라면
  16: { background: '#eedcb5', text: 'ink', cover: '#ffc502' }, // 1780년, 열하로 간 정조의 사신들
  17: { background: '#e5ddd2', text: 'ink', cover: '#78664e' }, // 건축, 모두의 미래를 짓다
  18: { background: '#c0e5f3', text: 'ink', cover: '#0487a9', raw: '#0085a8' }, // 사는 게 고통일 때, 쇼펜하우어
  19: { background: '#eddac9', text: 'ink', cover: '#cda076' }, // 음악이 멈춘 순간 진짜 음악이 시작된다
  20: { background: '#e5dec6', text: 'ink', cover: '#8f7f43' }, // 그들은 로마를 만들었고, 로마는 역사가 되었다
  21: { background: '#ffe0ec', text: 'ink', cover: '#f3aeca' }, // 뇌를 읽다, 마음을 읽다
  22: { background: '#ffd2c6', text: 'ink', cover: '#fe8667' }, // AI는 차별을 인간에게서 배운다
  23: { background: '#ebddb5', text: 'ink', cover: '#fdce28' }, // 기업은 누구의 것인가
  24: { background: '#d7ddf3', text: 'ink', cover: '#434e7b' }, // 참을 수 없이 불안할 때, 에리히 프롬
  25: { background: '#d2ddff', text: 'ink', cover: '#5063af' }, // 기억하는 뇌, 망각하는 뇌
  26: { background: '#ffd2c6', text: 'ink', cover: '#ff6f4a' }, // 지속 불가능 대한민국
  27: { background: '#d5dcff', text: 'ink', cover: '#5862b9' }, // SF, 시대정신이 되다
  28: { background: '#eaf2cc', text: 'ink', cover: '#f3c393' }, // 우리는 왜 타인의 욕망을 욕망하는가
  29: { background: '#bce5fe', text: 'ink', cover: '#00a4e3' }, // 마지막 생존 코드, 디지털 트랜스포메이션
  30: { background: '#f8d1ea', text: 'ink', cover: '#d939b3' }, // 저, 감정적인 사람입니다
  31: { background: '#c6e3f7', text: 'ink', cover: '#6bb7e8' }, // 우리는 여전히 공룡시대에 산다
  32: { background: '#ddeddb', text: 'ink', cover: '#fddf85' }, // 내 삶에 예술을 들일 때, 니체
  33: { background: '#bce9e3', text: 'ink', cover: '#00ada3' }, // 동물이 만드는 지구 절반의 세계
  34: { background: '#f3dab6', text: 'ink', cover: '#f8b645' }, // 6번째 대멸종 시그널, 식량 전쟁
  35: { background: '#f8d1e7', text: 'ink', cover: '#f095ce' }, // 매우 작은 세계에서 발견한 뜻밖의 생물학
  36: { background: '#ffd2c8', text: 'ink', cover: '#ee7d65' }, // 지배의 법칙
  37: { background: '#e1d7fe', text: 'ink', cover: '#9578d2' }, // 우리는 지구에 홀로 존재하지 않는다
  38: { background: '#bbe5fd', text: 'ink', cover: '#00a8e6' }, // 왜 늙을까, 왜 병들까, 왜 죽을까
  39: { background: '#c0ead3', text: 'ink', cover: '#019a69' }, // 인간의 시대에 오신 것을 애도합니다
  40: { background: '#cfdffa', text: 'ink', cover: '#1b3c72' }, // 수학이 내 인생에 말을 걸었다
  41: { background: '#c2e9d5', text: 'ink', cover: '#038e63', raw: '#018d62' }, // 벼랑 끝 민주주의를 경험한 나라
  42: { background: '#dddedd', text: 'ink', cover: '#343633' }, // 천문학이라는 위로
  43: { background: '#c7e2f8', text: 'ink', cover: '#63a9dc' }, // 일터를 뒤흔드는 신인류의 등장
  44: { background: '#ffd3c1', text: 'ink', cover: '#da6123' }, // 로마법, 인류 문명의 위대한 유산
  45: { background: '#c0ead1', text: 'ink', cover: '#01a068' }, // 가난한 나라를 돕는 이유
  46: { background: '#ffd3c5', text: 'ink', cover: '#ec6b43' }, // 한비자, 권력의 법칙
  47: { background: '#fed4c0', text: 'ink', cover: '#dc6114' }, // 외계인을 만나는 가장 확실한 방법
  48: { background: '#dddedf', text: 'ink', cover: '#aaabaf' }, // AI는 어떻게 생각하는가 (표지 바탕의 회색, 손으로 뽑음)
}

/** 표지의 색(면지 색을 찾지 못한 권의 면지를 이 색으로 그린다). 없는 권이면 null */
export const coverColorFor = (no: number): string | null => bookColors[no]?.cover ?? null

/** 책 페이지에 넣을 CSS 값: 바탕색과, 글자색 토큰(`var(--ink)` / `var(--paper)`). 없는 권이면 null */
export function pageColorsFor(no: number): { background: string; text: string } | null {
  const c = bookColors[no]
  return c ? { background: c.background, text: `var(--${c.text})` } : null
}
