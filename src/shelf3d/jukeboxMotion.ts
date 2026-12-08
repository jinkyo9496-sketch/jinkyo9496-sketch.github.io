/**
 * 웰컴의 주크박스(2026-12-07. `intro/jukebox.ts`, 약속은 `sceneTypes.ts`의 `SceneJukebox`)에서 3D 서가 장면이 쓰는 순수 계산:
 * 줄을 미는 양과 그 움직임, 그때 화면에 걸친 책, 올라온 책의 자세, 올라오고 돌아가는 길.
 * three에 의존하지 않는다(단위 테스트 `tests/jukeboxMotion.test.ts`).
 */
import { JUKEBOX_SPIN_EASE } from '../intro/jukebox'
import type { BookSlot, LayoutBook } from '../shelf/layout'
import { EYE_LIFT, PERSPECTIVE, cubicBezier, type PageView, type Pose6 } from './motion'
import type { Stage } from './sceneTypes'

/** 줄이 도는 이징(예시의 `SPIN_EASE`) */
export const jukeboxSpinEase = cubicBezier(...JUKEBOX_SPIN_EASE)
/** 책이 올라오고 돌아가는 이징: 디자인 토큰 `--ease-shelf` */
const easeShelf = cubicBezier(0.32, 0.12, 0.2, 1)

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * 웰컴의 줄(`slots`: 전부 책등, 가로 좌표는 화면 가운데가 0)을 옆으로 미는 양(px, 오른쪽이 +):
 * 민 뒤에 `index` 책의 책등 가운데가 뽑는 자리 `slotX`(캔버스 px, 왼쪽 끝이 0)에 온다. 없는 순번이면 0
 */
export function jukeboxShiftFor(slots: readonly BookSlot[], index: number, slotX: number, width: number): number {
  const slot = slots[index]
  return slot ? slotX - width / 2 - slot.x : 0
}

/** 정해진 시간에 한 값에서 다른 값으로: `at`은 시작한 뒤 흐른 시간(ms) */
export interface Tween {
  from: number
  to: number
  at: number
  ms: number
}

/** 그 움직임의 지금 값 */
export function tweenAt({ from, to, at, ms }: Tween, ease: (p: number) => number): number {
  if (!(ms > 0) || at >= ms) return to
  if (!(at > 0)) return from
  return mix(from, to, ease(at / ms))
}

/** `shift`만큼 민 줄에서 화면(가운데에서 좌우 `half` px)에 걸친 책의 범위. 없으면 null */
export function jukeboxSeen(slots: readonly BookSlot[], shift: number, half: number): { from: number; to: number } | null {
  let from = -1
  let to = -1
  slots.forEach((slot, i) => {
    if (Math.abs(slot.x + shift) - slot.faceWidth / 2 >= half) return
    if (from < 0) from = i
    to = i
  })
  return from < 0 ? null : { from, to }
}

/**
 * 올라온 책의 자세: 앞표지가 정면을 보고, 그 면이 상자 `cover`(캔버스 px)의 높이로, 상자의 가운데에 보인다
 * (책마다 앞표지의 비율이 조금씩 달라 폭은 상자와 몇 px 다를 수 있다: 가운데를 맞춘다).
 * 앞표지의 면은 화면과 나란해서 원근으로 일그러지지 않는다(서가의 카메라는 −z만 본다): 상자에 꼭 맞는 네모로 보이고,
 * 눈이 책보다 아래·왼쪽에 있어 책의 아랫면과 책등 쪽 옆면이 조금 보인다
 */
export function jukeboxCoverPose(
  view: PageView,
  cover: { left: number; top: number; width: number; height: number },
  book: LayoutBook,
): Pose6 {
  const distance = view.bookHeight * PERSPECTIVE
  const eye = view.bookHeight * EYE_LIFT
  // 보이는 크기 = 책 높이 · distance / (distance − z): 앞표지의 면이 놓일 깊이
  const k = view.bookHeight / cover.height
  const faceZ = distance * (1 - k)
  return {
    x: (cover.left + cover.width / 2 - view.width / 2) * k,
    y: eye + (view.centreY - (cover.top + cover.height / 2) - eye) * k,
    // 모형의 중심은 앞표지의 면에서 두께의 반만큼 뒤
    z: faceZ - (view.bookHeight * book.spineAspect) / 2,
    yaw: 0,
    pitch: 0,
    roll: 0,
  }
}

/** 올라오고 돌아가는 길의 값 */
export const JUKEBOX_LIFT = {
  /** 다 뽑힌 책의 아래가 줄의 윗선에서 떠 있는 틈(책 높이에 대한 비율): 돌기 시작할 때 옆의 책에 닿지 않는다 */
  clear: 0.04,
} as const

/** 그 자세가 다른 자세와 같은 쪽을 보는가(돌지 않았는가)를 가리는 오차(라디안) */
const TURN_EPS = 1e-3

/**
 * 다 뽑힌 자세: 줄의 자세(`row`: 책등) 그대로 곧게 위로, 책의 아래가 줄의 윗선(이웃 책들의 위)보다 `clear`만큼 위에 오게
 * 올라간 자리. 자세의 `y`는 책의 가운데이고 줄의 책들은 높이가 같다(`bookHeight`)
 */
export function jukeboxPulledPose(row: Pose6, bookHeight: number): Pose6 {
  return { ...row, y: row.y + bookHeight * (1 + JUKEBOX_LIFT.clear) }
}

const mixPose = (from: Pose6, to: Pose6, t: number): Pose6 => ({
  x: mix(from.x, to.x, t),
  y: mix(from.y, to.y, t),
  z: mix(from.z, to.z, t),
  yaw: mix(from.yaw, to.yaw, t),
  pitch: mix(from.pitch, to.pitch, t),
  roll: mix(from.roll, to.roll, t),
})

/**
 * 도는 단계의 한 순간: 다 뽑힌 자세 `pulled`(책등, 줄 위)와 상자의 자세 `placed`(앞표지) 사이에서 `placed` 쪽으로 `w`(0~1)만큼.
 * 자리와 도는 것은 `w`를 그대로 따른다. 다만 상자의 자리가 다 뽑힌 자리보다 낮으면(큰 화면: 앞표지 상자의 아래가 줄의 윗선
 * 가까이 내려온다) 세로만 `w²`으로 늦춘다: 책이 돌며 앞으로 다 나오기 전에는 내려오지 않아, 도는 책의 아래 모서리가 줄의 책에
 * 닿지 않는다(테스트 `tests/jukeboxMotion.test.ts`의 "올라오는 길 전체")
 */
function turning(pulled: Pose6, placed: Pose6, w: number): Pose6 {
  const pose = mixPose(pulled, placed, w)
  return placed.y < pulled.y ? { ...pose, y: mix(pulled.y, placed.y, w * w) } : pose
}

/**
 * 올라오는 길(`'up'`: 줄의 자세 → 상자의 자세)과 돌아가는 길(`'down'`: 지금 자세 → 줄의 자세)의 한 순간. `p`는 시간의 진행(0~1).
 * 두 단계로 간다(2026-12-07 편집자 조정: 올라오는 도중에 돌면 옆의 책을 뚫는 것처럼 보였다). `split`은 첫 단계가 끝나는 진행이다.
 * - 올라올 때: 책등을 보인 채 곧게 위로 다 뽑혀 올라온 뒤(`jukeboxPulledPose`: 책의 아래가 줄의 윗선보다 위) → 앞표지 쪽으로 돌며 상자에 놓인다
 * - 돌아갈 때: 책등 쪽으로 다 돌며 줄 위(다 뽑힌 자세)로 간 뒤 → 곧게 줄로 내려간다. 아직 돌지 않은 책(뽑혀 올라오던 중에
 *   떠났다)은 줄 위로 다시 올라가지 않고 그 자리에서 내려간다
 * 자리와 도는 것 모두 단계마다 `--ease-shelf`를 따른다
 */
export function jukeboxLiftPose(
  from: Pose6,
  to: Pose6,
  p: number,
  direction: 'up' | 'down',
  { bookHeight, split }: { bookHeight: number; split: number },
): Pose6 {
  const t = clamp01(p)
  if (t === 0) return from
  if (t === 1) return to
  const at = clamp01(split)
  if (direction === 'up') {
    const pulled = jukeboxPulledPose(from, bookHeight)
    if (t < at) return mixPose(from, pulled, easeShelf(t / at))
    return at < 1 ? turning(pulled, to, easeShelf((t - at) / (1 - at))) : to
  }
  const facing = (a: number, b: number) => Math.abs(a - b) < TURN_EPS
  const turned = !facing(from.yaw, to.yaw) || !facing(from.pitch, to.pitch) || !facing(from.roll, to.roll)
  if (!turned) return mixPose(from, to, easeShelf(t))
  const pulled = jukeboxPulledPose(to, bookHeight)
  if (t < at) return turning(pulled, from, 1 - easeShelf(t / at))
  return at < 1 ? mixPose(pulled, to, easeShelf((t - at) / (1 - at))) : to
}

// ── 뽑힌 책 ↔ 책 페이지(2026-12-07 3차): 앞표지 상자의 책이 책 페이지의 떠 있는 자리로 날아가고 돌아온다 ──

/**
 * 책 페이지에서 책이 떠 있는 자리를 정하는 화면 치수: 주크박스가 캔버스를 위로 넓혀 둔 동안(`Stage.raise`)에도 넓히지 않은
 * 캔버스(책 페이지의 틀)의 치수다. 넓힌 캔버스(웰컴)와 넓히지 않은 캔버스(책 페이지)는 둘 다 위 끝이 화면의 위 끝이라,
 * 넓힌 캔버스에서는 장면의 모든 것이 넓힌 양만큼 아래에 있다. 그래서 넓힌 캔버스에서 떠 있는 책은 이 치수로 잡은 자세를
 * 넓힌 양만큼 올리고(`raisedPose`) 눈도 그만큼 올려서 본다(`jukeboxEyeRaise`): 책 페이지의 틀에서 그린 것과 같은 그림이
 * 화면의 같은 자리에 나온다. 책이 날아가 닿은 뒤 화면 틀을 책 페이지로 바꾸는 순간, 돌아갈 때 웰컴으로 바꾸는 순간에
 * 책이 튀지 않는다(테스트 `tests/jukeboxFlight.test.ts`)
 */
export function pageViewOf(stage: Stage): PageView {
  const up = stage.raise ?? 0
  return { width: stage.width, height: stage.height - up, centreY: stage.centreY - up, bookHeight: stage.bookHeight }
}

/** 책 페이지의 치수(`pageViewOf`)로 잡은 자세를 그 장면의 자리로: 넓힌 캔버스에서는 넓힌 양만큼 위다 */
export function raisedPose(stage: Stage, pose: Pose6): Pose6 {
  const up = stage.raise ?? 0
  return up === 0 ? pose : { ...pose, y: pose.y + up }
}

/** 날아가는 길의 값(시간은 ms, 길이는 책 높이에 대한 비율) */
export const JUKEBOX_FLIGHT = {
  /** 제자리에서 살짝 들리는 시간(2026-12-08 편집자 조정 "너무 빨라요": 220에서) */
  liftMs: 260,
  /** 책 페이지의 떠 있는 자리로 날아가는 시간(2026-12-08 편집자 조정: 720 → 1000, 같은 날 2차 "아주 조금만 느리게"로 1100). 돌아오는 시간도 같다 */
  flyMs: 1100,
  /**
   * 날아가는 동안 한 번 펄럭이는 양(deg. 옆으로 돌기·뒤로 눕기·기울기). 서가에서 책 페이지를 열 때의 `MOTION.nudge`(7·2·2.5)와
   * 같은 모양·부호이되 더 크다: 편집자 요청 "'팔락'하는 모션이 좀 더 잘 보이게"(2026-12-08 2차)
   */
  nudge: { yaw: 12, pitch: 3, roll: 4 },
  /** 들리며 앞으로 나오는 양(약 5% 커 보인다)과 올라오는 양 */
  liftZ: 0.12,
  liftY: 0.02,
  /** 들리는 동안 책 페이지의 쉬는 자세 쪽으로 도는 정도(0~1. 0.2면 옆으로 6°쯤) */
  liftTilt: 0.2,
  /** 날아가는 시간 가운데 책 페이지의 모습(벽의 그림자·바탕색)이 들어오는 구간(0~1) */
  veilFrom: 0.35,
  veilTo: 0.9,
  /** 아래에 비치던 책 줄이 가라앉는 양과 시간(떠날 때 바로 시작한다) */
  sink: 0.2,
  sinkMs: 360,
  /** 돌아올 때 줄이 다시 올라오기 시작하는 때와 걸리는 시간 */
  riseAt: 300,
  riseMs: 420,
  /** 닿은 뒤 화면 틀을 바꾸기까지의 쉼: 장면의 시간과 화면의 타이머 사이의 여유 */
  restMs: 40,
} as const

/** 들리고 날아가는 시간 전체(ms). 돌아오는 시간도 같다(거울) */
export const jukeboxFlightMs = () => JUKEBOX_FLIGHT.liftMs + JUKEBOX_FLIGHT.flyMs

/** 날아가는 이징: 책 페이지를 여닫는 책의 것과 같은 값(`motion.ts`의 `easeSlide`) */
const easeFly = cubicBezier(0.5, 0, 0.15, 1)
const smooth = (p: number) => p * p * (3 - 2 * p)
const radOf = (d: number) => (d * Math.PI) / 180

/**
 * 날아가는 길의 한 순간. `cover`는 앞표지 상자에 놓인 자세, `floating`은 책 페이지에서 떠 있는 자세, `t`는 떠난 뒤 흐른 시간(ms).
 * 처음 `liftMs` 동안 제자리에서 살짝 들리고(앞으로 나오고 조금 올라오며 떠 있는 자세 쪽으로 조금 돈다), 나머지 `flyMs` 동안
 * 떠 있는 자리로 곧장 간다. 양 끝은 받은 자세 그대로다. 돌아올 때는 같은 길을 거꾸로 간다: 남은 시간(`전체 − 흐른 시간`)을 넣는다
 * (끝의 `liftMs`가 상자에 내려놓는 구간이 된다).
 * 날아가는 동안 한 번 펄럭인다(2026-12-08 편집자 요청): 서가에서 책 페이지를 열 때의 책처럼(`motion.ts`의 `MOTION.nudge`. 양은 `JUKEBOX_FLIGHT.nudge`)
 * 가는 쪽으로 조금 돌며 기울었다가 돌아온다. 양 끝에서는 0이라 들린 자세·떠 있는 자세와 부드럽게 이어진다
 */
export function jukeboxFlightPose(cover: Pose6, floating: Pose6, t: number, bookHeight: number): Pose6 {
  const { liftMs, flyMs, liftZ, liftY, liftTilt } = JUKEBOX_FLIGHT
  if (!(t > 0)) return cover
  if (t >= liftMs + flyMs) return floating
  const lifted: Pose6 = {
    x: cover.x,
    y: cover.y + bookHeight * liftY,
    z: cover.z + bookHeight * liftZ,
    yaw: mix(cover.yaw, floating.yaw, liftTilt),
    pitch: mix(cover.pitch, floating.pitch, liftTilt),
    roll: mix(cover.roll, floating.roll, liftTilt),
  }
  if (t <= liftMs) return mixPose(cover, lifted, smooth(t / liftMs))
  const pose = mixPose(lifted, floating, easeFly((t - liftMs) / flyMs))
  const nudge = Math.sin((Math.PI * (t - liftMs)) / flyMs) ** 2
  return {
    ...pose,
    yaw: pose.yaw - nudge * radOf(JUKEBOX_FLIGHT.nudge.yaw),
    pitch: pose.pitch + nudge * radOf(JUKEBOX_FLIGHT.nudge.pitch),
    roll: pose.roll + nudge * radOf(JUKEBOX_FLIGHT.nudge.roll),
  }
}

/** 그 순간 책 페이지의 모습(책 뒤 벽의 그림자)이 들어온 정도(0~1): 바탕색이 들어오는 구간과 같다. 돌아올 때는 남은 시간을 넣는다 */
export function jukeboxFlightMix(t: number): number {
  const { liftMs, flyMs, veilFrom, veilTo } = JUKEBOX_FLIGHT
  return smooth(clamp01((t - liftMs - flyMs * veilFrom) / (flyMs * (veilTo - veilFrom))))
}

/**
 * 그 순간 책이 떠 있는 자리 쪽으로 간 정도(0 = 앞표지 상자·들린 자리, 1 = 떠 있는 자리). 자세가 옮겨 가는 것과 같은 이징이다.
 * 돌아올 때는 남은 시간을 넣는다
 */
export function jukeboxFlightTravel(t: number): number {
  const { liftMs, flyMs } = JUKEBOX_FLIGHT
  if (!(t > liftMs)) return 0
  return t >= liftMs + flyMs ? 1 : easeFly((t - liftMs) / flyMs)
}

/**
 * 눈을 올리는 양(px). 넓힌 캔버스(웰컴)에서는 책의 세로 자리가 넓힌 만큼 내려가 있어, 눈이 화면에서 그만큼 아래에 있다.
 * 책을 화면의 같은 점에 놓아도 올려다보는 각이 책 페이지와 달라 기울기와 그림자가 다르게 보인다. 그래서 날아가는
 * 동안 눈을 넓힌 양만큼 올린다(`gain` = `jukeboxFlightTravel`. z = 0 평면은 그대로 CSS px와 1:1이라 줄의 자리는 그대로다):
 * 닿았을 때의 그림이 책 페이지의 틀에서 그린 것과 같아, 틀을 바꾸는 순간 책이 튀지 않는다. 넓히지 않은 캔버스에서는 0
 */
export function jukeboxEyeRaise(stage: Stage | null, gain: number): number {
  return (stage?.raise ?? 0) * clamp01(gain)
}

/**
 * 아래에 비치던 책 줄이 가라앉은 정도(0 = 제자리, 1 = 다 가라앉음). `elapsedMs`는 전환을 시작한 뒤 흐른 시간.
 * 떠날 때(`out`)는 바로 가라앉고, 돌아올 때(`in`)는 `riseAt`부터 올라온다(웰컴의 등장 `intro-peek`과 같은 모습)
 */
export function jukeboxRowSink(elapsedMs: number, dir: 'out' | 'in'): number {
  const { sinkMs, riseAt, riseMs } = JUKEBOX_FLIGHT
  return dir === 'out' ? easeShelf(clamp01(elapsedMs / sinkMs)) : 1 - easeShelf(clamp01((elapsedMs - riseAt) / riseMs))
}

/** `stageOnlyGrewUp`이 견디는 오차(px): 넓힌 캔버스를 다시 재며 생기는 1px 미만의 반올림 차이 */
const STAGE_SLACK = 1

/**
 * 캔버스의 위쪽만 늘거나 줄었는가(주크박스가 책이 올라올 자리까지 넓히고 거둔다: `Shelf3D`의 `raise`): 폭·책 높이·간격·줄의 시작
 * 자리·배율이 그대로이고, 책의 세로 자리(`centreY`)와 잘리는 선(`rowBottom`)이 높이와 같은 양만큼 움직였다. 그때 책의 자리와
 * 크기는 화면에서 그대로이므로 장면은 움직이던 것(도는 줄·올라오는 책·서가로 내려가며 펼쳐지는 책)을 멈춰 세우지 않고 카메라와
 * 캔버스 크기만 맞춘다. 1px 미만의 차이(넓힌 양이 소수일 때 브라우저가 정수로 알려 주는 높이와의 차이)와 치수가 그대로인 채
 * 다시 불린 것도 같은 것으로 본다: 그것으로 줄의 회전이 끊기면 첫 회전이 한 프레임에 건너뛴다(2026-12-07 검수)
 */
export function stageOnlyGrewUp(prev: Stage | null, next: Stage): boolean {
  if (!prev) return false
  const grown = next.height - prev.height
  const near = (a: number, b: number) => Math.abs(a - b) < STAGE_SLACK
  return (
    prev.width === next.width &&
    prev.bookHeight === next.bookHeight &&
    prev.gap === next.gap &&
    prev.currentGap === next.currentGap &&
    prev.lineupLeft === next.lineupLeft &&
    prev.pixelRatio === next.pixelRatio &&
    (prev.rowBottom === undefined) === (next.rowBottom === undefined) &&
    near(next.centreY - prev.centreY, grown) &&
    near((next.rowBottom ?? 0) - (prev.rowBottom ?? 0), next.rowBottom === undefined ? 0 : grown)
  )
}
