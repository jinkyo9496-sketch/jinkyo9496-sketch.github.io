import { describe, expect, it } from 'vitest'
import { books } from '../src/data/books'
import { lineupLeftFor } from '../src/intro/lineup'
import {
  JUKEBOX,
  JUKEBOX_MIN_WIDTH,
  JUKEBOX_MOTION,
  JUKEBOX_OFF,
  JUKEBOX_SPIN_EASE,
  jukeboxAfter,
  jukeboxEnabled,
  jukeboxLayoutFor,
  jukeboxOriginFor,
  jukeboxSceneFor,
  jukeboxStayMs,
  jukeboxWaitMs,
  spinMs,
  type JukeboxEvent,
  type JukeboxState,
} from '../src/intro/jukebox'
import { computeShelfLayout } from '../src/shelf/layout'

/** 웰컴의 주크박스(슬라이스 3·4): 상태 흐름과 넣는 환경의 순수 계산 */

const COUNT = books.length
/** 무작위를 정해 둔 한 걸음: 권수는 `randomSteps`(0 = 4권), 방향은 `randomSide`(0.5 이상 = 오른쪽) */
const tick = (over: Partial<Extract<JukeboxEvent, { type: 'tick' }>> = {}): JukeboxEvent => ({
  type: 'tick',
  count: COUNT,
  origin: 10,
  randomSteps: 0,
  randomSide: 0.9,
  ...over,
})
const run = (state: JukeboxState, ...events: JukeboxEvent[]) => events.reduce(jukeboxAfter, state)
const ON = jukeboxAfter(JUKEBOX_OFF, { type: 'on' })

describe('jukeboxEnabled: 주크박스를 넣는 환경(Q8·Q9)', () => {
  const ok = { reducedMotion: false, width: 1440, webgl: true }
  it('넓은 화면의 WebGL 서가에서만 돈다', () => {
    expect(jukeboxEnabled(ok)).toBe(true)
  })
  it('움직임 줄이기를 켠 환경에는 넣지 않는다', () => {
    expect(jukeboxEnabled({ ...ok, reducedMotion: true })).toBe(false)
  })
  it('폭 900px 미만에는 넣지 않는다(900px부터 넣는다)', () => {
    expect(JUKEBOX_MIN_WIDTH).toBe(900)
    expect(jukeboxEnabled({ ...ok, width: 899 })).toBe(false)
    expect(jukeboxEnabled({ ...ok, width: 900 })).toBe(true)
  })
  it('WebGL이 없는 환경(CSS 서가)에는 넣지 않는다', () => {
    expect(jukeboxEnabled({ ...ok, webgl: false })).toBe(false)
  })
})

describe('JUKEBOX_MOTION · JUKEBOX_SPIN_EASE: 예시의 박자', () => {
  it('줄이 도는 이징은 예시의 SPIN_EASE, 로고 묶음은 1000ms, 색은 800ms에 바뀐다', () => {
    expect(JUKEBOX_SPIN_EASE).toEqual([0.45, 0, 0.2, 1])
    expect(JUKEBOX_MOTION.lockupMs).toBe(1000)
    expect(JUKEBOX_MOTION.colorMs).toBe(800)
  })
  it('웰컴을 떠난 뒤 넓힌 캔버스를 거두는 때는 책이 다 돌아가고 화면 전환(700ms)도 끝난 뒤다', () => {
    expect(JUKEBOX_MOTION.settleMs).toBeGreaterThan(JUKEBOX.dropMs)
    expect(JUKEBOX_MOTION.settleMs).toBeGreaterThan(700)
  })
})

describe('jukeboxAfter: 쉬는 중 → 도는 중 → 올라오는 중 → 머무는 중 → 내려가는 중 → 도는 중 …', () => {
  it('꺼져 있으면 아무 일도 없다', () => {
    expect(JUKEBOX_OFF).toEqual({ on: false, phase: 'idle', index: null, steps: 0, away: false, raised: false, tinted: null, round: 0 })
    expect(jukeboxAfter(JUKEBOX_OFF, tick())).toBe(JUKEBOX_OFF)
    expect(jukeboxWaitMs(JUKEBOX_OFF)).toBeNull()
  })

  it('켜지면 시작 지연(startAt) 동안 쉰다: 로고 묶음은 가운데 그대로다', () => {
    expect(ON).toMatchObject({ on: true, phase: 'idle', index: null, away: false, raised: false, tinted: null })
    expect(jukeboxWaitMs(ON)).toBe(JUKEBOX.startAt)
  })

  it('첫 걸음: 20~40권 가운데 고른 책으로 돈다(도는 권수는 뽑는 자리에 있던 책 origin에서부터 센다). 로고 묶음이 빠지고 캔버스를 넓힌다', () => {
    // 2026-12-07 편집자 조정: 처음 뽑는 책은 뽑는 자리 둘레(4~20권)가 아니라 20~40권 가운데다(무작위 0 = 20권 = 순번 19)
    const spin = jukeboxAfter(ON, tick({ origin: 10, randomSteps: 0, randomSide: 0.9 }))
    expect(spin).toMatchObject({ phase: 'spin', index: 19, steps: 9, away: true, raised: true, tinted: null, round: 1 })
    expect(jukeboxWaitMs(spin)).toBe(spinMs(9))
    // 무작위 1 = 40권(순번 39): 29권 떨어져 있어도 도는 시간은 20권의 것을 넘지 않는다
    const far = jukeboxAfter(ON, tick({ origin: 10, randomSteps: 1, randomSide: 0 }))
    expect(far).toMatchObject({ phase: 'spin', index: 39, steps: 29 })
    expect(jukeboxWaitMs(far)).toBe(spinMs(20))
    // 방향을 고르는 무작위는 처음에는 쓰지 않는다
    expect(jukeboxAfter(ON, tick({ origin: 10, randomSteps: 0, randomSide: 0.1 })).index).toBe(19)
    // 뽑는 자리에 이미 그 책이 있으면 줄은 움직이지 않는다
    expect(jukeboxAfter(ON, tick({ origin: 19, randomSteps: 0 }))).toMatchObject({ index: 19, steps: 0 })
  })

  it('첫 걸음의 책은 무작위를 어떻게 넣어도 20~40권이다(책 수가 달라도 책 안의 순번)', () => {
    for (const r of [0, 0.2, 0.5, 0.8, 0.999999, 1]) {
      const spin = jukeboxAfter(ON, tick({ randomSteps: r }))
      expect(books[spin.index!].no).toBeGreaterThanOrEqual(JUKEBOX.firstFrom)
      expect(books[spin.index!].no).toBeLessThanOrEqual(JUKEBOX.firstTo)
      for (const count of [1, 5, 19, 20, 30]) {
        const few = jukeboxAfter(ON, tick({ count, origin: 0, randomSteps: r }))
        expect(few.index).toBeGreaterThanOrEqual(0)
        expect(few.index).toBeLessThan(count)
      }
    }
  })

  it('멈추면 그 책이 올라오고(바탕·명 색이 그 책의 것이 된다), 머물고, 내려간다', () => {
    const lift = run(ON, tick(), tick())
    expect(lift).toMatchObject({ phase: 'lift', index: 19, tinted: 19 })
    expect(jukeboxWaitMs(lift)).toBe(JUKEBOX.liftMs)
    const hold = jukeboxAfter(lift, tick())
    expect(hold).toMatchObject({ phase: 'hold', index: 19, tinted: 19 })
    expect(jukeboxWaitMs(hold)).toBe(JUKEBOX.holdMs)
    const drop = jukeboxAfter(hold, tick())
    expect(drop).toMatchObject({ phase: 'drop', index: 19, tinted: 19 })
    expect(jukeboxWaitMs(drop)).toBe(JUKEBOX.dropMs)
  })

  it('머무는 시간은 그 권의 문장이 다 타이핑된 뒤부터 잰다: 글자 수 × 간격 + holdMs(2026-12-07 편집자 조정)', () => {
    const hold = run(ON, tick(), tick(), tick())
    expect(jukeboxWaitMs(hold, 0)).toBe(JUKEBOX.holdMs)
    expect(jukeboxWaitMs(hold, 40)).toBe(40 * JUKEBOX.typeCharMs + JUKEBOX.holdMs)
    expect(jukeboxWaitMs(hold, 87)).toBe(jukeboxStayMs(87))
    expect(jukeboxWaitMs(hold, 87)!).toBeGreaterThan(jukeboxWaitMs(hold, 19)!)
    // 다른 단계의 시간은 문장의 길이와 상관없다
    const lift = run(ON, tick(), tick())
    expect(jukeboxWaitMs(lift, 87)).toBe(JUKEBOX.liftMs)
    expect(jukeboxWaitMs(jukeboxAfter(hold, tick()), 87)).toBe(JUKEBOX.dropMs)
    expect(jukeboxWaitMs(ON, 87)).toBe(JUKEBOX.startAt)
  })

  it('문장을 고르는 무작위(randomQuote)는 책을 고를 때 함께 받아 다음 책을 고를 때까지 들고 있는다', () => {
    const spin = jukeboxAfter(ON, tick({ randomQuote: 0.42 }))
    expect(spin.quoteRoll).toBe(0.42)
    const hold = run(spin, tick({ randomQuote: 0.9 }), tick({ randomQuote: 0.9 }))
    expect(hold.quoteRoll).toBe(0.42)
    const next = run(hold, tick(), tick({ randomQuote: 0.7 }))
    expect(next).toMatchObject({ phase: 'spin', quoteRoll: 0.7 })
    // 주지 않으면 0(첫 문장)
    expect(jukeboxAfter(ON, tick()).quoteRoll).toBe(0)
  })

  it('책이 돌아가면 그 책에서 다음 책으로 다시 돈다(되풀이). 색은 다음 책이 올라올 때까지 남는다', () => {
    const drop = run(ON, tick(), tick(), tick(), tick())
    // 둘째 책부터는 전처럼 4~20권 좌우. 권수 20(randomSteps 1), 왼쪽(randomSide 0): 19에서 왼쪽으로는 20권을 못 가니 오른쪽 39
    const spin = jukeboxAfter(drop, tick({ randomSteps: 1, randomSide: 0 }))
    expect(spin).toMatchObject({ phase: 'spin', index: 39, steps: 20, tinted: 19, round: 2, away: true })
    expect(jukeboxWaitMs(spin)).toBe(spinMs(20))
    // 권수 4(randomSteps 0), 왼쪽: 15
    expect(jukeboxAfter(drop, tick({ randomSteps: 0, randomSide: 0 }))).toMatchObject({ index: 15, steps: 4 })
    // origin은 첫 걸음에만 쓴다
    expect(jukeboxAfter(drop, tick({ origin: 40, randomSteps: 1, randomSide: 0 })).index).toBe(39)
    expect(jukeboxAfter(spin, tick())).toMatchObject({ phase: 'lift', index: 39, tinted: 39 })
  })

  it('웰컴을 떠나면(off) 어느 단계에서든 바로 쉰다: 뽑힌 책·색을 거두고, 로고 묶음과 넓힌 캔버스는 그대로 둔다', () => {
    for (const steps of [1, 2, 3, 4, 5]) {
      const at = run(ON, ...Array.from({ length: steps }, () => tick()))
      const off = jukeboxAfter(at, { type: 'off' })
      expect(off).toEqual({ on: false, phase: 'idle', index: null, steps: 0, away: true, raised: true, tinted: null, round: 0 })
      expect(jukeboxWaitMs(off)).toBeNull()
    }
  })

  it('떠난 뒤 책이 다 돌아가면(settle) 넓힌 캔버스를 거둔다. 켜져 있는 동안의 settle은 버린다', () => {
    const off = run(ON, tick(), tick(), { type: 'off' })
    expect(jukeboxAfter(off, { type: 'settle' })).toMatchObject({ on: false, raised: false, away: true })
    const hold = run(ON, tick(), tick(), tick())
    expect(jukeboxAfter(hold, { type: 'settle' })).toBe(hold)
  })

  it('웰컴으로 다시 오면(on) 처음부터 다시 돈다: 로고 묶음은 가운데에서, 시작 지연 뒤에', () => {
    const back = run(ON, tick(), tick(), tick(), { type: 'off' }, { type: 'on' })
    expect(back).toMatchObject({ on: true, phase: 'idle', index: null, away: false, tinted: null, round: 0 })
    expect(jukeboxWaitMs(back)).toBe(JUKEBOX.startAt)
    // 다시 첫 걸음: 또 20~40권 가운데에서 고른다(무작위 0.5 = 30권 = 순번 29)
    expect(jukeboxAfter(back, tick({ origin: 20, randomSteps: 0.5 }))).toMatchObject({ phase: 'spin', index: 29, steps: 9, round: 1 })
  })

  it('같은 사건이 되풀이되면 상태를 그대로 돌려준다(on인데 on, off인데 off)', () => {
    expect(jukeboxAfter(ON, { type: 'on' })).toBe(ON)
    expect(jukeboxAfter(JUKEBOX_OFF, { type: 'off' })).toBe(JUKEBOX_OFF)
  })

  it('무작위를 어떻게 넣어도 순번은 책 안에 있고, 둘째 책부터는 한 번에 4~20권을 돈다', () => {
    let state = ON
    const randoms = [0, 0.13, 0.5, 0.77, 0.999999, 1]
    for (let i = 0; i < 400; i++) {
      state = jukeboxAfter(state, tick({ randomSteps: randoms[i % 6], randomSide: randoms[(i * 5 + 1) % 6] }))
      if (state.phase !== 'spin') continue
      expect(state.index).toBeGreaterThanOrEqual(0)
      expect(state.index).toBeLessThan(COUNT)
      if (state.round === 1) continue
      expect(state.steps).toBeGreaterThanOrEqual(JUKEBOX.spinMin)
      expect(state.steps).toBeLessThanOrEqual(JUKEBOX.spinMax)
    }
  })
})

describe('jukeboxOriginFor: 웰컴의 줄에서 뽑는 자리에 가장 가까운 책', () => {
  const stage = { bookHeight: 500, gap: 27, lineupLeft: lineupLeftFor(1440) }
  const slots = computeShelfLayout(books, 0, stage)
  it('그 책의 책등 가운데가 뽑는 자리(화면 가운데가 0인 좌표)에 가장 가깝다', () => {
    for (const i of [0, 7, 15]) expect(jukeboxOriginFor(books, { ...stage, slotX: slots[i].x })).toBe(i)
    expect(jukeboxOriginFor(books, { ...stage, slotX: slots[7].x + 3 })).toBe(7)
  })
  it('줄의 끝을 넘은 자리면 끝 책이다', () => {
    expect(jukeboxOriginFor(books, { ...stage, slotX: -5000 })).toBe(0)
    expect(jukeboxOriginFor(books, { ...stage, slotX: 99999 })).toBe(COUNT - 1)
  })
  it('책이 없으면 0', () => {
    expect(jukeboxOriginFor([], { ...stage, slotX: 0 })).toBe(0)
  })
})

describe('jukeboxSceneFor: 3D 서가에 넘기는 값', () => {
  const layout = jukeboxLayoutFor({ width: 1440, height: 900, peek: 60, coverAspect: 0.69, lockupWidth: 552, lockupHeight: 255 })
  it('쉬는 동안(첫 책을 고르기 전)과 꺼져 있을 때는 없다: 줄은 웰컴의 제자리다', () => {
    expect(jukeboxSceneFor(JUKEBOX_OFF, layout)).toBeNull()
    expect(jukeboxSceneFor(ON, layout)).toBeNull()
    expect(jukeboxSceneFor(run(ON, tick(), tick(), { type: 'off' }), layout)).toBeNull()
  })
  it('도는 동안: 고른 책, 뽑는 자리, 도는 시간. 책은 아직 줄에 있다. 올라오고 돌아가는 두 단계의 시간도 넘긴다', () => {
    expect(jukeboxSceneFor(run(ON, tick()), layout)).toEqual({
      index: 19,
      slotX: layout.slotX,
      spinMs: spinMs(9),
      lifted: false,
      cover: layout.cover,
      liftMs: JUKEBOX.liftMs,
      pullMs: JUKEBOX.pullMs,
      dropMs: JUKEBOX.dropMs,
      sinkMs: JUKEBOX.sinkMs,
    })
  })
  it('올라오는 중·머무는 중에는 책이 뽑혀 있고, 내려가는 중에는 다시 줄로 간다', () => {
    const lift = run(ON, tick(), tick())
    expect(jukeboxSceneFor(lift, layout)).toMatchObject({ index: 19, lifted: true })
    expect(jukeboxSceneFor(jukeboxAfter(lift, tick()), layout)).toMatchObject({ lifted: true })
    expect(jukeboxSceneFor(run(lift, tick(), tick()), layout)).toMatchObject({ index: 19, lifted: false })
  })
  it('뽑는 자리는 화면 폭의 77~87%다', () => {
    for (const [w, h] of [[1440, 900], [1920, 1080], [1024, 768], [2560, 1300]]) {
      const l = jukeboxLayoutFor({ width: w, height: h, peek: 60, coverAspect: 0.69, lockupWidth: 552, lockupHeight: 255 })
      expect(l.slotX / w).toBeGreaterThan(0.77)
      expect(l.slotX / w).toBeLessThan(0.87)
    }
  })
})
