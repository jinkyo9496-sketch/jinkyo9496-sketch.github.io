import { bookHeightFor, shelfLiftFor } from '../shelf/metrics'

/**
 * 서가 아래 저자 화면(2026-12-04 편집자 요청)의 순수 계산(단위 테스트 `tests/authorsLayout.test.ts`).
 * 서가에서 아래로 가면 화면이 절반 넘게 올라가 책의 아래쪽 5분의 1만 헤더 아래에 남고, 그 아래에 문구와 16:9 사진 줄이
 * 놓인다. 사진은 천천히 왼쪽으로 흐른다. 책의 자리는 서가와 같은 계산(`shelf/metrics.ts`)에서 얻는다.
 * 사진의 크기는 CSS가 남는 높이에서 정한다(`authors.css`): 여기서는 화면을 올릴 양과 저자 칸(문구 + 사진)의 자리만 낸다.
 */
export const AUTHORS = {
  /** 헤더 아래에 남는 책의 높이(책 높이 대비). 처음에는 1/3이었다: "책이 조금 덜 보여도"(2026-12-04 편집자)로 줄였다. 2026-12-08에 0.3·0.33으로 늘렸다가 같은 날 편집자 요청으로 되돌렸다 */
  keep: 0.2,
  /** 책의 아랫선과 문구 사이의 틈(책 높이 대비): 바닥 그림자의 자리이자 문구 앞의 숨 */
  gap: 0.1,
  /** 낮은 창에서도 저자 칸은 이보다 낮아지지 않는다(px) */
  minHeight: 300,
  /** 흐르는 빠르기: 사진 한 장의 간격을 지나가는 시간(초) */
  secondsPerPhoto: 16,
  /** 포인터를 올린 사진의 배율 */
  hoverScale: 1.05,
  /** 커지고 밀리는 시간(ms) */
  hoverMs: 420,
  /** `<` `>`로 넘길 때 남은 거리가 1/e로 줄어드는 시간(ms): 한 장을 넘기는 데 0.6초쯤 */
  glideMs: 130,
  /** 끌기로 치는 최소 거리(px): 이보다 짧으면 누른 것이다 */
  dragStartPx: 6,
  /** 사진 위에서 포인터가 이만큼(ms) 멈춰 있으면 포인터 옆에 안내 글이 나온다(2026-12-07) */
  hintStillMs: 250,
  /** 안내 글이 타이핑되듯 나오는 빠르기: 한 글자에 걸리는 시간(ms). 서가·책 페이지의 안내 글(`chrome/PointerHint.tsx`의 `POINTER_HINT.charMs`)과 같은 값이다(2026-12-07 편집자 요청으로 35 → 70. "강의 들으러 가기" 아홉 자가 0.56초에 다 찍힌다) */
  hintCharMs: 70,
  /** 안내 글이 나온 뒤 포인터가 이만큼(px) 넘게 움직이면 거둔다(손떨림은 봐준다) */
  hintSlackPx: 4,
  /** 포인터와 안내 글 사이(px) */
  hintGapPx: 14,
  /** 안내 글이 들어갈 폭(px. 상자까지 든 폭 약 125 + 여유): 포인터 오른쪽에 이만큼이 없으면 왼쪽에 놓는다 */
  hintRoomPx: 144,
} as const

/**
 * 사이트 소개(2026-12-08 편집자 요청): 저자 화면에서 한 번 더 내리면 화면이 더 올라가 '듣는 서가명강'(저자 칸의 위)이
 * 헤더 바로 아래에 닿고, 올린 만큼 화면 아래에 선 한 줄과 사이트 소개(`about/`)가 드러난다.
 */
export const ABOUT = {
  /** 헤더와 '듣는 서가명강' 사이(px) */
  pad: 20,
  /**
   * 사이트 소개 칸이 내용을 다 담는 최소 높이(px). 올린 양이 이보다 작으면(낮은 창) 제목은 그대로 헤더 아래에 두고,
   * 모자란 만큼 사이트 소개 화면에서 저자 칸(사진 줄)을 줄인다(`squeeze`. 2026-12-08 검수 지적: 제목이 헤더에 잘렸다)
   */
  minHeight: 150,
  /** 좁은 창(`narrowWidth` 이하)에서는 소개 글이 여러 줄로 접혀 더 높다(`about.css`의 좁은 화면 규칙과 같은 폭) */
  minHeightNarrow: 256,
  narrowWidth: 760,
} as const

export interface AuthorsInput {
  /** 서가 화면의 위에서 서가 칸(`.shelf`)의 위까지(px) */
  rowTop: number
  /** 서가 칸의 높이(px). 재지 못했으면 0 */
  rowHeight: number
  viewportWidth: number
  viewportHeight: number
  /** 가장 넓은 앞표지의 가로/세로(서가가 책 높이를 정할 때 쓰는 값) */
  coverAspect: number
  /** 헤더의 높이(px) */
  headerHeight: number
}

export interface AuthorsLayout {
  /** 저자 화면에서 서가 화면을 위로 올리는 양(px): 책의 아래쪽 `keep`이 헤더 바로 아래에 남는다 */
  shift: number
  /** 저자 칸의 위: 저자 화면 자리(서가 화면 바로 아래 칸)의 위에서 잰 값(px). 서가 화면 안으로 올라와 있어 음수다 */
  top: number
  /** 저자 칸의 높이(px): 화면의 맨 아래까지(아래 여백은 CSS가 둔다) */
  height: number
  /** 사이트 소개 화면에서 저자 화면보다 더 올리는 양(px) = 화면 아래에 드러나는 사이트 소개 칸의 높이 */
  lift: number
  /** 사이트 소개 화면에서 저자 칸을 줄이는 양(px): 소개 칸의 최소 높이에 올린 양이 모자란 만큼. 넉넉하면 0 */
  squeeze: number
}

/** 서가 칸을 재지 못했으면(jsdom) null: CSS의 기본값(화면의 절반)으로 놓인다 */
export function authorsLayoutFor(input: AuthorsInput): AuthorsLayout | null {
  const { rowTop, rowHeight, viewportWidth, viewportHeight, headerHeight } = input
  if (!(rowHeight > 0)) return null
  const bookHeight = bookHeightFor(input)
  const bookBottom = rowTop + rowHeight / 2 - shelfLiftFor(rowHeight, bookHeight) + bookHeight / 2
  const shift = bookBottom - bookHeight * AUTHORS.keep - headerHeight
  /** 저자 칸의 위(서가 화면 안에서 잰 값) */
  const top = bookBottom + bookHeight * AUTHORS.gap
  /** 저자 화면에서 저자 칸의 위(화면 기준)는 헤더 + 남은 책 + 틈이다: 그것을 헤더 아래 `ABOUT.pad`까지 올린다 */
  const lift = Math.max(0, top - shift - headerHeight - ABOUT.pad)
  const need = viewportWidth <= ABOUT.narrowWidth ? ABOUT.minHeightNarrow : ABOUT.minHeight
  const squeeze = Math.max(0, need - lift)
  return { shift, top: top - viewportHeight, height: Math.max(AUTHORS.minHeight, viewportHeight - (top - shift)), lift, squeeze }
}

const px = (n: number) => `${Math.round(n * 10) / 10}px`

/** CSS에 넘기는 값(`authors.css`·`index.css`가 쓴다). 재지 못했으면 아무것도 넣지 않는다 */
export function authorsStyle(layout: AuthorsLayout | null): Record<string, string> {
  if (!layout) return {}
  return {
    '--authors-shift': px(layout.shift),
    '--authors-top': px(layout.top),
    '--authors-h': px(layout.height),
    '--about-lift': px(layout.lift),
    '--about-squeeze': px(layout.squeeze),
  }
}

/** 한 프레임을 길어야 이만큼으로 친다(ms): 가려졌던 탭에서 돌아와도 줄이 튀지 않는다 */
const MAX_FRAME_MS = 100

const frame = (dtMs: number) => Math.min(Math.max(dtMs, 0), MAX_FRAME_MS)

/** 0 이상 `loop` 미만으로 접는다 */
export const wrap = (offset: number, loop: number) => (loop > 0 ? ((offset % loop) + loop) % loop : 0)

/**
 * 흐른 거리(px)의 다음 값. `pitch` = 사진 한 장의 간격(폭 + 틈), `loop` = 한 바퀴(사진 수 × 간격): 넘으면 처음으로 이어진다.
 * 잴 수 없으면(0) 0
 */
export function flowStep(offset: number, dtMs: number, pitch: number, loop: number): number {
  if (!(pitch > 0) || !(loop > 0)) return 0
  return wrap(offset + (pitch / AUTHORS.secondsPerPhoto) * (frame(dtMs) / 1000), loop)
}

/** `<`(-1)·`>`(+1)로 갈 자리(px): 그 방향으로 가장 가까운 사진의 시작. 이미 시작에 있으면(1px 안) 한 장 더 */
export function stepTarget(offset: number, pitch: number, dir: 1 | -1): number {
  if (!(pitch > 0)) return offset
  return dir > 0 ? (Math.floor((offset + 1) / pitch) + 1) * pitch : (Math.ceil((offset - 1) / pitch) - 1) * pitch
}

/** 넘기는 움직임의 다음 값: 남은 거리가 `glideMs`마다 1/e로 준다. 0.5px 안이면 닿은 것이다 */
export function glideStep(offset: number, target: number, dtMs: number): number {
  const rest = target - offset
  if (Math.abs(rest) < 0.5) return target
  return target - rest * Math.exp(-frame(dtMs) / AUTHORS.glideMs)
}
