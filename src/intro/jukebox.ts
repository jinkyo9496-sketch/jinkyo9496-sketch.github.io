/**
 * 웰컴의 주크박스(2026-12-07 스펙 확정. `docs/TODO.md`의 "웰컴의 주크박스")의 순수 계산: 박자, 다음에 뽑을 책, 화면 배치.
 * DOM·시간·무작위를 직접 쓰지 않는다(무작위는 0~1의 값을 인자로 받는다). 단위 테스트 `tests/jukebox.test.ts`,
 * 상태 흐름·넣는 환경은 `tests/jukeboxFlow.test.ts`. 단계를 시간에 따라 넘기는 것은 `useJukebox.ts`.
 * 값은 편집자가 승인한 예시 `prototype/intro-jukebox.html`의 것에서 시작한다(화면에서 보며 조정한다).
 */
import { computeShelfLayout, type LayoutBook } from '../shelf/layout'
import type { SceneJukebox } from '../shelf3d/sceneTypes'

/**
 * 책이 올라오고 돌아가는 두 단계의 시간(ms. 2026-12-07 편집자 조정: 책이 줄에서 다 뽑혀 올라온 뒤에 돈다).
 * 올라올 때: 책등을 보인 채 줄 위로 다 뽑히고(`pullMs`) → 앞표지 쪽으로 돌며 상자에 놓인다(`turnMs`).
 * 돌아갈 때는 거꾸로: 책등 쪽으로 다 돌며 줄 위로 가고(`backMs`) → 줄로 내려간다(`sinkMs`)
 */
const LIFT_STEPS = { pullMs: 500, turnMs: 600, backMs: 400, sinkMs: 400 } as const

/** 박자(ms)와 한 번에 도는 권수. 예시의 `T`에서 시작해 편집자가 화면을 보며 조정했다 */
export const JUKEBOX = {
  /** 점 넷이 다 찍힌 뒤: 로고가 빠지고 줄이 돌기 시작하는 때 */
  startAt: 2300,
  /** 줄이 한 번 도는 시간 = 이 값 + 권수 × `spinPerBookMs`(`spinMs`) */
  spinBaseMs: 900,
  spinPerBookMs: 80,
  /** 한 번에 도는 권수: 이 사이에서 그때그때 무작위 */
  spinMin: 4,
  spinMax: 20,
  /** 처음 뽑는 책의 범위(권 번호. 2026-12-07 편집자 조정): 이 사이에서 무작위. 줄의 양옆이 책으로 차 보인다 */
  firstFrom: 20,
  firstTo: 40,
  /** 책이 책등을 보인 채 줄 위로 다 뽑혀 올라오는 시간 */
  pullMs: LIFT_STEPS.pullMs,
  /** 다 올라온 책이 앞표지 쪽으로 돌며 상자에 놓이는 시간 */
  turnMs: LIFT_STEPS.turnMs,
  /** 책이 뽑혀 올라와 놓이기까지 = `pullMs` + `turnMs` */
  liftMs: LIFT_STEPS.pullMs + LIFT_STEPS.turnMs,
  /** 문장이 타이핑되듯 나올 때 한 글자의 간격. 책이 놓인 뒤에 시작한다 */
  typeCharMs: 40,
  /** 문장이 다 나온 뒤 한 권이 더 머무는 시간. 한 권에 머무는 시간 = 글자 수 × `typeCharMs` + 이 값(`jukeboxStayMs`) */
  holdMs: 3600,
  /** 글이 걷히는 시간 */
  outMs: 260,
  /** 돌아갈 때: 책등 쪽으로 다 돌며 줄 위로 가는 시간 */
  backMs: LIFT_STEPS.backMs,
  /** 돌아갈 때: 책등을 보인 채 줄로 내려가는 시간 */
  sinkMs: LIFT_STEPS.sinkMs,
  /** 책이 줄로 돌아가는 시간 = `backMs` + `sinkMs` */
  dropMs: LIFT_STEPS.backMs + LIFT_STEPS.sinkMs,
} as const

/** 왼쪽 위로 빠진 로고 묶음의 크기 비율(처음 가운데에서는 1) */
export const JUKEBOX_LOCKUP_SCALE = 0.62

/**
 * 줄이 `count`권을 도는 시간(ms): 4권 1220 ~ 20권 2500. 처음 뽑는 책(20~40권)은 줄의 제자리에서 20권 넘게 떨어져 있을 수
 * 있다: 그때도 20권의 시간(2500)을 넘지 않는다
 */
export function spinMs(count: number): number {
  return JUKEBOX.spinBaseMs + Math.min(Math.max(0, count), JUKEBOX.spinMax) * JUKEBOX.spinPerBookMs
}

/** 문장을 세는 글자 수(타이핑되는 글자: 빈칸도 한 글자). 문장이 없으면 0 */
export function quoteChars(quote: string | null | undefined): number {
  return quote ? [...quote].length : 0
}

/** `chars`글자의 문장이 다 타이핑되는 시간(ms) */
export function jukeboxTypeMs(chars: number): number {
  return Math.max(0, chars) * JUKEBOX.typeCharMs
}

/** 한 권에 머무는 시간(ms): 문장이 다 타이핑된 뒤에 `holdMs`. 문장이 길수록 오래 머문다 */
export function jukeboxStayMs(chars: number): number {
  return jukeboxTypeMs(chars) + JUKEBOX.holdMs
}

/** 타이핑이 시작된 뒤 `elapsedMs`가 지났을 때 나와 있는 글자 수: 시작하자마자 첫 글자, 그 뒤 `typeCharMs`마다 한 글자 */
export function typedChars(elapsedMs: number, total: number): number {
  if (!(elapsedMs >= 0)) return 0
  return Math.min(Math.max(0, total), Math.floor(elapsedMs / JUKEBOX.typeCharMs) + 1)
}

/**
 * 처음 뽑는 책의 순번(0부터. 2026-12-07 편집자 조정): `firstFrom`~`firstTo`권(20~40권) 가운데 무작위 값 `random`(0~1)으로
 * 고르게 고른다. 주크박스가 시작할 때마다(페이지가 처음 떴을 때, 웰컴에 돌아왔을 때) 쓴다.
 * 권 번호가 아니라 순번으로 센다(20권 = 순번 19). 책이 40권보다 적으면 있는 데까지(20권~마지막 권),
 * 20권보다 적으면 가운데 책(양옆이 가장 고르게 찬다), 책이 없으면 0.
 * `pickable`(순번마다 문장이 있는가)을 주면 문장이 있는 책만 고른다(2026-12-09 편집자 요청. `jukeboxText.ts`의 `jukeboxPickable`)
 */
export function jukeboxFirstIndex(count: number, random: number, pickable?: readonly boolean[]): number {
  if (count < 1) return 0
  const from = JUKEBOX.firstFrom - 1
  const to = Math.min(JUKEBOX.firstTo, count) - 1
  // 문장이 없는 책은 뽑지 않는다(2026-12-09): 범위 안의 뽑을 수 있는 책 가운데서 고르고, 범위 안에 없으면 전체에서.
  // 뽑을 수 있는 책이 하나도 없거나 목록을 주지 않으면 전과 같다
  if (pickable) {
    const all = Array.from({ length: count }, (_, i) => i).filter((i) => pickable[i])
    const inRange = all.filter((i) => i >= from && i <= to)
    const pool = inRange.length > 0 ? inRange : all
    if (pool.length > 0) return pool[Math.min(pool.length - 1, Math.max(0, Math.floor(random * pool.length)))]
  }
  if (to < from) return Math.floor((count - 1) / 2)
  const span = to - from + 1
  return from + Math.min(span - 1, Math.max(0, Math.floor(random * span)))
}

export interface JukeboxPick {
  /** 다음에 뽑을 책의 순번(0부터) */
  index: number
  /** 지금 책에서 떨어진 권수(줄이 도는 권수) */
  steps: number
  /** 간 방향: -1 = 왼쪽(번호가 작은 쪽), 1 = 오른쪽(번호가 큰 쪽), 0 = 갈 곳이 없어 제자리 */
  direction: -1 | 0 | 1
}

/**
 * 다음에 뽑을 책(Q12: 서가는 한 줄이라 감기지 않는다).
 * `randomSteps`(0~1)로 권수 `spinMin`~`spinMax`를 고르게 고르고, `randomSide`(0~1)로 방향을 고른다(0.5 미만 = 왼쪽).
 * 그 방향으로 그만큼 갈 수 없으면(1권·마지막 권을 넘으면) 반대쪽으로 간다. 책이 `2 × spinMax`권을 넘으면(지금 48권)
 * 어느 책에서든 한쪽으로는 반드시 갈 수 있다.
 * 책이 적어 어느 쪽으로도 그만큼 못 가면 더 멀리 갈 수 있는 쪽의 끝까지 간다(양쪽이 같으면 고른 쪽. 이때는 권수가
 * `spinMin`보다 적을 수 있다). 한 권뿐이거나 책이 없으면 제자리(권수 0, 방향 0).
 */
export function nextPick(
  current: number,
  count: number,
  randomSteps: number,
  randomSide: number,
  pickable?: readonly boolean[],
): JukeboxPick {
  const plain = plainPick(current, count, randomSteps, randomSide)
  if (!pickable || pickable[plain.index] || plain.direction === 0) return plain
  // 고른 자리의 책에 문장이 없다(2026-12-09): 뽑을 수 있는 다른 책 가운데 (1) 같은 방향·4~20권 안, (2) 어느 방향이든
  // 4~20권 안, (3) 어디든 순서로, 고른 자리에 가장 가까운 책(같으면 지금 책에 가까운 쪽). 없으면 고른 그대로
  const others = Array.from({ length: count }, (_, i) => i).filter((i) => i !== current && pickable[i])
  const within = (i: number) => {
    const d = Math.abs(i - current)
    return d >= JUKEBOX.spinMin && d <= JUKEBOX.spinMax
  }
  const nearest = (list: number[]) =>
    list.reduce<number | null>((best, i) => {
      if (best === null) return i
      const a = Math.abs(i - plain.index)
      const b = Math.abs(best - plain.index)
      return a < b || (a === b && Math.abs(i - current) < Math.abs(best - current)) ? i : best
    }, null)
  const target =
    nearest(others.filter((i) => within(i) && Math.sign(i - current) === plain.direction)) ??
    nearest(others.filter(within)) ??
    nearest(others)
  if (target === null) return plain
  return { index: target, steps: Math.abs(target - current), direction: Math.sign(target - current) as -1 | 1 }
}

/** 문장을 따지지 않고 고른 자리(`nextPick`의 첫걸음) */
function plainPick(current: number, count: number, randomSteps: number, randomSide: number): JukeboxPick {
  if (count < 2) return { index: current, steps: 0, direction: 0 }
  const span = JUKEBOX.spinMax - JUKEBOX.spinMin + 1
  // 무작위 값이 1이어도(Math.random은 1을 주지 않지만) spinMax를 넘지 않게
  const steps = JUKEBOX.spinMin + Math.min(span - 1, Math.max(0, Math.floor(randomSteps * span)))
  const side: -1 | 1 = randomSide < 0.5 ? -1 : 1
  /** 그 방향으로 끝까지 남은 권수 */
  const room = (direction: -1 | 1) => (direction < 0 ? current : count - 1 - current)
  const go = (direction: -1 | 1, by: number): JukeboxPick => ({ index: current + direction * by, steps: by, direction })

  if (room(side) >= steps) return go(side, steps)
  const other: -1 | 1 = side < 0 ? 1 : -1
  if (room(other) >= steps) return go(other, steps)
  // 책이 적다: 더 멀리 갈 수 있는 쪽의 끝까지
  const far = room(other) > room(side) ? other : side
  return go(far, room(far))
}

/**
 * 아랫선 위에 비워 두는 자리(px): 아랫선(앞표지·영상의 아래)이 비치는 책 머리의 윗선에서 이만큼 위에 놓인다.
 * 예시에서는 '예시 화면' 줄(`[ 처음부터 ]` 버튼)의 자리였다. 실제 화면에는 그 줄이 없으니 화면에서 보며 조정할 값이다
 */
export const JUKEBOX_BOTTOM_GAP = 56

/**
 * 조작부(일시정지 · `다음`. 2026-12-08 편집자 요청)의 치수(px. `intro.css`의 `.juke__pause`·`.juke__next`와 같은 값: 테스트
 * `tests/jukeboxLook.test.ts`). 일시정지 그림의 크기는 전에 있던 문장 카드의 삼각형(2026-12-08에 없앴다)에 맞춰 정했다
 */
export const JUKEBOX_CONTROLS = {
  /** 버튼의 누르는 영역(일시정지의 가로, `다음`의 가장 좁은 가로. 세로는 문장 상자와 한 마디 사이의 간격이 이보다 좁으면 그 간격만큼) */
  hit: 44,
  /** 일시정지 그림(세로 막대 둘. 멈춘 동안에는 재생 삼각형)의 크기 */
  glyphW: 11,
  glyphH: 14,
} as const

/** 화면 폭·높이에 대한 비율들(예시의 값) */
const RATIO = {
  /** 바깥 여백(좌우 같다): 폭의 3% */
  margin: 0.03,
  /** 돌린 글(부제·소속·저자)의 글자 크기: 폭·높이 가운데 작은 쪽 */
  subSize: { width: 0.0125, height: 0.026 },
  /** 돌린 글 한 줄이 차지하는 폭 = 글자 크기 × 줄 높이 */
  sideLine: 1.25,
  /** 하나뿐인 간격(앞표지 ↔ 돌린 글, 도서명 ↔ 앞표지, 영상 ↔ 문장): 높이의 5% */
  coverGap: 0.05,
  /** 도서명의 글자 크기와 줄 높이 */
  titleSize: { width: 0.0195, height: 0.039 },
  titleLine: 1.15,
  /** 맨 윗선: 높이의 4.5% */
  textTop: 0.045,
  /** 앞표지 폭의 상한: 폭의 29% */
  coverMaxWidth: 0.29,
  /** 문장의 글자 크기(2026-12-09 편집자 요청으로 2.45%·5.1% → 2.2%·4.6% → 2%·4.2%) */
  quoteSize: { width: 0.02, height: 0.042 },
  /** 넓은 화면에서 문장의 양옆을 띄우는 양과, '넓다'의 기준(문장의 폭이 화면 폭의 28% 이상 남는가) */
  quoteLeft: 0.065,
  quoteRight: 0.063,
  quoteMinWidth: 0.28,
  /** 문장(과 편집자의 한 마디)의 왼쪽 선을 오른쪽으로 더 옮기는 양: 폭의 1%(2026-12-07 편집자 조정. 영상과의 사이가 그만큼 넓어진다) */
  quoteNudge: 0.01,
  /** 도서명이 왼쪽으로 로고 묶음에 닿기 전에 남기는 틈 */
  titleClear: 0.02,
} as const

export interface JukeboxLayoutInput {
  /** 화면(웰컴 자리)의 폭과 높이(px) */
  width: number
  height: number
  /** 아래에 비치는 책 머리의 높이(px) */
  peek: number
  /** 앞표지의 가로/세로 */
  coverAspect: number
  /** 줄어들기 전(가운데에 있을 때) 로고 묶음의 크기(px) */
  lockupWidth: number
  lockupHeight: number
}

/** 상자 하나(px) */
export interface JukeboxBox {
  left: number
  top: number
  width: number
  height: number
}

export interface JukeboxLayout {
  /** 화면(웰컴 자리)의 폭과 높이 */
  width: number
  height: number
  /** 바깥 여백: 왼쪽 */
  margin: number
  /** 바깥 여백: 오른쪽(왼쪽과 같다) */
  edge: number
  /** 돌린 글의 글자 크기와 그 한 줄의 폭 */
  subSize: number
  sideW: number
  /** 하나뿐인 간격 */
  coverGap: number
  /** 도서명의 글자 크기 */
  titleSize: number
  /** 맨 윗선: 도서명·돌린 글의 위 */
  textTop: number
  /** 도서명과 앞표지가 끝나는 오른쪽 선 */
  titleRight: number
  /** 도서명이 왼쪽으로 쓸 수 있는 폭(넘으면 글자를 줄인다): 로고 묶음에 닿기 전까지 */
  titleRoom: number
  /** 아랫선이 내려갈 수 있는 끝: 비치는 책 머리의 윗선에서 `JUKEBOX_BOTTOM_GAP`만큼 위 */
  bottomMax: number
  /** 둘째 윗선: 앞표지의 위 = 문장의 위 = 로고 묶음의 위 */
  coverTop: number
  coverH: number
  coverW: number
  /** 아랫선: 앞표지의 아래 = 영상의 아래 */
  baseLine: number
  coverLeft: number
  /** 책이 뽑히는 자리(가로 가운데) = 앞표지의 가운데 */
  slotX: number
  /** 왼쪽 위로 빠진 로고 묶음의 왼쪽 위 */
  away: { x: number; y: number }
  /** 빠진 뒤(줄어든) 로고 묶음의 크기와 오른쪽 끝 */
  lockW: number
  lockH: number
  lockRight: number
  /** 문장의 양옆을 넉넉히 띄울 수 있는 넓은 화면인가 */
  roomy: boolean
  /** 문장의 왼쪽·오른쪽 */
  qLeft: number
  qRight: number
  /** 영상의 아래(= 아랫선)와 크기(16:9) */
  videoBottom: number
  videoW: number
  videoH: number
  /** 문장의 글자 크기(긴 문장은 화면에서 상자에 들 때까지 줄인다) */
  quoteSize: number
  /** 문장 상자: 둘째 윗선부터 편집자의 한 마디의 위에서 간격만큼 위까지 */
  quote: JukeboxBox
  /** 편집자의 한 마디 상자: 왼쪽·오른쪽은 문장과 같고, 위·아래는 영상과 같다(영상이 없는 권에서도 같은 자리) */
  note: JukeboxBox
  /**
   * 조작부(일시정지 · `다음`)의 상자(2026-12-08): 아래 끝은 편집자의 한 마디의 윗선, 일시정지 그림(버튼의 가운데에 놓인다)의
   * 왼쪽 끝이 문장의 시작선에 온다(누르는 영역의 여백만큼 왼쪽으로 붙인다). 문장 상자와 한 마디 사이의 간격(`coverGap`) 안에만
   * 놓여 긴 문장이 버튼 위에 얹히지 않는다: 높이는 `JUKEBOX_CONTROLS.hit`이되 간격이 그보다 좁으면 간격만큼.
   * 폭은 일시정지의 44px에 `다음`의 가장 좁은 폭 44px을 더한 것이다(`다음`의 실제 폭은 글자가 정한다)
   */
  controls: JukeboxBox
  /** 영상 상자 */
  video: JukeboxBox
  /** 앞표지 상자 */
  cover: JukeboxBox
}

/**
 * 기준선 넷의 배치(예시 스크립트의 치수 계산에서 시작해 2026-12-07 편집자가 화면을 보며 조정했다):
 * 맨 윗선(도서명·돌린 글의 위) / 둘째 윗선(문장의 첫 줄 = 앞표지의 위 = 로고 묶음의 위) /
 * 가운데 세로선(영상의 오른쪽 + 간격 + 폭의 1% = 문장·편집자의 한 마디의 왼쪽) /
 * 아랫선(앞표지의 아래 = 영상의 아래 = 편집자의 한 마디의 아래).
 * 바깥 여백은 좌우가 같고 간격은 `coverGap` 하나다(문장 ↔ 편집자의 한 마디도 같은 간격)
 */
export function jukeboxLayoutFor({ width: W, height: H, peek, coverAspect, lockupWidth, lockupHeight }: JukeboxLayoutInput): JukeboxLayout {
  const margin = W * RATIO.margin
  const edge = margin
  const subSize = Math.min(W * RATIO.subSize.width, H * RATIO.subSize.height)
  const sideW = subSize * RATIO.sideLine
  const coverGap = H * RATIO.coverGap
  const titleSize = Math.min(W * RATIO.titleSize.width, H * RATIO.titleSize.height)
  const textTop = H * RATIO.textTop
  const titleRight = W - edge - sideW - coverGap

  // 앞표지는 아랫선까지 키운다. 화면이 세로로 길어 폭이 너무 넓어지면 폭을 막고, 아랫선을 앞표지의 아래로 올린다
  const bottomMax = H - peek - JUKEBOX_BOTTOM_GAP
  const coverTop = textTop + titleSize * RATIO.titleLine + coverGap
  const coverH = Math.min(bottomMax - coverTop, (W * RATIO.coverMaxWidth) / coverAspect)
  const coverW = coverH * coverAspect
  const baseLine = coverTop + coverH
  const coverLeft = titleRight - coverW
  const slotX = coverLeft + coverW / 2

  // 로고 묶음: 위를 앞표지의 윗선(둘째 윗선)에, 왼쪽을 바깥 여백에 맞추고 줄인다(2026-12-07 편집자 조정: 맨 윗선에서 내렸다)
  const away = { x: margin, y: coverTop }
  const lockW = lockupWidth * JUKEBOX_LOCKUP_SCALE
  const lockH = lockupHeight * JUKEBOX_LOCKUP_SCALE
  const lockRight = away.x + lockW
  const titleRoom = titleRight - (lockRight + W * RATIO.titleClear)

  // 문장: 로고 묶음의 오른쪽과 앞표지의 왼쪽 사이. 좁은 화면에서는 양옆 간격을 줄여 폭을 지킨다
  const roomy = coverLeft - lockRight - W * (RATIO.quoteLeft + RATIO.quoteRight) >= W * RATIO.quoteMinWidth
  /** 옮기기 전의 왼쪽 선: 영상의 오른쪽은 여기서 간격만큼 떨어진 자리 그대로다 */
  const qLeftBase = lockRight + (roomy ? W * RATIO.quoteLeft : coverGap)
  const qLeft = qLeftBase + W * RATIO.quoteNudge
  const qRight = coverLeft - (roomy ? W * RATIO.quoteRight : coverGap)
  const quoteSize = Math.min(W * RATIO.quoteSize.width, H * RATIO.quoteSize.height)

  // 영상: 아래는 아랫선, 오른쪽은 (옮기기 전) 문장의 왼쪽에서 간격만큼 떨어진 세로선. 위로는 줄어든 로고 묶음에서 간격만큼 아래까지
  const videoBottom = baseLine
  const videoW = Math.min(qLeftBase - coverGap - away.x, ((videoBottom - (away.y + lockH + coverGap)) * 16) / 9)
  const videoH = (videoW * 9) / 16
  const videoTop = videoBottom - videoH

  // 조작부: 한 마디의 윗선(= 영상의 위) 바로 위, 문장 상자와의 간격 안
  const controlsH = Math.min(JUKEBOX_CONTROLS.hit, coverGap)

  return {
    width: W,
    height: H,
    margin,
    edge,
    subSize,
    sideW,
    coverGap,
    titleSize,
    textTop,
    titleRight,
    titleRoom,
    bottomMax,
    coverTop,
    coverH,
    coverW,
    baseLine,
    coverLeft,
    slotX,
    away,
    lockW,
    lockH,
    lockRight,
    roomy,
    qLeft,
    qRight,
    videoBottom,
    videoW,
    videoH,
    quoteSize,
    quote: { left: qLeft, top: coverTop, width: qRight - qLeft, height: Math.max(0, videoTop - coverGap - coverTop) },
    note: { left: qLeft, top: videoTop, width: qRight - qLeft, height: videoH },
    controls: {
      left: qLeft - (JUKEBOX_CONTROLS.hit - JUKEBOX_CONTROLS.glyphW) / 2,
      top: videoTop - controlsH,
      width: JUKEBOX_CONTROLS.hit * 2,
      height: controlsH,
    },
    video: { left: away.x, top: videoTop, width: videoW, height: videoH },
    cover: { left: coverLeft, top: coverTop, width: coverW, height: coverH },
  }
}

/**
 * 영상을 트는 동안의 플레이어 상자: 영상 상자의 왼쪽 아래에 맞춘 채 폭을 16px의 배수로 내림한다. 폭·높이가 정수 픽셀의
 * 정확한 16:9가 되어 플레이어 안에 검은 틈(가는 선)이 생기지 않는다(신간 소개의 영상과 같은 처리). 썸네일은 영상 상자 그대로다
 */
export function jukeboxPlayerBox(video: JukeboxBox): JukeboxBox {
  const width = Math.floor(video.width / 16) * 16
  if (!(width > 0)) return video
  const height = (width * 9) / 16
  return { left: video.left, top: video.top + video.height - height, width, height }
}

// ── 슬라이스 3·4: 넣는 환경, 상태 흐름, 3D 서가에 넘기는 값 ─────────────────────────

/** 줄이 도는 이징: 예시의 `SPIN_EASE`(cubic-bezier의 네 값) */
export const JUKEBOX_SPIN_EASE = [0.45, 0, 0.2, 1] as const

/** 주크박스에 딸린 움직임의 시간(ms) */
export const JUKEBOX_MOTION = {
  /** 로고 묶음이 가운데에서 왼쪽 위로 옮겨 가며 줄어드는 시간 */
  lockupMs: 1000,
  /** 바탕색과 '명'의 색이 바뀌는 시간 */
  colorMs: 800,
  /**
   * 웰컴을 떠난 뒤, 책이 올라올 자리까지 넓혀 둔 캔버스와 자르는 범위를 거두는 때: 뽑힌 책이 줄로 다 돌아가고(`dropMs`)
   * 화면 전환(700ms)도 끝난 뒤
   */
  settleMs: 880,
} as const

/** 주크박스를 넣는 화면 폭의 아랫선(px): 이보다 좁으면 지금의 웰컴 그대로(Q9. 서가가 CSS로 물러나는 폭과 같다) */
export const JUKEBOX_MIN_WIDTH = 900

/**
 * 주크박스를 넣는 환경인가(Q8·Q9): 움직임 줄이기를 켜지 않았고, 폭이 900px 이상이고, 서가를 WebGL로 그릴 때만.
 * 아니면 돌지 않고 지금의 웰컴 그대로다
 */
export function jukeboxEnabled({ reducedMotion, width, webgl }: { reducedMotion: boolean; width: number; webgl: boolean }): boolean {
  return !reducedMotion && webgl && width >= JUKEBOX_MIN_WIDTH
}

/**
 * 단계.
 * - `idle`: 쉬는 중(시작 지연을 기다린다. 줄은 웰컴의 제자리)
 * - `spin`: 도는 중(줄이 밀려 고른 책이 뽑는 자리로 온다)
 * - `lift`: 올라오는 중(그 책이 줄에서 올라와 앞표지가 된다)
 * - `hold`: 머무는 중(잡고 있으면 `held` 시간이 끝나도 여기에 머문다)
 * - `drop`: 내려가는 중(책이 줄로 돌아간다. 이어서 다음 책으로 `spin`)
 * - `leave`: 책 페이지로 떠나는 중(2026-12-07 3차. 뽑힌 책의 앞표지·도서명을 눌렀다): 책은 올라온 채로 책 페이지의 자리로
 *   날아가고 글과 영상은 걷힌다. 시간으로 넘어가지 않는다: 책이 닿으면 `land`로 끈다
 */
export type JukeboxPhase = 'idle' | 'spin' | 'lift' | 'hold' | 'drop' | 'leave'

export interface JukeboxState {
  /** 돌고 있는가: 웰컴에 있고 넣는 환경일 때 */
  on: boolean
  phase: JukeboxPhase
  /** 뽑는 자리의 책(순번, 0부터). 첫 책을 고르기 전에는 null */
  index: number | null
  /** 이번에 돈 권수 */
  steps: number
  /** 로고 묶음이 왼쪽 위로 빠져 있는가. 웰컴을 떠나도 그대로 두고(그 자리에서 헤더로 날아간다), 다시 오면 가운데로 */
  away: boolean
  /** 책이 올라올 자리까지 캔버스와 자르는 범위를 넓혀 두었는가. 웰컴을 떠나도 책이 돌아갈 때까지(`settle`) 둔다 */
  raised: boolean
  /** 바탕과 '명'에 색을 입힌 책(순번): 책이 올라올 때 바뀌고 다음 책이 올라올 때까지 남는다(예시와 같다). 없으면 null */
  tinted: number | null
  /** 몇 번째로 도는가(1부터. 쉬는 동안 0) */
  round: number
  /**
   * 잡고 있는가(Q13): 포인터가 앞표지·도서명·문장·영상 위에 있거나, 키보드 포커스가 그 안에 있거나, 영상을 트는 중이다.
   * 잡고 있는 동안에는 머무는 시간이 끝나도 내려가지 않는다. 잡지 않았으면 없다
   */
  held?: true
  /** 뽑는 자리의 책의 문장을 고르는 무작위 값(0~1): 책을 고를 때 받아 다음 책을 고를 때까지 들고 있는다. 첫 책을 고르기 전에는 없다 */
  quoteRoll?: number
  /** 잡았다 놓은 뒤, 내려가기까지 기다릴 시간(ms). 머무는 동안에만 있다(없으면 그 권에 머무는 시간 `jukeboxStayMs`) */
  resumeMs?: number
  /**
   * 책 페이지에서 날아서 돌아오는 책의 `lift`인가(2026-12-07 3차): 그 책이 날아오는 시간(ms). 올라오는 시간 대신 이 시간 뒤에
   * 머문다(`hold`). 평소의 올라오기에는 없다
   */
  back?: number
  /** 책 페이지로 떠난 책과 그때의 문장(`land` 뒤에만 있다): 같은 권이 돌아오면 같은 문장을 다시 찍는다 */
  gone?: { index: number; quoteRoll: number }
  /**
   * 일시정지(2026-12-08. 조작부의 일시정지 버튼): 멈춘 동안에는 머무는 시간이 끝나도 내려가지 않는다(`held`와 같되 포인터와
   * 상관없이 풀 때까지 남는다). `다음`으로 넘겨도 남고, 웰컴을 떠나거나 처음부터 다시 시작하거나 책 페이지에 다녀오면 풀린다
   */
  paused?: true
}

/** 멈춤(Q13)의 값 */
export const JUKEBOX_HOLD = {
  /** 놓은 뒤 바로 내려가지 않게 두는 가장 짧은 여유(ms). 남은 머무는 시간이 이보다 길면 남은 시간을 그대로 기다린다 */
  resumeMs: 1200,
} as const

export const JUKEBOX_OFF: JukeboxState = {
  on: false,
  phase: 'idle',
  index: null,
  steps: 0,
  away: false,
  raised: false,
  tinted: null,
  round: 0,
}

export type JukeboxEvent =
  /** 웰컴에 들어섰다(넣는 환경에서) */
  | { type: 'on' }
  /** 웰컴을 떠났다(또는 넣지 않는 환경이 됐다) */
  | { type: 'off' }
  /** 떠난 뒤 `JUKEBOX_MOTION.settleMs`가 지났다 */
  | { type: 'settle' }
  /** 잡았다(Q13): 포인터가 올라왔다, 키보드 포커스가 들어왔다, 영상을 틀었다 */
  | { type: 'grab' }
  /**
   * 놓았다. `elapsedMs`는 머물기 시작한 뒤로 지난 시간(머무는 중이 아니면 쓰지 않는다), `chars`는 그 권의 문장의 글자 수
   * (남은 머무는 시간을 잰다: 타이핑 시간 + `holdMs`에서 지난 시간을 뺀다. 주지 않으면 0)
   */
  | { type: 'release'; elapsedMs: number; chars?: number }
  /**
   * 조작부의 `다음`을 눌렀다(2026-12-08): 머무는 중(`hold`)에만 듣는다. 잡고 있어도(`held`: 포인터가 버튼 위에 있다)
   * 일시정지여도 지금 책을 바로 내려보내고, 그 뒤는 평소대로다(무작위 고르기로 다음 책).
   * 내려가기 시작한 뒤의 누름은 버린다: 연타해도 한 권만 넘어간다
   */
  | { type: 'skip' }
  /** 조작부의 일시정지를 눌렀다 */
  | { type: 'pause' }
  /** 일시정지를 풀었다(재생 삼각형을 눌렀다): 놓았을 때(`release`)와 같은 규칙으로 이어진다(`elapsedMs`·`chars`도 같은 뜻) */
  | { type: 'resume'; elapsedMs: number; chars?: number }
  /** 뽑힌 책이 책 페이지로 떠난다(2026-12-07 3차): 책이 올라와 있을 때(`lift`·`hold`)만 듣는다 */
  | { type: 'leave' }
  /** 떠난 책이 책 페이지에 닿았다: 끈다(넓힌 캔버스도 그 자리에서 거둔다. 로고 묶음은 빠진 채로 둔다) */
  | { type: 'land' }
  /**
   * 책 페이지를 닫아 책(`index`: 보던 권의 순번)이 앞표지 자리로 날아서 돌아온다: 그 책이 뽑힌 책인 `lift`에서 다시 켠다.
   * `ms`는 날아오는 시간. 떠났던 권이면 그때의 문장, 다른 권이면 `randomQuote`(0~1. 주지 않으면 0)로 새로 고른다.
   * 꺼져 있거나 떠나는 중(`leave`: 날아가는 도중에 닫혔다)일 때만 듣는다
   */
  | { type: 'return'; index: number; ms: number; randomQuote?: number }
  /**
   * 지금 단계의 시간(`jukeboxWaitMs`)이 다 됐다. `origin`은 웰컴의 줄에서 뽑는 자리에 가장 가까운 책(`jukeboxOriginFor`:
   * 처음 뽑는 책까지 줄이 도는 권수를 여기서부터 센다), 무작위 둘은 0~1. 처음 뽑는 책은 `randomSteps`로 20~40권 가운데
   * 고르고(`jukeboxFirstIndex`. `randomSide`는 쓰지 않는다), 그 뒤로는 둘로 권수와 방향을 고른다(`nextPick`)
   */
  | {
      type: 'tick'
      count: number
      origin: number
      randomSteps: number
      randomSide: number
      /** 그 책의 문장을 고르는 무작위(0~1). 주지 않으면 0 */
      randomQuote?: number
      /** 순번마다 뽑을 수 있는가(문장이 있는 책. 2026-12-09). 주지 않으면 모든 책 */
      pickable?: readonly boolean[]
    }

/** 놓은(일시정지를 푼) 뒤 내려가기까지 기다릴 시간: 남은 머무는 시간, 적어도 짧은 여유(`JUKEBOX_HOLD.resumeMs`) */
const resumeAfter = ({ elapsedMs, chars }: { elapsedMs: number; chars?: number }) =>
  Math.max(jukeboxStayMs(chars ?? 0) - elapsedMs, JUKEBOX_HOLD.resumeMs)

/** 사건 뒤의 상태. 바뀐 것이 없으면 받은 상태를 그대로 돌려준다 */
export function jukeboxAfter(state: JukeboxState, event: JukeboxEvent): JukeboxState {
  switch (event.type) {
    case 'on':
      // 처음부터 다시: 로고 묶음은 가운데에서 시작한다. 넓혀 둔 캔버스가 아직 남아 있으면 그대로 쓴다
      return state.on ? state : { ...JUKEBOX_OFF, on: true, raised: state.raised }
    case 'off':
      // 바로 멈춘다: 뽑힌 책과 색을 거둔다. 로고 묶음과 넓힌 캔버스는 남긴다
      return state.on ? { ...JUKEBOX_OFF, away: state.away, raised: state.raised } : state
    case 'settle':
      return !state.on && state.raised ? { ...state, raised: false } : state
    case 'grab':
      return state.on && !state.held ? { ...state, held: true } : state
    case 'release': {
      if (!state.on || !state.held) return state
      const { held: _held, ...free } = state
      // 머무는 중에 놓았다: 남은 머무는 시간만큼, 적어도 짧은 여유만큼은 더 머문다
      return state.phase === 'hold' ? { ...free, resumeMs: resumeAfter(event) } : free
    }
    case 'pause':
      return state.on && !state.paused ? { ...state, paused: true } : state
    case 'resume': {
      if (!state.on || !state.paused) return state
      const { paused: _paused, ...free } = state
      // 포인터가 아직 올라가 있으면(`held`) 그대로 머문다: 남은 시간은 놓을 때 정한다
      return state.phase === 'hold' && !state.held ? { ...free, resumeMs: resumeAfter(event) } : free
    }
    case 'skip': {
      if (!state.on || state.phase !== 'hold') return state
      // 잡고 있어도 바로 내려간다. 잡은 것(`held`)과 일시정지는 그대로 둔다(글이 걷히면 화면이 놓았다고 알린다)
      const { resumeMs: _resumeMs, ...rest } = state
      return { ...rest, phase: 'drop' }
    }
    case 'leave': {
      if (!state.on || (state.phase !== 'lift' && state.phase !== 'hold')) return state
      const { held: _held, resumeMs: _resumeMs, back: _back, ...rest } = state
      return { ...rest, phase: 'leave' }
    }
    case 'land':
      if (!state.on || state.phase !== 'leave') return state
      return { ...JUKEBOX_OFF, away: true, ...(state.index !== null && { gone: { index: state.index, quoteRoll: state.quoteRoll ?? 0 } }) }
    case 'return': {
      const leaving = state.on && state.phase === 'leave'
      if ((state.on && !leaving) || !(event.index >= 0)) return state
      // 떠났던 책(닿은 뒤에는 `gone`, 날아가던 중이면 지금의 뽑힌 책)이 돌아오면 그때의 문장 그대로
      const gone = leaving ? (state.index === null ? undefined : { index: state.index, quoteRoll: state.quoteRoll ?? 0 }) : state.gone
      return {
        ...JUKEBOX_OFF,
        on: true,
        phase: 'lift',
        index: event.index,
        away: true,
        raised: true,
        tinted: event.index,
        round: 1,
        quoteRoll: gone?.index === event.index ? gone.quoteRoll : (event.randomQuote ?? 0),
        back: event.ms,
      }
    }
    case 'tick': {
      if (!state.on) return state
      switch (state.phase) {
        case 'idle':
        case 'drop': {
          // 처음 뽑는 책은 20~40권 가운데(줄이 도는 권수는 뽑는 자리에 있던 책에서부터 센다), 그 뒤로는 4~20권 좌우
          const first = jukeboxFirstIndex(event.count, event.randomSteps, event.pickable)
          const pick =
            state.index === null
              ? { index: first, steps: event.count > 0 ? Math.abs(first - event.origin) : 0 }
              : nextPick(state.index, event.count, event.randomSteps, event.randomSide, event.pickable)
          return {
            ...state,
            phase: 'spin',
            index: pick.index,
            steps: pick.steps,
            away: true,
            raised: true,
            round: state.round + 1,
            quoteRoll: event.randomQuote ?? 0,
          }
        }
        case 'spin':
          return { ...state, phase: 'lift', tinted: state.index }
        case 'lift': {
          const { back: _back, ...rest } = state
          return { ...rest, phase: 'hold' }
        }
        case 'leave':
          // 책 페이지에 닿을 때까지(`land`) 그대로다
          return state
        case 'hold': {
          // 잡고 있는 동안과 일시정지 중에는 내려가지 않는다
          if (state.held || state.paused) return state
          const { resumeMs: _resumeMs, ...rest } = state
          return { ...rest, phase: 'drop' }
        }
      }
    }
  }
}

/**
 * 지금 단계가 끝나기까지의 시간(ms). 꺼져 있으면 null(기다리는 것이 없다).
 * `chars`는 뽑힌 책의 문장의 글자 수: 머무는 시간은 문장이 다 타이핑된 뒤부터 `holdMs`다(`jukeboxStayMs`)
 */
export function jukeboxWaitMs(state: JukeboxState, chars = 0): number | null {
  if (!state.on) return null
  switch (state.phase) {
    case 'idle':
      return JUKEBOX.startAt
    case 'spin':
      return spinMs(state.steps)
    case 'lift':
      // 책 페이지에서 날아서 돌아오는 책은 날아오는 시간 뒤에 머문다
      return state.back ?? JUKEBOX.liftMs
    case 'leave':
      return null
    case 'hold':
      // 잡고 있거나 일시정지면 기다리는 것이 없다. 잡았다 놓았으면(일시정지를 풀었으면) 그때 정한 시간
      return state.held || state.paused ? null : (state.resumeMs ?? jukeboxStayMs(chars))
    case 'drop':
      return JUKEBOX.dropMs
  }
}

/**
 * 웰컴의 줄(전부 책등, 1권의 왼쪽 끝이 `lineupLeft`)에서 책등의 가운데가 뽑는 자리 `slotX`에 가장 가까운 책(순번).
 * 가로 좌표는 화면 가운데가 0. 처음 뽑는 책까지 줄이 도는 권수를 여기서부터 센다: 도는 시간과 줄이 실제로 밀리는 거리가 맞는다
 */
export function jukeboxOriginFor(
  books: readonly LayoutBook[],
  { bookHeight, gap, lineupLeft, slotX }: { bookHeight: number; gap: number; lineupLeft: number; slotX: number },
): number {
  let near = 0
  computeShelfLayout(books, 0, { bookHeight, gap, lineupLeft }).forEach((slot, i, slots) => {
    if (Math.abs(slot.x - slotX) < Math.abs(slots[near].x - slotX)) near = i
  })
  return near
}

/**
 * 3D 서가에 넘기는 값(`shelf3d/sceneTypes.ts`의 `SceneJukebox`). 첫 책을 고르기 전과 꺼져 있을 때는 null:
 * 줄은 웰컴의 제자리이고 뽑힌 책이 없다. 길이는 `layout`과 같은 화면 px
 */
export function jukeboxSceneFor(state: JukeboxState, layout: Pick<JukeboxLayout, 'slotX' | 'cover'>): SceneJukebox | null {
  if (!state.on || state.index === null) return null
  return {
    index: state.index,
    slotX: layout.slotX,
    spinMs: spinMs(state.steps),
    // 책 페이지로 떠나는 동안(`leave`)에도 올라온 채다: 값이 바뀌지 않아 장면이 책을 줄로 돌려보내지 않는다
    lifted: state.phase === 'lift' || state.phase === 'hold' || state.phase === 'leave',
    cover: layout.cover,
    liftMs: JUKEBOX.liftMs,
    pullMs: JUKEBOX.pullMs,
    dropMs: JUKEBOX.dropMs,
    sinkMs: JUKEBOX.sinkMs,
  }
}
