import { describe, expect, it } from 'vitest'
import { books } from '../src/data/books'
import {
  JUKEBOX_FLIGHT,
  jukeboxCoverPose,
  jukeboxEyeRaise,
  jukeboxFlightMix,
  jukeboxFlightTravel,
  jukeboxFlightMs,
  jukeboxFlightPose,
  jukeboxRowSink,
  pageViewOf,
  raisedPose,
  stageOnlyGrewUp,
} from '../src/shelf3d/jukeboxMotion'
import { MOTION, pagePose, projectPose, spreadPose, type Pose6 } from '../src/shelf3d/motion'
import type { Stage } from '../src/shelf3d/sceneTypes'

/**
 * 주크박스의 뽑힌 책 ↔ 책 페이지(2026-12-07 3차): 앞표지 상자에 놓인 책이 살짝 들린 뒤 책 페이지에서 책이 떠 있는 자리로
 * 날아가고, 닫으면 그 거꾸로 돌아온다. 장면이 쓰는 순수 계산
 */

const BASE: Stage = { width: 1910, height: 900, bookHeight: 504, gap: 42.8, currentGap: 60, centreY: 470, rowBottom: 840, lineupLeft: -900, pixelRatio: 1 }
/** 주크박스가 캔버스를 위로 넓힌 장면(`Shelf3D`의 `raise`): 높이·책의 세로 자리·잘리는 선이 그만큼 늘고, 넓힌 양을 적어 둔다 */
const raisedBy = (up: number): Stage => ({ ...BASE, height: BASE.height + up, centreY: BASE.centreY + up, rowBottom: BASE.rowBottom! + up, raise: up })

const TOTAL = jukeboxFlightMs()
const H = BASE.bookHeight
const book = books[20]
const RAISED = raisedBy(652)
const cover = jukeboxCoverPose(RAISED, { left: 1240, top: 120, width: 440, height: 640 }, book)
const floating = pagePose(pageViewOf(RAISED), book.coverAspect)
const at = (t: number) => jukeboxFlightPose(cover, floating, t, H)
const KEYS = ['x', 'y', 'z', 'yaw', 'pitch', 'roll'] as const

describe('JUKEBOX_FLIGHT: 박자', () => {
  // 2026-12-08 편집자 조정: "너무 빨라요. 조금 느리게"(220 + 720 = 940ms에서)
  // 같은 날 2차: "속도를 아주 조금만 느리게"·"돌아갈 때 걸리는 시간도 아주 조금만"(1000 → 1100ms. 돌아오기는 거울이라 같다)
  it('살짝 들리고(260ms) 날아간다(1100ms)', () => {
    expect(JUKEBOX_FLIGHT.liftMs).toBe(260)
    expect(JUKEBOX_FLIGHT.flyMs).toBe(1100)
    expect(TOTAL).toBe(1360)
  })

  it("펄럭임('팔락')은 서가에서 열 때보다 크다: 더 잘 보이게(2026-12-08 2차 편집자 요청)", () => {
    expect(JUKEBOX_FLIGHT.nudge).toEqual({ yaw: 12, pitch: 3, roll: 4 })
    expect(JUKEBOX_FLIGHT.nudge.yaw).toBeGreaterThan(MOTION.nudge.yaw)
    expect(JUKEBOX_FLIGHT.nudge.pitch).toBeGreaterThan(MOTION.nudge.pitch)
    expect(JUKEBOX_FLIGHT.nudge.roll).toBeGreaterThan(MOTION.nudge.roll)
  })
})

describe('jukeboxFlightPose: 앞표지 상자의 자세에서 책 페이지의 떠 있는 자세로', () => {
  it('처음에는 상자의 자세, 끝나면 떠 있는 자세 그대로다(끝점이 정확하다)', () => {
    expect(at(0)).toEqual(cover)
    expect(at(-50)).toEqual(cover)
    expect(at(TOTAL)).toEqual(floating)
    expect(at(TOTAL + 500)).toEqual(floating)
  })

  it('들리는 동안에는 제자리에서 앞으로 나오고 조금 올라온다(옆으로 가지 않는다)', () => {
    let z = cover.z
    for (let t = 20; t <= JUKEBOX_FLIGHT.liftMs; t += 20) {
      const pose = at(t)
      expect(pose.x).toBeCloseTo(cover.x, 6)
      expect(pose.z).toBeGreaterThan(z)
      z = pose.z
    }
    const lifted = at(JUKEBOX_FLIGHT.liftMs)
    expect(lifted.z - cover.z).toBeCloseTo(H * JUKEBOX_FLIGHT.liftZ, 6)
    expect(lifted.y - cover.y).toBeCloseTo(H * JUKEBOX_FLIGHT.liftY, 6)
    // 책 페이지의 쉬는 자세 쪽으로 조금 돈다
    expect(lifted.yaw).toBeGreaterThan(0)
    expect(lifted.yaw).toBeLessThan(floating.yaw / 2)
  })

  it('날아가는 동안에는 왼쪽으로만 간다(되돌아오지 않는다)', () => {
    let x = at(JUKEBOX_FLIGHT.liftMs).x
    for (let t = JUKEBOX_FLIGHT.liftMs + 20; t <= TOTAL; t += 20) {
      const pose = at(t)
      expect(pose.x).toBeLessThanOrEqual(x)
      x = pose.x
    }
    expect(x).toBeCloseTo(floating.x, 6)
  })

  // 2026-12-08 편집자 조정: 서가에서 책 페이지를 열 때처럼(`motion.ts`의 `MOTION.nudge`) 날아가는 동안 한 번 펄럭인다
  it('날아가는 동안 한 번, 가는 쪽으로 돌며 기울었다가 돌아온다(서가에서 열 때의 펄럭임과 같은 모양·부호)', () => {
    const { liftMs, flyMs } = JUKEBOX_FLIGHT
    const rad = (d: number) => (d * Math.PI) / 180
    // 펄럭임이 없을 때의 자세: 들린 자세와 떠 있는 자세 사이. 가운데(진행 절반)에서 가장 크게 벗어난다
    const lifted = at(liftMs)
    const mid = at(liftMs + flyMs / 2)
    const p = (mid.x - lifted.x) / (floating.x - lifted.x)
    const plain = (key: 'yaw' | 'pitch' | 'roll') => lifted[key] + (floating[key] - lifted[key]) * p
    expect(mid.yaw - plain('yaw')).toBeCloseTo(-rad(JUKEBOX_FLIGHT.nudge.yaw), 6)
    expect(mid.pitch - plain('pitch')).toBeCloseTo(rad(JUKEBOX_FLIGHT.nudge.pitch), 6)
    expect(mid.roll - plain('roll')).toBeCloseTo(rad(JUKEBOX_FLIGHT.nudge.roll), 6)
    // 들리는 동안과 양 끝에는 없다(한 번만 부푼다)
    const early = at(liftMs + flyMs * 0.25)
    const q = (early.x - lifted.x) / (floating.x - lifted.x)
    const off = early.yaw - (lifted.yaw + (floating.yaw - lifted.yaw) * q)
    expect(off).toBeLessThan(0)
    expect(off).toBeGreaterThan(-rad(JUKEBOX_FLIGHT.nudge.yaw))
    expect(at(TOTAL)).toEqual(floating)
  })

  it('한 프레임 사이에 튀지 않는다(이어진 길이다)', () => {
    const span = Math.hypot(floating.x - cover.x, floating.y - cover.y, floating.z - cover.z) + H * 0.2
    for (let t = 0; t < TOTAL; t += 16) {
      const a = at(t)
      const b = at(t + 16)
      expect(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)).toBeLessThan(span * 0.08)
      for (const key of ['yaw', 'pitch', 'roll'] as const) expect(Math.abs(b[key] - a[key])).toBeLessThan(0.06)
    }
  })

  it('돌아올 때는 거울이다: 같은 함수에 남은 시간을 넣는다', () => {
    const back = (elapsed: number) => jukeboxFlightPose(cover, floating, TOTAL - elapsed, H)
    expect(back(0)).toEqual(floating)
    expect(back(TOTAL)).toEqual(cover)
    for (const t of [100, 400, 800, 1100]) for (const key of KEYS) expect(back(TOTAL - t)[key]).toBeCloseTo(at(t)[key], 9)
  })
})

describe('jukeboxFlightMix: 책 페이지의 모습(벽의 그림자)이 들어온 정도', () => {
  it('들리는 동안에는 0, 닿으면 1이고 그 사이에서 줄지 않는다', () => {
    expect(jukeboxFlightMix(0)).toBe(0)
    expect(jukeboxFlightMix(JUKEBOX_FLIGHT.liftMs)).toBe(0)
    expect(jukeboxFlightMix(TOTAL)).toBe(1)
    let prev = 0
    for (let t = 0; t <= TOTAL; t += 20) {
      const mix = jukeboxFlightMix(t)
      expect(mix).toBeGreaterThanOrEqual(prev)
      expect(mix).toBeLessThanOrEqual(1)
      prev = mix
    }
  })
  it('바탕색이 들어오는 구간(veilFrom ~ veilTo)에 맞춘다', () => {
    const from = JUKEBOX_FLIGHT.liftMs + JUKEBOX_FLIGHT.flyMs * JUKEBOX_FLIGHT.veilFrom
    const to = JUKEBOX_FLIGHT.liftMs + JUKEBOX_FLIGHT.flyMs * JUKEBOX_FLIGHT.veilTo
    expect(jukeboxFlightMix(from)).toBeCloseTo(0, 9)
    expect(jukeboxFlightMix((from + to) / 2)).toBeCloseTo(0.5)
    expect(jukeboxFlightMix(to)).toBeCloseTo(1, 9)
  })
})

describe('jukeboxRowSink: 아래에 비치던 책 줄이 가라앉은 정도', () => {
  it('떠날 때는 바로 가라앉기 시작해 sinkMs에 다 가라앉는다', () => {
    expect(jukeboxRowSink(0, 'out')).toBe(0)
    expect(jukeboxRowSink(JUKEBOX_FLIGHT.sinkMs / 2, 'out')).toBeGreaterThan(0)
    expect(jukeboxRowSink(JUKEBOX_FLIGHT.sinkMs, 'out')).toBe(1)
    expect(jukeboxRowSink(TOTAL, 'out')).toBe(1)
  })
  it('돌아올 때는 riseAt까지 가라앉아 있다가 riseMs에 걸쳐 올라온다(책이 놓이기 전에 다 올라온다)', () => {
    expect(jukeboxRowSink(0, 'in')).toBe(1)
    expect(jukeboxRowSink(JUKEBOX_FLIGHT.riseAt, 'in')).toBe(1)
    expect(jukeboxRowSink(JUKEBOX_FLIGHT.riseAt + JUKEBOX_FLIGHT.riseMs, 'in')).toBe(0)
    expect(JUKEBOX_FLIGHT.riseAt + JUKEBOX_FLIGHT.riseMs).toBeLessThanOrEqual(TOTAL)
  })
  it('비치는 높이(책 높이의 12%)보다 많이 가라앉는다', () => {
    expect(JUKEBOX_FLIGHT.sink).toBeGreaterThan(0.12)
  })
})

describe('pageViewOf: 떠 있는 자리는 넓히지 않은 높이로 정한다', () => {
  it('넓히지 않은 장면에서는 장면의 치수 그대로다', () => {
    expect(pageViewOf(BASE)).toEqual({ width: BASE.width, height: BASE.height, centreY: BASE.centreY, bookHeight: BASE.bookHeight })
  })

  it('넓힌 장면에서도 책 페이지의 틀(넓히지 않은 캔버스)의 치수다: 높이와 책의 세로 자리에서 넓힌 양을 뺀다', () => {
    expect(pageViewOf(RAISED)).toEqual(pageViewOf(BASE))
  })

  it.each([0.6, 0.68, 0.75])('불변식: 넓힌 캔버스의 떠 있는 자세는 책 페이지의 자세를 넓힌 양만큼 올린 것이다(앞표지 비율 %s)', (aspect) => {
    // 두 캔버스 모두 위 끝이 화면의 위 끝이고, 넓힌 캔버스에서는 장면의 모든 것이 넓힌 양만큼 아래에 있다. 눈도 그만큼
    // 올려 두면(`jukeboxEyeRaise`) 책과 눈의 사이가 책 페이지의 틀과 같다: 같은 그림이 화면의 같은 자리에 나온다
    for (const up of [0, 1, 333, 652]) {
      const stage = raisedBy(up)
      const plain = pagePose(pageViewOf(BASE), aspect)
      const raised = raisedPose(stage, pagePose(pageViewOf(stage), aspect))
      expect(raised).toEqual({ ...plain, y: plain.y + up })
      expect(jukeboxEyeRaise(stage, 1)).toBe(up)
      // z = 0 평면에서 본 화면의 자리(평소의 눈으로 본 자리)는 눈을 올린 만큼의 시차만 다르다: 크기는 같다
      expect(projectPose(stage, raised).height).toBeCloseTo(projectPose(BASE, plain).height, 6)
      // 펼친 책의 자리도 같다
      const open = spreadPose(pageViewOf(BASE), aspect)
      expect(raisedPose(stage, spreadPose(pageViewOf(stage), aspect))).toEqual({ ...open, y: open.y + up })
    }
  })

  it('넓히지 않은 장면에서는 자세를 그대로 돌려준다', () => {
    const pose = pagePose(pageViewOf(BASE), 0.68)
    expect(raisedPose(BASE, pose)).toBe(pose)
  })

  it('넓힌 높이를 그대로 쓰면 어긋난다(고치기 전의 모습: 이 테스트가 불변식의 뜻을 지킨다)', () => {
    const plain = projectPose(BASE, pagePose(BASE, 0.68))
    const wrong = projectPose(RAISED, pagePose(RAISED, 0.68))
    expect(Math.abs(wrong.y - plain.y)).toBeGreaterThan(100)
  })

  it('넓힌 양을 적어 둔 것만으로는 "위쪽만 늘었다"는 판정이 달라지지 않는다', () => {
    expect(stageOnlyGrewUp(BASE, RAISED)).toBe(true)
    expect(stageOnlyGrewUp(RAISED, BASE)).toBe(true)
    expect(stageOnlyGrewUp({ ...BASE, raise: 0 }, RAISED)).toBe(true)
  })
})

/** 자세의 값이 모두 유한하다(잘못된 치수로 NaN이 끼지 않는다) */
it('길의 모든 순간이 유한한 값이다', () => {
  for (let t = 0; t <= TOTAL; t += 47) for (const key of KEYS) expect(Number.isFinite((at(t) as Pose6)[key])).toBe(true)
})

describe('jukeboxFlightTravel·jukeboxEyeRaise: 날아가는 동안 눈높이가 책 페이지의 눈높이로 옮겨 간다', () => {
  // 넓힌 캔버스(웰컴)에서는 눈이 화면에서 넓힌 만큼 아래에 있다. 책이 같은 점에 놓여도 올려다보는 각이 달라 기울어 보인다:
  // 닿을 때까지 눈을 넓힌 양만큼 올려 두면 틀이 바뀌는 순간 책의 모습이 그대로다(2026-12-07 화면 확인에서 찾았다)
  it('들리는 동안에는 0이고, 날아가는 동안 0에서 1로 늘기만 하며, 닿으면 1이다', () => {
    expect(jukeboxFlightTravel(0)).toBe(0)
    expect(jukeboxFlightTravel(JUKEBOX_FLIGHT.liftMs)).toBe(0)
    expect(jukeboxFlightTravel(TOTAL)).toBe(1)
    expect(jukeboxFlightTravel(TOTAL + 500)).toBe(1)
    let last = 0
    for (let t = 0; t <= TOTAL; t += 20) {
      const now = jukeboxFlightTravel(t)
      expect(now).toBeGreaterThanOrEqual(last)
      last = now
    }
  })

  it('눈을 올리는 양은 넓힌 양 × 그 정도다. 넓히지 않은 캔버스에서는 늘 0이다', () => {
    const raised = raisedBy(600)
    expect(jukeboxEyeRaise(raised, 0)).toBe(0)
    expect(jukeboxEyeRaise(raised, 1)).toBe(600)
    expect(jukeboxEyeRaise(raised, 0.5)).toBe(300)
    expect(jukeboxEyeRaise(BASE, 1)).toBe(0)
    expect(jukeboxEyeRaise(null, 1)).toBe(0)
  })
})
